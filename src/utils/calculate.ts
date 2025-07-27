import type { RawStock, PortfolioItem } from '../types/stock.js';

export function calculatePortfolioItem(
  stock: RawStock,
  cmp: number,
  peRatio: string,
  earnings: string,
  totalInvestment: number,
  historicData: any,
): PortfolioItem {
  const investment = stock.purchasePrice * stock.quantity;
  const presentValue = cmp * stock.quantity;
  const gainLoss = presentValue - investment;
  const gainLossPercent = (gainLoss / investment) * 100;
  const portfolioPercentage = (investment / totalInvestment) * 100;

  return {
    name: stock.stockName,
    stockExchangeCode: stock.nseCode,
    purchasePrice: stock.purchasePrice,
    quantity: stock.quantity,
    investment: Number(investment.toFixed(2)),
    portfolioPercentage: Number(portfolioPercentage.toFixed(2)),
    currentPrice: Number(cmp.toFixed(2)),
    presentValue: Number(presentValue.toFixed(2)),
    gainLossPercent: Number(gainLossPercent.toFixed(2)),
    peRatio: Number(peRatio),
    sector: stock.sector,
    latestEarnings: parseFloat(earnings.replace(/[₹,Cr]/g, '')) || 0,
    historicData,
  };
}
