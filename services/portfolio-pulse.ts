import { ErrorCode } from "../lib/types.js";
import { makeError } from "../lib/api-client.js";
import { instantVerdict } from "./instant-verdict.js";

export async function portfolioPulse(tokens: string[]): Promise<object> {
  console.log(`📊 portfolio_pulse: ${tokens.length} tokens`);

  const maxTokens = 10;
  const tokensToAnalyze = tokens.slice(0, maxTokens);

  try {
    const results = await Promise.all(
      tokensToAnalyze.map(t => instantVerdict(t))
    );

    const breakdown = results.map((r: any) => ({
      token: r.token?.address || "unknown",
      symbol: r.token?.symbol || "???",
      grade: r.grade || "?",
      verdict: r.verdict || "ERROR",
      key_concern: r.one_liner || r.message || "Analysis failed"
    }));

    const verdicts = breakdown.map(b => b.verdict);
    const scamCount = verdicts.filter(v => v === "SCAM" || v === "DANGER").length;
    const cautionCount = verdicts.filter(v => v === "CAUTION").length;
    const safeCount = verdicts.filter(v => v === "SAFE").length;

    let portfolioHealth: string;
    if (scamCount > 0) portfolioHealth = "CRITICAL";
    else if (cautionCount > tokensToAnalyze.length / 2) portfolioHealth = "AT_RISK";
    else if (safeCount >= tokensToAnalyze.length / 2) portfolioHealth = "HEALTHY";
    else portfolioHealth = "MODERATE";

    const alerts: string[] = [];
    breakdown.forEach(b => {
      if (b.verdict === "SCAM") alerts.push(`🚨 ${b.symbol}: SCAM DETECTED - Exit immediately`);
      else if (b.verdict === "DANGER") alerts.push(`⚠️ ${b.symbol}: High risk - Consider exiting`);
    });

    const portfolioAction = scamCount > 0
      ? `URGENT: ${scamCount} token(s) flagged as dangerous. Exit these positions immediately.`
      : cautionCount > 0
        ? `${cautionCount} token(s) need attention. Review and consider reducing exposure.`
        : "Portfolio looks healthy. Continue monitoring.";

    return {
      service: "portfolio_pulse",
      price: 0.10,
      timestamp: new Date().toISOString(),
      tokens_analyzed: tokensToAnalyze.length,
      portfolio_health: portfolioHealth,
      breakdown,
      alerts: alerts.length > 0 ? alerts : ["✅ No critical alerts"],
      portfolio_action: portfolioAction,
      summary: {
        safe: safeCount,
        caution: cautionCount,
        danger: scamCount
      }
    };
  } catch (error: any) {
    const code: ErrorCode = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
    return makeError("portfolio_pulse", code, error.message);
  }
}
