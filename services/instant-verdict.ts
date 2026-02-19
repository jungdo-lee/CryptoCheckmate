import { ErrorCode, SUPPORTED_CHAINS } from "../lib/types.js";
import { fetchRetry, makeError } from "../lib/api-client.js";
import { isVirtualsWhitelistedAddress, getVirtualsLabel } from "../lib/virtuals-whitelist.js";

export async function instantVerdict(tokenAddress: string, chain: string = "base"): Promise<object> {
  console.log(`⚡ instant_verdict: ${tokenAddress}`);

  try {
    const chainId = SUPPORTED_CHAINS[chain] || "8453";

    const [goplusRes, dexRes] = await Promise.all([
      fetchRetry(`https://api.gopluslabs.io/api/v1/token_security/${chainId}?contract_addresses=${tokenAddress}`),
      fetchRetry(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`)
    ]);

    const goplusData: any = await goplusRes.json();
    const dexData: any = await dexRes.json();

    const token = goplusData.result?.[tokenAddress.toLowerCase()] || {};
    const pair = dexData.pairs?.[0];

    // Risk scoring
    let riskScore = 0;

    // Calculate top-10 holder concentration,
    // excluding Virtuals Protocol whitelisted addresses
    let rawTop10Pct = 0;
    let adjustedTop10Pct = 0;
    const whitelistedHolders: string[] = [];

    if (token.holders && Array.isArray(token.holders)) {
      const top10 = token.holders.slice(0, 10);
      rawTop10Pct = top10.reduce((sum: number, h: any) => sum + parseFloat(h.percent || "0") * 100, 0);
      adjustedTop10Pct = rawTop10Pct;

      for (const holder of top10) {
        const addr = holder.address?.toLowerCase();
        if (addr && isVirtualsWhitelistedAddress(addr)) {
          const holderPct = parseFloat(holder.percent || "0") * 100;
          adjustedTop10Pct = Math.max(0, adjustedTop10Pct - holderPct);
          whitelistedHolders.push(addr);
        }
      }
    }

    const lockedLpPct = token.lp_holders
      ? token.lp_holders.filter((h: any) => h.is_locked === 1).reduce((s: number, h: any) => s + parseFloat(h.percent || "0") * 100, 0)
      : 0;

    const flags: any = {
      honeypot: token.is_honeypot === "1",
      contract_verified: token.is_open_source === "1",
      ownership_renounced: token.owner_address === "0x0000000000000000000000000000000000000000",
      top10_holder_pct: adjustedTop10Pct,
      raw_top10_holder_pct: rawTop10Pct,
      liquidity_locked: lockedLpPct > 50,
      locked_lp_pct: lockedLpPct,
      virtuals_whitelisted_holders: whitelistedHolders.map(addr => ({
        address: addr,
        label: getVirtualsLabel(addr),
        note: "Excluded from concentration metrics (Virtuals Automated Capital Formation)"
      }))
    };

    if (flags.honeypot) riskScore += 40;
    if (token.cannot_sell_all === "1") riskScore += 30;
    if (token.owner_change_balance === "1") riskScore += 20;
    if (!flags.ownership_renounced && token.can_take_back_ownership === "1") riskScore += 15;
    if (flags.top10_holder_pct > 50) riskScore += 10;
    if (parseFloat(token.buy_tax || "0") > 0.1 || parseFloat(token.sell_tax || "0") > 0.1) riskScore += 10;
    if (!flags.contract_verified) riskScore += 10;

    // Determine verdict
    let verdict: string, grade: string, action: string, confidence: number;

    if (riskScore >= 50) {
      verdict = "SCAM"; grade = "F"; action = "RUN"; confidence = 90;
    } else if (riskScore >= 30) {
      verdict = "DANGER"; grade = "D"; action = "AVOID"; confidence = 80;
    } else if (riskScore >= 15) {
      verdict = "CAUTION"; grade = "C"; action = "LIMIT_EXPOSURE"; confidence = 70;
    } else {
      verdict = "SAFE"; grade = "B+"; action = "FULL_SEND"; confidence = 75;
    }

    // Generate one-liner
    const concerns: string[] = [];
    if (flags.honeypot) concerns.push("HONEYPOT DETECTED");
    if (!flags.ownership_renounced) concerns.push("owner active");
    if (flags.top10_holder_pct > 40) concerns.push(`concentrated holders (${flags.top10_holder_pct.toFixed(1)}%)`);
    if (!flags.contract_verified) concerns.push("unverified contract");
    if (!flags.liquidity_locked) concerns.push("LP not locked");

    const oneLiner = concerns.length > 0
      ? `${concerns.join(", ")}. ${action === "RUN" ? "Do not invest." : action === "AVOID" ? "High risk - avoid." : "Proceed with caution."}`
      : `Contract verified, ownership renounced, LP locked (${flags.locked_lp_pct}%), healthy distribution. Looks safe.`;

    return {
      service: "instant_verdict",
      price: 0.01,
      timestamp: new Date().toISOString(),
      token: {
        address: tokenAddress,
        name: pair?.baseToken?.name || "Unknown",
        symbol: pair?.baseToken?.symbol || "???",
        chain
      },
      verdict,
      confidence,
      grade,
      risk_score: Math.min(100, riskScore),
      flags,
      one_liner: oneLiner,
      action
    };
  } catch (error: any) {
    const code: ErrorCode = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
    return makeError("instant_verdict", code, error.message);
  }
}
