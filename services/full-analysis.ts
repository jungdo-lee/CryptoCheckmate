import { deepVerdict } from "./deep-verdict.js";

export async function fullAnalysis(tokenAddress: string, symbol: string): Promise<object> {
  console.log(`🤖 full_analysis (legacy): ${tokenAddress}`);

  const deep = await deepVerdict(tokenAddress, symbol) as any;

  if (deep.status === "ERROR") {
    return deep;
  }

  return {
    service: "full_analysis",
    version: "3.0",
    status: "OK",
    price: 0.03,
    timestamp: new Date().toISOString(),
    summary: {
      signal: deep.action?.signal || "HOLD",
      confidence: deep.action?.confidence || "LOW",
      reasons: [...(deep.action?.positives || []), ...(deep.action?.concerns || [])],
      action_required: deep.verdict === "SCAM" || deep.verdict === "DANGER"
    },
    key_metrics: {
      token: deep.token,
      price: { dex_usd: deep.on_chain?.price_usd, change_24h_percent: deep.on_chain?.price_change_24h },
      liquidity: { total_usd: deep.on_chain?.liquidity_usd, is_sufficient: (deep.on_chain?.liquidity_usd || 0) > 50000 },
      risk: { score: deep.security?.risk_score, level: deep.verdict }
    },
    safety: {
      verdict: deep.verdict,
      honeypot: { is_honeypot: deep.security?.honeypot },
      recommendation: deep.investment_thesis
    },
    trading_insights: {
      whale_activity: deep.whale_activity,
      market: deep.market
    },
    usage_hints: {
      for_trading_bot: "Use summary.signal for trade decisions",
      for_safety_check: "Check safety.verdict before any trade"
    }
  };
}
