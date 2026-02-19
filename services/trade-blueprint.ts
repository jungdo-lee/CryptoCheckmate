// Trade Blueprint — Technical trade plan generator (LLM-free)
// Data: Binance klines + Fear&Greed → technicalindicators → strategy → plan

import { ErrorCode } from "../lib/types.js";
import { fetchRetry, fetchWithTimeout, makeError } from "../lib/api-client.js";
import { calcIndicators, parseBinanceKlines, TechnicalData } from "../lib/technical-analysis.js";
import { instantVerdict } from "./instant-verdict.js";

// ============================================
// Types
// ============================================
type Strategy = "AGGRESSIVE_ENTRY" | "SCALED_ENTRY" | "WAIT_FOR_DIP" |
                "TAKE_PROFIT" | "REDUCE_POSITION" | "STAY_AWAY";

type TimeHorizon = "SCALP" | "SWING" | "POSITION";

// ============================================
// One-liner Templates
// ============================================
const BLUEPRINT_TEMPLATES: Record<Strategy, string> = {
  AGGRESSIVE_ENTRY: "All signals aligned — enter now. ATR stop at {stop}, targets at {tp1}/{tp2}.",
  SCALED_ENTRY: "Good setup. Scale in 3 tranches from {price} to {support}. Risk {risk}% of portfolio.",
  WAIT_FOR_DIP: "Decent token but stretched. Set limits at {entry1} and {entry2} for better R:R.",
  TAKE_PROFIT: "Overbought territory. Consider taking profits at current levels.",
  REDUCE_POSITION: "Weakening signals. Reduce exposure, tighten stops to {stop}.",
  STAY_AWAY: "Verdict says {verdict}. No trade setup — capital preservation priority.",
};

function generateBlueprintOneLiner(strategy: Strategy, params: Record<string, any>): string {
  let template = BLUEPRINT_TEMPLATES[strategy];
  for (const [key, value] of Object.entries(params)) {
    template = template.replace(`{${key}}`, String(value));
  }
  return template;
}

// ============================================
// Strategy Selection Engine
// ============================================
function selectStrategy(
  tech: TechnicalData,
  verdict: string,
  narrativeScore?: number
): { strategy: Strategy; horizon: TimeHorizon; confidence: number } {
  // Safety filter
  if (verdict === "SCAM") return { strategy: "STAY_AWAY", horizon: "POSITION", confidence: 95 };
  if (verdict === "DANGER") return { strategy: "STAY_AWAY", horizon: "POSITION", confidence: 80 };

  let techScore = 50;

  // RSI
  if (tech.rsi_14 < 30) techScore += 20;
  else if (tech.rsi_14 < 40) techScore += 10;
  else if (tech.rsi_14 > 70) techScore -= 20;
  else if (tech.rsi_14 > 60) techScore -= 10;

  // MACD
  if (tech.macd_cross === "BULLISH_CROSS") techScore += 15;
  if (tech.macd_cross === "BEARISH_CROSS") techScore -= 15;
  if (tech.macd_histogram > 0) techScore += 5;
  else techScore -= 5;

  // Bollinger Bands
  if (tech.bb_position === "BELOW_LOWER") techScore += 15;
  if (tech.bb_position === "ABOVE_UPPER") techScore -= 15;

  // Trend
  if (tech.trend_ema === "ABOVE_200") techScore += 10;
  else techScore -= 10;

  // Volume confirmation
  if (tech.volume_ratio > 2.0) techScore += 10;

  // Fear & Greed
  if (tech.fear_greed < 25) techScore += 10;
  if (tech.fear_greed > 75) techScore -= 10;

  // Narrative bonus
  if (narrativeScore !== undefined) {
    techScore += Math.round((narrativeScore - 50) * 0.2);
  }

  const confidence = Math.min(95, Math.max(20, techScore));

  let strategy: Strategy;
  if (techScore >= 75) strategy = "AGGRESSIVE_ENTRY";
  else if (techScore >= 60) strategy = "SCALED_ENTRY";
  else if (techScore >= 45) strategy = "WAIT_FOR_DIP";
  else if (techScore >= 30) strategy = "REDUCE_POSITION";
  else strategy = "TAKE_PROFIT";

  // CAUTION verdict → one step more conservative
  if (verdict === "CAUTION" && strategy === "AGGRESSIVE_ENTRY") {
    strategy = "SCALED_ENTRY";
  }

  const horizon: TimeHorizon =
    tech.atr_14 / tech.price > 0.05 ? "SCALP" :
    tech.trend_ema === "ABOVE_200" ? "POSITION" :
    "SWING";

  return { strategy, horizon, confidence };
}

// ============================================
// Plan Generator
// ============================================
function round(n: number, decimals: number = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(n * factor) / factor;
}

