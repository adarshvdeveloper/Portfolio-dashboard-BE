import axios, { AxiosError } from 'axios';
import * as cheerio from 'cheerio';

// Types for the financial data
export interface FinancialData {
  symbol: string;
  pe: number | string;
  eps: number | string;
  lastUpdated?: string;
  cached?: boolean;
}

export interface FinancialError {
  error: string;
  details?: string;
  statusCode?: number;
}

// Cache for storing financial data to reduce API calls
const financialCache = new Map<string, FinancialData & { timestamp: number }>();
const CACHE_DURATION = 15 * 60 * 1000; // 15 minutes

/**
 * Scrape PE ratio and EPS from Google Finance
 */
async function scrapeGoogleFinance(nseCode: string): Promise<{ pe: number | string; eps: number | string }> {
  try {
    const cleanNseCode = nseCode.trim().toUpperCase().split('.')[0];
    const url = `https://www.google.com/finance/quote/${cleanNseCode}:NSE`;
    
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
      },
      timeout: 15000,
    });

    const html = response.data;
    const $ = cheerio.load(html);
    
    let peRatio: number | string = 'N/A';
    let eps: number | string = 'N/A';

    // Try multiple selectors for PE ratio
    const peSelectors = [
      'div[data-last-price] + div:contains("P/E") + div',
      'div:contains("P/E ratio") + div',
      'div[data-testid="pe-ratio"]',
      'div:contains("P/E")',
    ];

    for (const selector of peSelectors) {
      const peElement = $(selector).first();
      if (peElement.length > 0) {
        const peText = peElement.text().trim();
        const peMatch = peText.match(/(\d+(?:\.\d+)?)/);
        if (peMatch) {
          peRatio = parseFloat(peMatch[1]);
          break;
        }
      }
    }

    // Try multiple selectors for EPS
    const epsSelectors = [
      'div:contains("EPS") + div',
      'div:contains("Earnings per share") + div',
      'div[data-testid="eps"]',
      'div:contains("EPS")',
    ];

    for (const selector of epsSelectors) {
      const epsElement = $(selector).first();
      if (epsElement.length > 0) {
        const epsText = epsElement.text().trim();
        const epsMatch = epsText.match(/(\d+(?:\.\d+)?)/);
        if (epsMatch) {
          eps = parseFloat(epsMatch[1]);
          break;
        }
      }
    }

    // Fallback: Try regex patterns on the entire HTML
    if (peRatio === 'N/A') {
      const peRegex = /P\/E ratio[^>]*>([^<]+)/i;
      const peMatch = html.match(peRegex);
      if (peMatch && peMatch[1]) {
        const peValue = parseFloat(peMatch[1].trim());
        if (!isNaN(peValue)) {
          peRatio = peValue;
        }
      }
    }

    if (eps === 'N/A') {
      const epsRegex = /EPS[^>]*>([^<]+)/i;
      const epsMatch = html.match(epsRegex);
      if (epsMatch && epsMatch[1]) {
        const epsValue = parseFloat(epsMatch[1].trim());
        if (!isNaN(epsValue)) {
          eps = epsValue;
        }
      }
    }

    return { pe: peRatio, eps };

  } catch (error) {
    console.error(`Error scraping Google Finance for ${nseCode}:`, error);
    return { pe: 'N/A', eps: 'N/A' };
  }
}

// Get financial data (PE ratio and EPS) for a single NSE stock

export async function getFinancials(nseCode: string): Promise<FinancialData | null> {
  try {
    if (!nseCode || typeof nseCode !== 'string') {
      console.error('Invalid NSE code provided');
      return null;
    }

    const cleanNseCode = nseCode.trim().toUpperCase().split('.')[0];
    const symbol = cleanNseCode;
    
    // Check cache first
    const cached = financialCache.get(symbol);
    if (cached && (Date.now() - cached.timestamp) < CACHE_DURATION) {
      return {
        symbol: cached.symbol,
        pe: cached.pe,
        eps: cached.eps,
        lastUpdated: cached.lastUpdated,
        cached: true
      };
    }

    
    // Scrape from Google Finance
    const scrapedData = await scrapeGoogleFinance(nseCode);
    
    const financialData: FinancialData = {
      symbol,
      pe: scrapedData.pe,
      eps: scrapedData.eps,
      lastUpdated: new Date().toISOString(),
    };

    // Cache the successful response
    financialCache.set(symbol, {
      ...financialData,
      timestamp: Date.now()
    });

    return financialData;

  } catch (error) {
    if (error instanceof AxiosError) {
      console.error(`Network error for ${nseCode}:`, error.message);
      if (error.response) {
        console.error('Response data:', error.response.data);
      }
    } else {
      console.error(`Unexpected error for ${nseCode}:`, error);
    }
    return null;
  }
}

// Get financial data for multiple NSE stocks in batch
export async function getBatchFinancials(nseCodes: string[]): Promise<(FinancialData | null)[]> {
  if (!nseCodes || !Array.isArray(nseCodes) || nseCodes.length === 0) {
    return [];
  }

  // For better performance, process in parallel but limit concurrency
  const BATCH_SIZE = 3; // Reduced batch size for scraping
  const results: (FinancialData | null)[] = [];
  
  for (let i = 0; i < nseCodes.length; i += BATCH_SIZE) {
    const batch = nseCodes.slice(i, i + BATCH_SIZE);
    const batchPromises = batch.map(code => getFinancials(code));
    
    try {
      const batchResults = await Promise.allSettled(batchPromises);
      const processedResults = batchResults.map(result => 
        result.status === 'fulfilled' ? result.value : null
      );
      results.push(...processedResults);
      
      // Add delay between batches to avoid rate limiting
      if (i + BATCH_SIZE < nseCodes.length) {
        await new Promise(resolve => setTimeout(resolve, 2000));
      }
    } catch (error) {
      console.error('Batch processing error:', error);
      // Add nulls for failed batch
      results.push(...new Array(batch.length).fill(null));
    }
  }

  return results;
}

// Clear the financial data cache

export function clearFinancialCache(): void {
  financialCache.clear();
}

// Get cache statistics

export function getCacheStats(): { size: number; entries: string[] } {
  return {
    size: financialCache.size,
    entries: Array.from(financialCache.keys())
  };
}

//Validate NSE code format

export function isValidNseCode(code: string): boolean {
  if (!code || typeof code !== 'string') return false;
  
  const cleanCode = code.trim().toUpperCase();
  
  // Should be either "SYMBOL" or "SYMBOL:NSE"
  const nsePattern = /^[A-Z0-9&-]+(:NSE)?$/;
  return nsePattern.test(cleanCode);
}

//Format financial values for display

export function formatFinancialValue(value: number | string | null | undefined): string {
  if (value === null || value === undefined || value === '' || value === 'N/A' || value === '#N/A') {
    return 'N/A';
  }
  
  if (typeof value === 'number') {
    return value.toFixed(2);
  }
  
  if (typeof value === 'string') {
    const numValue = parseFloat(value);
    if (!isNaN(numValue)) {
      return numValue.toFixed(2);
    }
  }
  
  return 'N/A';
}
