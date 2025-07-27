export interface RawStock {
    stockName: string;
    purchasePrice: number;
    quantity: number;
    nseCode: string;
    sector: string;
  }
  
  export interface PortfolioItem {
    name: string;
    stockExchangeCode: string;
    purchasePrice: number;
    quantity: number;
    investment: number;
    portfolioPercentage: number;
    currentPrice: number;
    presentValue: number;
    gainLossPercent: number;
    peRatio: number;
    sector: string;
    latestEarnings: number;
    historicData: any;
  }
  