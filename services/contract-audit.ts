import { ErrorCode, SUPPORTED_CHAINS } from "../lib/types.js";
import { fetchRetry, makeError } from "../lib/api-client.js";
import { isVirtualsWhitelistedAddress, getVirtualsLabel } from "../lib/virtuals-whitelist.js";

export async function contractAudit(tokenAddress: string, chain: string = "base"): Promise<object> {
  console.log(`📝 contract_audit: ${tokenAddress}`);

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

    const ownerAddress = token.owner_address || "unknown";
    const ownerIsRenounced = ownerAddress === "0x0000000000000000000000000000000000000000";

    let rawTop10Pct = 0;
    let adjustedTop10Pct = 0;
    const whitelistedAddresses: Array<{ address: string; label: string; note: string }> = [];

    if (token.holders && Array.isArray(token.holders)) {
      const top10 = token.holders.slice(0, 10);
      rawTop10Pct = top10.reduce((sum: number, h: any) => sum + parseFloat(h.percent || "0") * 100, 0);
      adjustedTop10Pct = rawTop10Pct;

      for (const holder of top10) {
        const addr = holder.address?.toLowerCase();
        if (addr && isVirtualsWhitelistedAddress(addr)) {
          const holderPct = parseFloat(holder.percent || "0") * 100;
          adjustedTop10Pct = Math.max(0, adjustedTop10Pct - holderPct);
          whitelistedAddresses.push({
            address: addr,
            label: getVirtualsLabel(addr) || "Virtuals Protocol",
            note: `Holds ${holderPct.toFixed(2)}% — excluded from concentration metrics (Automated Capital Formation)`
          });
        }
      }
    }

    const auditFindings: Array<{ severity: string; finding: string; detail: string }> = [];

    if (token.is_honeypot === "1") {
      auditFindings.push({ severity: "CRITICAL", finding: "Honeypot Detected", detail: "Token cannot be sold after purchase." });
    }
    if (token.cannot_sell_all === "1") {
      auditFindings.push({ severity: "CRITICAL", finding: "Sell Restriction", detail: "Cannot sell all tokens at once." });
    }
    if (token.owner_change_balance === "1") {
      auditFindings.push({ severity: "HIGH", finding: "Owner Can Modify Balances", detail: "Contract owner can change token balances." });
    }
    if (!ownerIsRenounced && token.can_take_back_ownership === "1") {
      auditFindings.push({ severity: "HIGH", finding: "Ownership Reclaimable", detail: "Renounced ownership can be reclaimed." });
    }
    if (token.is_mintable === "1") {
      auditFindings.push({ severity: "MEDIUM", finding: "Mintable", detail: "Additional tokens can be minted." });
    }
    if (token.transfer_pausable === "1") {
      auditFindings.push({ severity: "MEDIUM", finding: "Transfers Pausable", detail: "Token transfers can be paused by owner." });
    }
    if (token.is_blacklisted === "1") {
      auditFindings.push({ severity: "MEDIUM", finding: "Blacklist Function", detail: "Contract has address blacklisting capability." });
    }
    if (token.slippage_modifiable === "1") {
      auditFindings.push({ severity: "MEDIUM", finding: "Tax Modifiable", detail: "Buy/sell tax can be changed by owner." });
    }
    if (token.is_proxy === "1") {
      auditFindings.push({ severity: "LOW", finding: "Proxy Contract", detail: "Uses proxy pattern — implementation can be upgraded." });
    }
    if (token.is_open_source !== "1") {
      auditFindings.push({ severity: "LOW", finding: "Unverified Source", detail: "Contract source code is not verified on block explorer." });
    }

    const buyTax = parseFloat(token.buy_tax || "0") * 100;
    const sellTax = parseFloat(token.sell_tax || "0") * 100;
    if (buyTax > 5 || sellTax > 5) {
      auditFindings.push({ severity: "MEDIUM", finding: "High Tax", detail: `Buy: ${buyTax.toFixed(1)}%, Sell: ${sellTax.toFixed(1)}%` });
    }

    const criticalCount = auditFindings.filter(f => f.severity === "CRITICAL").length;
    const highCount = auditFindings.filter(f => f.severity === "HIGH").length;
    const mediumCount = auditFindings.filter(f => f.severity === "MEDIUM").length;

    let auditGrade: string, auditVerdict: string;
    if (criticalCount > 0) { auditGrade = "F"; auditVerdict = "FAIL — Critical vulnerabilities found"; }
    else if (highCount > 0) { auditGrade = "D"; auditVerdict = "DANGEROUS — High-risk issues found"; }
    else if (mediumCount >= 3) { auditGrade = "C"; auditVerdict = "CAUTION — Multiple medium-risk issues"; }
    else if (mediumCount > 0) { auditGrade = "B"; auditVerdict = "ACCEPTABLE — Minor issues found"; }
    else { auditGrade = "A"; auditVerdict = "PASS — No significant issues found"; }

    return {
      service: "contract_audit",
      price: 0.08,
      timestamp: new Date().toISOString(),
      token: {
        address: tokenAddress,
        name: pair?.baseToken?.name || "Unknown",
        symbol: pair?.baseToken?.symbol || "???",
        chain
      },
      audit_grade: auditGrade,
      audit_verdict: auditVerdict,
      findings: auditFindings,
      findings_summary: {
        critical: criticalCount,
        high: highCount,
        medium: mediumCount,
        low: auditFindings.filter(f => f.severity === "LOW").length,
        total: auditFindings.length
      },
      contract_info: {
        is_open_source: token.is_open_source === "1",
        is_proxy: token.is_proxy === "1",
        owner_address: ownerAddress,
        ownership_renounced: ownerIsRenounced,
        creator_address: token.creator_address || "unknown"
      },
      tax_info: {
        buy_tax_pct: buyTax,
        sell_tax_pct: sellTax,
        tax_modifiable: token.slippage_modifiable === "1"
      },
      holder_concentration: {
        raw_top10_holder_pct: rawTop10Pct,
        adjusted_top10_holder_pct: adjustedTop10Pct,
        virtuals_whitelisted: whitelistedAddresses,
        note: whitelistedAddresses.length > 0
          ? "Top-10 holder % adjusted: Virtuals Protocol addresses excluded from insider/team metrics."
          : "No Virtuals Protocol addresses detected in top holders."
      }
    };
  } catch (error: any) {
    const code: ErrorCode = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
    return makeError("contract_audit", code, error.message);
  }
}
