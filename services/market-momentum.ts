import { ErrorCode } from "../lib/types.js";
import { fetchRetry, makeError } from "../lib/api-client.js";

export async function marketMomentum(symbol: string, timeframe: string = "24h"): Promise<object> {
  console.log(`📈 market_momentum: ${symbol}`);

  const pair = symbol.toUpperCase().endsWith("USDT") ? symbol.toUpperCase() : `${symbol.toUpperCase()}USDT`;

  try {
    const [tickerRes, depthRes, tradesRes] = await Promise.all([
      fetchRetry(`https://api.binance.com/api/v3/ticker/24hr?symbol=${pair}`),
      fetchRetry(`https://api.binance.com/api/v3/depth?symbol=${pair}&limit=20`),
      fetchRetry(`https://api.binance.com/api/v3/trades?symbol=${pair}&limit=100`)
    ]);

    if (!tickerRes.ok) {
      return makeError("market_momentum", "NOT_LISTED", `${symbol} not listed on Binance`);
    }

    const ticker: any = await tickerRes.json();
    const depth: any = await depthRes.json();
    const trades: any = await tradesRes.json();

    const price = parseFloat(ticker.lastPrice);
    const change24h = parseFloat(ticker.priceChangePercent);
    const volume24h = parseFloat(ticker.quoteVolume);

    // Order book analysis
    const bidVolume = depth.bids?.reduce((s: number, [_, q]: any) => s + parseFloat(q), 0) || 0;
    const askVolume = depth.asks?.reduce((s: number, [_, q]: any) => s + parseFloat(q), 0) || 0;
    const imbalance = askVolume > 0 ? (bidVolume / askVolume) : 1;

    // Trade flow analysis
    const buyVolume = trades.filter((t: any) => t.isBuyerMaker === false).reduce((s: number, t: any) => s + parseFloat(t.quoteQty), 0);
    const sellVolume = trades.filter((t: any) => t.isBuyerMaker === true).reduce((s: number, t: any) => s + parseFloat(t.quoteQty), 0);
    const flowRatio = sellVolume > 0 ? buyVolume / sellVolume : 1;

    // Calculate momentum score
    let momentum = 0;
    if (change24h > 5) momentum += 2;
    else if (change24h > 2) momentum += 1;
    else if (change24h < -5) momentum -= 2;
    else if (change24h < -2) momentum -= 1;

    if (imbalance > 1.3) momentum += 2;
    else if (imbalance > 1.1) momentum += 1;
    else if (imbalance < 0.7) momentum -= 2;
    else if (imbalance < 0.9) momentum -= 1;

    if (flowRatio > 1.5) momentum += 1;
    else if (flowRatio < 0.67) momentum -= 1;

    // Signal determination
    let signal: string, confidence: number;
    if (momentum >= 4) { signal = "STRONG_LONG"; confidence = 85; }
    else if (momentum >= 2) { signal = "LEAN_LONG"; confidence = 70; }
    else if (momentum <= -4) { signal = "STRONG_SHORT"; confidence = 85; }
    else if (momentum <= -2) { signal = "LEAN_SHORT"; confidence = 70; }
    else { signal = "NEUTRAL"; confidence = 50; }

    // Calculate levels
    const high = parseFloat(ticker.highPrice);
    const low = parseFloat(ticker.lowPrice);
    const range = high - low;

    return {
      service: "market_momentum",
      price: 0.05,
      timestamp: new Date().toISOString(),
      symbol: pair,
      current_price: price,
      change_24h_pct: change24h,
      volume_24h_usd: volume24h,
      momentum: {
        order_book_imbalance: parseFloat(imbalance.toFixed(2)),
        buy_sell_flow_ratio: parseFloat(flowRatio.toFixed(2)),
        volume_trend: volume24h > parseFloat(ticker.prevClosePrice) * 1.2 ? "INCREASING" : "STABLE"
      },
      signal,
      confidence,
      reasoning: `${signal === "NEUTRAL" ? "Mixed signals" : signal.includes("LONG") ? "Bullish pressure" : "Bearish pressure"}: Order book ${imbalance > 1.1 ? "buy" : imbalance < 0.9 ? "sell" : "balanced"} side heavy (${imbalance.toFixed(2)}x), ${change24h > 0 ? "+" : ""}${change24h.toFixed(1)}% 24h change.`,
      levels: {
        support: parseFloat((low + range * 0.236).toFixed(2)),
        resistance: parseFloat((high - range * 0.236).toFixed(2)),
        entry_zone: `${(price * 0.99).toFixed(2)}-${(price * 1.005).toFixed(2)}`,
        stop_loss: parseFloat((price * 0.95).toFixed(2)),
        target_1: parseFloat((price * 1.05).toFixed(2)),
        target_2: parseFloat((price * 1.10).toFixed(2))
      }
    };
  } catch (error: any) {
    const code: ErrorCode = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
    return makeError("market_momentum", code, error.message);
  }
}