function generateEntry(strategy: Strategy, price: number, support: number, atr: number) {
  switch (strategy) {
    case "AGGRESSIVE_ENTRY":
      return {
        method: "MARKET_BUY",
        levels: [
          { price: round(price), allocation_pct: 100, trigger: "NOW — strong signals aligned" }
        ]
      };
    case "SCALED_ENTRY":
      return {
        method: "DCA_3_TRANCHES",
        levels: [
          { price: round(price), allocation_pct: 40, trigger: "NOW — current level" },
          { price: round(price - atr * 0.5), allocation_pct: 35, trigger: "IF dips 0.5 ATR" },
          { price: round(support * 1.02), allocation_pct: 25, trigger: "IF tests support" },
        ]
      };
    case "WAIT_FOR_DIP":
      return {
        method: "LIMIT_ORDERS",
        levels: [
          { price: round(price - atr), allocation_pct: 50, trigger: "Limit at -1 ATR" },
          { price: round(support * 1.02), allocation_pct: 50, trigger: "Limit near support" },
        ]
      };
    default:
      return { method: "DO_NOT_ENTER", levels: [] };
  }
}

function generatePlan(tech: TechnicalData, strategy: Strategy, portfolioRiskPct: number = 2) {
  const { price, atr_14, support, resistance } = tech;

  const stopLoss = round(price - atr_14 * 2);
  const riskPerUnit = price - stopLoss;

  const recommendedPct = riskPerUnit > 0
    ? Math.min(10, round((portfolioRiskPct / (riskPerUnit / price)) * 100) / 100)
    : 5;

  const entry = generateEntry(strategy, price, support, atr_14);

  const range = resistance - support;
  const takeProfit = [
    { price: round(price + range * 0.618), sell_pct: 30, label: "TP1 — 0.618 extension" },
    { price: round(resistance * 1.05), sell_pct: 40, label: "TP2 — resistance breakout" },
    { price: round(price + range * 1.618), sell_pct: 30, label: "TP3 — 1.618 extension" },
  ];

  return {
    entry,
    exit: {
      stop_loss: {
        price: stopLoss,
        loss_pct: round((stopLoss - price) / price * 100),
        type: "ATR_BASED"
      },
      take_profit: takeProfit,
    },
    position_size: {
      recommended_pct_of_portfolio: recommendedPct,
      max_risk_pct: portfolioRiskPct,
    }
  };
}

// ============================================
// Data Fetchers
// ============================================
async function fetchFearGreed(): Promise<number> {
  try {
    const res = await fetchWithTimeout("https://api.alternative.me/fng/?limit=1", 5000);
    if (!res.ok) return 50;
    const data: any = await res.json();
    return parseInt(data.data?.[0]?.value || "50");
  } catch {
    return 50;
  }
}

// ============================================
// Main Service
// ============================================
export async function tradeBlueprint(
  symbol: string,
  tokenAddress?: string,
  interval: string = "1h",
  portfolioRiskPct: number = 2
): Promise<object> {
  console.log(`📐 trade_blueprint: ${symbol}`);

  const pair = symbol.toUpperCase().endsWith("USDT") ? symbol.toUpperCase() : `${symbol.toUpperCase()}USDT`;

  try {
    // Step 1: Parallel data fetch
    const [klinesRes, fearGreed, safetyResult] = await Promise.all([
      fetchRetry(`https://api.binance.com/api/v3/klines?symbol=${pair}&interval=${interval}&limit=300`),
      fetchFearGreed(),
      tokenAddress ? instantVerdict(tokenAddress) : Promise.resolve(null)
    ]);

    if (!klinesRes.ok) {
      return makeError("trade_blueprint", "NOT_LISTED", `${symbol} not listed on Binance`);
    }

    const klinesData: any[] = await klinesRes.json();
    if (klinesData.length < 30) {
      return makeError("trade_blueprint", "INVALID_INPUT", `Insufficient candle data for ${symbol} (${klinesData.length} candles)`);
    }

    // Step 2: Calculate indicators
    const candles = parseBinanceKlines(klinesData);
    const tech = calcIndicators(candles, fearGreed);

    // Step 3: Select strategy
    const verdict = (safetyResult as any)?.verdict || "UNKNOWN";
    const { strategy, horizon, confidence } = selectStrategy(tech, verdict);

    // Step 4: Generate plan
    const plan = generatePlan(tech, strategy, portfolioRiskPct);

    // Step 5: One-liner
    const oneLiner = generateBlueprintOneLiner(strategy, {
      stop: plan.exit.stop_loss.price,
      tp1: plan.exit.take_profit[0]?.price,
      tp2: plan.exit.take_profit[1]?.price,
      price: round(tech.price),
      support: round(tech.support),
      risk: portfolioRiskPct,
      verdict,
      entry1: plan.entry.levels[0]?.price || "N/A",
      entry2: plan.entry.levels[1]?.price || "N/A",
    });

    return {
      service: "trade_blueprint",
      price: 0.15,
      timestamp: new Date().toISOString(),
      symbol: pair,
      current_price: tech.price,
      strategy,
      horizon,
      confidence,
      one_liner: oneLiner,
      technical: {
        rsi_14: round(tech.rsi_14),
        macd_histogram: round(tech.macd_histogram, 4),
        macd_cross: tech.macd_cross,
        bb_position: tech.bb_position,
        atr_14: round(tech.atr_14, 4),
        volume_ratio: round(tech.volume_ratio),
        trend_ema: tech.trend_ema,
        fear_greed: tech.fear_greed
      },
      plan,
      safety: safetyResult && (safetyResult as any).status !== "ERROR" ? {
        verdict,
        grade: (safetyResult as any).grade,
        note: "instant_verdict integrated"
      } : null
    };
  } catch (error: any) {
    const code: ErrorCode = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
    return makeError("trade_blueprint", code, error.message);
  }
}
