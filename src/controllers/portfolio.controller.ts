import type { Request, Response } from "express";
import portfolio from "../data/portfolio.json" assert { type: "json" };
import { getCMP, getHistoricalData } from "../services/yahoo.service.js";
import { getFinancials } from "../services/google.service.js";
import { calculatePortfolioItem } from "../utils/calculate.js";
import { RawStock } from "../types/stock.js";

export const getPortfolio = async (_req: Request, res: Response) => {
  try {
    const parsed = portfolio as RawStock[];
    const totalInvestment = parsed.reduce(
      (sum, stock) => sum + stock.purchasePrice * stock.quantity,
      0
    );
    const enriched = await Promise.all(
      parsed.map(async (stock) => {
        const cmp = await getCMP(stock.nseCode);
        const historicRaw = await getHistoricalData(stock.nseCode);
        const financials = await getFinancials(stock.nseCode);
        
        let historicData: { date: string, price: number }[] = [];
        if (historicRaw && historicRaw.timestamp && historicRaw.indicators?.quote?.[0]?.close) {
          historicData = historicRaw.timestamp.map((ts: number, idx: number) => {
            const price = historicRaw.indicators.quote[0].close[idx];
            return {
              date: new Date(ts * 1000).toISOString().slice(0, 10),
              price: price ?? null
            };
          }).filter((point: any) => point.price !== null);
        }

        const peRatio = financials?.pe?.toString() || "0";
        const eps = financials?.eps?.toString() || "0";
        
        return calculatePortfolioItem(stock, cmp, peRatio, eps, totalInvestment, historicData);
      })
    );
    res.json(enriched);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch portfolio" });
  }
};
