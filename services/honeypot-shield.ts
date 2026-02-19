import { ErrorCode, SUPPORTED_CHAINS } from "../lib/types.js";
import { fetchRetry, makeError } from "../lib/api-client.js";

export async function honeypotShield(tokenAddress: string, chain: string = "base", spenderAddress?: string): Promise<object> {
  console.log(`🛡️ honeypot_shield: ${tokenAddress}`);

  try {
    const chainId = SUPPORTED_CHAINS[chain] || "8453";

    const goplusRes = await fetchRetry(`https://api.gopluslabs.io/api/v1/token_security/${chainId}?contract_addresses=${tokenAddress}`);
    const goplusData: any = await goplusRes.json();
    const token = goplusData.result?.[tokenAddress.toLowerCase()] || {};

    const buyTax = parseFloat(token.buy_tax || "0") * 100;
    const sellTax = parseFloat(token.sell_tax || "0") * 100;

    const result: any = {
      service: "honeypot_shield",
      price: 0.01,
      timestamp: new Date().toISOString(),
      token: tokenAddress,
      chain,
      is_honeypot: token.is_honeypot === "1",
      buy_tax: buyTax,
      sell_tax: sellTax,
      tax_modifiable: token.slippage_modifiable === "1",
      max_tx_limit: token.transfer_pausable === "1" ? "restricted" : "none",
      blacklist_function: token.is_blacklisted === "1",
      pause_function: token.transfer_pausable === "1",
      proxy_contract: token.is_proxy === "1",
      owner_can_mint: token.is_mintable === "1",
      risk_flags: [] as string[]
    };

    if (result.is_honeypot) result.risk_flags.push("HONEYPOT");
    if (result.tax_modifiable) result.risk_flags.push("tax_modifiable");
    if (result.blacklist_function) result.risk_flags.push("blacklist_function");
    if (result.owner_can_mint) result.risk_flags.push("mintable");
    if (buyTax > 10 || sellTax > 10) result.risk_flags.push("high_tax");

    if (spenderAddress) {
      const knownRouters: Record<string, string> = {
        "0x7a250d5630b4cf539739df2c5dacb4c659f2488d": "Uniswap V2 Router",
        "0xe592427a0aece92de3edee1f18e0157c05861564": "Uniswap V3 Router",
        "0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45": "Uniswap Universal Router"
      };
      result.approval_check = {
        spender: spenderAddress,
        spender_is_known_protocol: knownRouters[spenderAddress.toLowerCase()] || "Unknown",
        recommended_allowance: "exact amount needed"
      };
    }

    if (result.is_honeypot) {
      result.verdict = "BLOCKED";
      result.one_liner = "HONEYPOT - Cannot sell tokens. Do not approve.";
    } else if (result.risk_flags.length >= 3) {
      result.verdict = "DANGEROUS";
      result.one_liner = `Multiple risks: ${result.risk_flags.join(", ")}. Avoid.`;
    } else if (result.risk_flags.length > 0) {
      result.verdict = "PROCEED_WITH_CAUTION";
      result.one_liner = `Risks: ${result.risk_flags.join(", ")}. Use exact approval amounts.`;
    } else {
      result.verdict = "SAFE";
      result.one_liner = "No honeypot or major risks detected. Safe to proceed.";
    }

    return result;
  } catch (error: any) {
    const code: ErrorCode = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
    return makeError("honeypot_shield", code, error.message);
  }
}
