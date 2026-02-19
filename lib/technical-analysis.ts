// Technical analysis calculations using technicalindicators (LLM-free, local computation)

import { createRequire } from "module";
const require = createRequire(import.meta.url);
const { RSI, MACD, BollingerBands, ATR, EMA } = require("technicalindicators");

export interface OHLCV {
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  time: number;
}

export interface TechnicalData {
  price: number;
  rsi_14: number;
  macd_histogram: number;
  macd_cross: "BULLISH_CROSS" | "BEARISH_CROSS" | "NONE";
  bb_position: "ABOVE_UPPER" | "UPPER_HALF" | "MIDDLE" | "LOWER_HALF" | "BELOW_LOWER";
  atr_14: number;
  volume_ratio: number;
  support: number;
  resistance: number;
  trend_ema: "ABOVE_200" | "BELOW_200";
  fear_greed: number;
}

export function calcIndicators(candles: OHLCV[], fearGreed: number = 50): TechnicalData {
  const closes = candles.map(c => c.close);
  const highs = candles.map(c => c.high);
  const lows = candles.map(c => c.low);
  const volumes = candles.map(c => c.volume);

  const rsi: number[] = RSI.calculate({ values: closes, period: 14 });
  const macd: any[] = MACD.calculate({
    values: closes,
    fastPeriod: 12,
    slowPeriod: 26,
    signalPeriod: 9,
    SimpleMAOscillator: false,
    SimpleMASignal: false
  });
  const bb: any[] = BollingerBands.calculate({
    values: closes,
    period: 20,
    stdDev: 2
  });
  const atr: number[] = ATR.calculate({ high: highs, low: lows, close: closes, period: 14 });
  const ema200: number[] = EMA.calculate({ values: closes, period: Math.min(200, closes.length - 1) });

  const lastClose = closes[closes.length - 1];
  const lastBB = bb[bb.length - 1];
  const lastMACD = macd[macd.length - 1];
  const prevMACD = macd.length >= 2 ? macd[macd.length - 2] : null;

  const { support, resistance } = findSwingLevels(candles);

  const recentVolumes = volumes.slice(-20);
  const avgVolume = recentVolumes.reduce((s, v) => s + v, 0) / (recentVolumes.length || 1);

  return {
    price: lastClose,
    rsi_14: rsi[rsi.length - 1] ?? 50,
    macd_histogram: lastMACD?.histogram ?? 0,
    macd_cross: detectMACDCross(lastMACD, prevMACD),
    bb_position: lastBB ? getBBPosition(lastClose, lastBB) : "MIDDLE",
    atr_14: atr[atr.length - 1] ?? lastClose * 0.02,
    volume_ratio: avgVolume > 0 ? volumes[volumes.length - 1] / avgVolume : 1,
    support,
    resistance,
    trend_ema: ema200.length > 0 && lastClose > ema200[ema200.length - 1] ? "ABOVE_200" : "BELOW_200",
    fear_greed: fearGreed
  };
}

export function detectMACDCross(current: any, previous: any): TechnicalData["macd_cross"] {
  if (!current || !previous) return "NONE";
  if (previous.histogram <= 0 && current.histogram > 0) return "BULLISH_CROSS";
  if (previous.histogram >= 0 && current.histogram < 0) return "BEARISH_CROSS";
  return "NONE";
}

export function getBBPosition(price: number, bb: { upper: number; middle: number; lower: number }): TechnicalData["bb_position"] {
  if (price > bb.upper) return "ABOVE_UPPER";
  if (price > bb.middle) {
    return (price - bb.middle) / (bb.upper - bb.middle) > 0.5 ? "UPPER_HALF" : "MIDDLE";
  }
  if (price < bb.lower) return "BELOW_LOWER";
  return (bb.middle - price) / (bb.middle - bb.lower) > 0.5 ? "LOWER_HALF" : "MIDDLE";
}

export function findSwingLevels(candles: OHLCV[]): { support: number; resistance: number } {
  const recent = candles.slice(-50);
  if (recent.length < 5) {
    const last = recent[recent.length - 1];
    return { support: last.low, resistance: last.high };
  }

  let swingLows: number[] = [];
  let swingHighs: number[] = [];

  for (let i = 2; i < recent.length - 2; i++) {
    if (recent[i].low <= recent[i - 1].low && recent[i].low <= recent[i - 2].low &&
        recent[i].low <= recent[i + 1].low && recent[i].low <= recent[i + 2].low) {
      swingLows.push(recent[i].low);
    }
    if (recent[i].high >= recent[i - 1].high && recent[i].high >= recent[i - 2].high &&
        recent[i].high >= recent[i + 1].high && recent[i].high >= recent[i + 2].high) {
      swingHighs.push(recent[i].high);
    }
  }

  const lastClose = recent[recent.length - 1].close;
  const support = swingLows.filter(l => l < lastClose).sort((a, b) => b - a)[0]
    ?? Math.min(...recent.map(c => c.low));
  const resistance = swingHighs.filter(h => h > lastClose).sort((a, b) => a - b)[0]
    ?? Math.max(...recent.map(c => c.high));

  return { support, resistance };
}

export function parseBinanceKlines(klines: any[]): OHLCV[] {
  return klines.map((k: any) => ({
    open: parseFloat(k[1]),
    high: parseFloat(k[2]),
    low: parseFloat(k[3]),
    close: parseFloat(k[4]),
    volume: parseFloat(k[5]),
    time: k[0]
  }));
}
