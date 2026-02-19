import { ErrorCode } from "../lib/types.js";
import { fetchRetry, makeError } from "../lib/api-client.js";
import { instantVerdict } from "./instant-verdict.js";
import { whaleRadar } from "./whale-radar.js";
import { marketMomentum } from "./market-momentum.js";

export async function deepVerdict(tokenAddress: string, symbol: string = ""): Promise<object> {
  console.log(`🔬 deep_verdict: ${tokenAddress}`);

  try {
    const [instantRes, whaleRes, dexRes] = await Promise.all([
      instantVerdict(tokenAddress),
      whaleRadar(tokenAddress),
      fetchRetry(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`).then(r => r.json())
    ]) as [any, any, any];

    const pair = dexRes.pairs?.[0];
    if (!pair) {
      return makeError("deep_verdict", "TOKEN_NOT_FOUND", "Token not found on any DEX");
    }

    let marketRes: any = null;
    if (symbol) {
      marketRes = await marketMomentum(symbol);
    }

    const concerns: string[] = [];
    const positives: string[] = [];

    if (instantRes.verdict === "SCAM" || instantRes.verdict === "DANGER") {
      concerns.push(`Security: ${instantRes.one_liner}`);
    } else if (instantRes.verdict === "SAFE") {
      positives.push("Contract security verified");
    }

    if (whaleRes.verdict === "DISTRIBUTION") {
      concerns.push(`Whale activity: ${whaleRes.insight}`);
    } else if (whaleRes.verdict === "ACCUMULATION") {
      positives.push("Smart money accumulating");
    }

    const liquidity = pair.liquidity?.usd || 0;
    if (liquidity < 50000) concerns.push("Low liquidity (<$50K)");
    else if (liquidity > 500000) positives.push("Strong liquidity");

    let overallSignal: string, confidence: string;
    const score = positives.length - concerns.length;

    if (score >= 2) { overallSignal = "BUY"; confidence = "HIGH"; }
    else if (score >= 1) { overallSignal = "BUY"; confidence = "MEDIUM"; }
    else if (score <= -2) { overallSignal = "SELL"; confidence = "HIGH"; }
    else if (score <= -1) { overallSignal = "SELL"; confidence = "MEDIUM"; }
    else { overallSignal = "HOLD"; confidence = "LOW"; }

    const investmentThesis = concerns.length > positives.length
      ? `Risk outweighs reward. ${concerns[0]} Consider avoiding or reducing exposure.`
      : positives.length > concerns.length
        ? `Favorable setup. ${positives[0]} ${concerns.length > 0 ? `Watch for: ${concerns[0]}` : "No major red flags."}`
        : "Mixed signals. Wait for clearer direction before committing.";

    return {
      service: "deep_verdict",
      price: 0.30,
      timestamp: new Date().toISOString(),
      token: {
        name: pair.baseToken?.name,
        symbol: pair.baseToken?.symbol,
        address: tokenAddress
      },
      verdict: instantRes.verdict,
      grade: instantRes.grade,
      investment_thesis: investmentThesis,
      on_chain: {
        liquidity_usd: liquidity,
        volume_24h: pair.volume?.h24 || 0,
        price_usd: pair.priceUsd,
        price_change_24h: pair.priceChange?.h24 || 0,
        unique_holders: "N/A"
      },
      security: {
        honeypot: instantRes.flags?.honeypot,
        contract_verified: instantRes.flags?.contract_verified,
        ownership_renounced: instantRes.flags?.ownership_renounced,
        risk_score: instantRes.risk_score
      },
      whale_activity: {
        verdict: whaleRes.verdict,
        net_flow: whaleRes.net_flow,
        insight: whaleRes.insight
      },
      market: marketRes && marketRes.status !== "ERROR" ? {
        signal: marketRes?.signal,
        momentum: marketRes?.momentum,
        levels: marketRes?.levels
      } : null,
      action: {
        signal: overallSignal,
        confidence,
        position_size: overallSignal === "BUY" && confidence === "HIGH" ? "moderate (5-10%)" : "small (2-5%)",
        stop_loss: "-20% from entry",
        concerns,
        positives
      }
    };
  } catch (error: any) {
    const code: ErrorCode = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
    return makeError("deep_verdict", code, error.message);
  }
}
