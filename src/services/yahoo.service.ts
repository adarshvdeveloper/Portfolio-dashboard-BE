// src/services/getCMP.ts
import axios from 'axios';

const cache = new Map<string, { price: number; time: number }>();
const CACHE_TTL = 2 * 60 * 1000; // 2 minutes

const headers = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  'Accept': 'application/json',
};

// Get price from Yahoo Finance API v2
const getPriceFromAPI = async (symbol: string): Promise<number> => {
  try {
    const url = `https://query2.finance.yahoo.com/v10/finance/quoteSummary/${symbol}?modules=price`;
    const { data } = await axios.get(url, { headers, timeout: 10000 });
    
    const price = data?.quoteSummary?.result?.[0]?.price?.regularMarketPrice?.raw;
    return price && !isNaN(price) ? price : 0;
  } catch (error) {
    console.warn(`API v2 failed for ${symbol}:`, error instanceof Error ? error.message : 'Unknown error');
    return 0;
  }
};

// Alternative: Get price from chart endpoint
const getPriceFromChart = async (symbol: string): Promise<number> => {
  try {
    const url = `https://query2.finance.yahoo.com/v8/finance/chart/${symbol}`;
    const { data } = await axios.get(url, { headers, timeout: 10000 });
    
    const price = data?.chart?.result?.[0]?.meta?.regularMarketPrice;

    return price && !isNaN(price) ? price : 0;
  } catch (error) {
    console.warn(`Chart API failed for ${symbol}:`, error instanceof Error ? error.message : 'Unknown error');
    return 0;
  }
};

// Get multiple quotes at once (batch operation)
export const getBatchCMP = async (symbols: string[]): Promise<Record<string, number>> => {
  try {
    const symbolsStr = symbols.join(',');
    const url = `https://query2.finance.yahoo.com/v7/finance/quote?symbols=${symbolsStr}`;
    const { data } = await axios.get(url, { headers, timeout: 15000 });
    
    const results: Record<string, number> = {};
    
    data?.quoteResponse?.result?.forEach((quote: any) => {
      const symbol = quote.symbol;
      const price = quote.regularMarketPrice;
      if (symbol && price && !isNaN(price)) {
        results[symbol] = price;
      }
    });
    
    return results;
  } catch (error) {
    console.warn('Batch API failed:', error instanceof Error ? error.message : 'Unknown error');
    return {};
  }
};

// Main function to get current market price
export const getCMP = async (symbol: string): Promise<number> => {
  
  // Check cache first
  const cached = cache.get(symbol);
  if (cached && Date.now() - cached.time < CACHE_TTL) {
    return cached.price;
  }




  getHistoricalData(symbol);
  
  // Try quoteSummary API first
  let price = await getPriceFromAPI(symbol);
  
  // Fallback to chart API
  if (price === 0) {
    price = await getPriceFromChart(symbol);
  }
  
  // Cache the result if successful
  if (price > 0) {
    cache.set(symbol, { price, time: Date.now() });
  } else {
    console.error(`❌ Failed to get CMP for ${symbol}`);
  }
  
  return price;
};

// Get historical data
export const getHistoricalData = async (
  symbol: string, 
  period: '1d' | '5d' | '1mo' | '3mo' | '6mo' | '1y' | '2y' | '5y' | '10y' | 'ytd' | 'max' = '1mo'
): Promise<any> => {
  try {
    const url = `https://query2.finance.yahoo.com/v8/finance/chart/${symbol}?range=${period}&interval=1d`;
    const { data } = await axios.get(url, { headers, timeout: 15000 });

    return data?.chart?.result?.[0] || null;
  } catch (error) {
    console.warn(`Historical data failed for ${symbol}:`, error instanceof Error ? error.message : 'Unknown error');
    return null;
  }
};

export const clearCache = () => {
  cache.clear();
};