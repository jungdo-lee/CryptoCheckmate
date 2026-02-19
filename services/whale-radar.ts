import { ErrorCode } from "../lib/types.js";
import { fetchRetry, makeError } from "../lib/api-client.js";

export async function whaleRadar(tokenAddress: string): Promise<object> {
  console.log(`🐋 whale_radar: ${tokenAddress}`);

  try {
    const dexRes = await fetchRetry(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
    const dexData: any = await dexRes.json();

    if (!dexData.pairs?.length) {
      return makeError("whale_radar", "TOKEN_NOT_FOUND", "Token not found on any DEX");
    }

    const pair = dexData.pairs[0];
    const txns = pair.txns || {};

    const h1 = txns.h1 || { buys: 0, sells: 0 };
    const h24 = txns.h24 || { buys: 0, sells: 0 };

    const h1Total = h1.buys + h1.sells;
    const h24Avg = (h24.buys + h24.sells) / 24;
    const txnSurge = h24Avg > 0 ? h1Total / h24Avg : 1;

    const vol1h = pair.volume?.h1 || 0;
    const vol24h = pair.volume?.h24 || 0;
    const vol24hAvg = vol24h / 24;
    const volumeSurge = vol24hAvg > 0 ? vol1h / vol24hAvg : 1;

    const buyPressure = h1.buys > h1.sells * 1.5;
    const sellPressure = h1.sells > h1.buys * 1.5;

    let netFlow: string, verdict: string, action: string;

    if (sellPressure && volumeSurge > 2) {
      netFlow = "HEAVY_OUTFLOW"; verdict = "DISTRIBUTION"; action = "REDUCE_OR_EXIT";
    } else if (buyPressure && volumeSurge > 2) {
      netFlow = "HEAVY_INFLOW"; verdict = "ACCUMULATION"; action = "CONSIDER_ENTRY";
    } else if (sellPressure) {
      netFlow = "OUTFLOW"; verdict = "DISTRIBUTION"; action = "MONITOR_CLOSELY";
    } else if (buyPressure) {
      netFlow = "INFLOW"; verdict = "ACCUMULATION"; action = "HOLD_OR_ADD";
    } else {
      netFlow = "NEUTRAL"; verdict = "NEUTRAL"; action = "NO_ACTION_NEEDED";
    }

    const insight = verdict === "DISTRIBUTION"
      ? `Selling pressure detected. ${h1.sells} sells vs ${h1.buys} buys in last hour. Volume ${volumeSurge.toFixed(1)}x normal. Watch for exit liquidity.`
      : verdict === "ACCUMULATION"
        ? `Buying pressure detected. ${h1.buys} buys vs ${h1.sells} sells in last hour. Volume ${volumeSurge.toFixed(1)}x normal. Smart money may be entering.`
        : `Balanced activity. ${h1Total} transactions in last hour. Normal trading patterns.`;

    return {
      service: "whale_radar",
      price: 0.05,
      timestamp: new Date().toISOString(),
      token: {
        address: tokenAddress,
        name: pair.baseToken?.name,
        symbol: pair.baseToken?.symbol
      },
      whale_activity_24h: {
        total_txns_1h: h1Total,
        total_txns_24h: h24.buys + h24.sells,
        buys_1h: h1.buys,
        sells_1h: h1.sells,
        txn_surge_multiplier: parseFloat(txnSurge.toFixed(2)),
        volume_surge_multiplier: parseFloat(volumeSurge.toFixed(2))
      },
      net_flow: netFlow,
      verdict,
      confidence: volumeSurge > 2 ? 85 : volumeSurge > 1.5 ? 70 : 55,
      insight,
      action
    };
  } catch (error: any) {
    const code: ErrorCode = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
    return makeError("whale_radar", code, error.message);
  }
}
