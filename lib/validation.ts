import { ServiceRequest, ServiceType, VALID_SERVICES, SUPPORTED_CHAINS } from "./types.js";

export function validateRequest(req: string | undefined): { valid: boolean; error?: string; parsed?: ServiceRequest } {
  if (!req?.trim()) return { valid: false, error: "Empty request" };

  let parsed: ServiceRequest;
  try { parsed = JSON.parse(req); }
  catch { return { valid: false, error: "Invalid JSON format. Expected JSON object." }; }

  // Check for malicious content
  const suspicious = [/<script/i, /javascript:/i, /\beval\s*\(/i, /\bexec\s*\(/i, /on\w+\s*=/i];
  const str = JSON.stringify(parsed);
  for (const p of suspicious) {
    if (p.test(str)) return { valid: false, error: "Suspicious content rejected" };
  }

  // Validate service type
  if (parsed.service && !VALID_SERVICES.includes(parsed.service)) {
    return { valid: false, error: `Unsupported service: "${parsed.service}". Supported: ${VALID_SERVICES.join(", ")}` };
  }

  // Validate token address format (if provided)
  const tokenAddr = parsed.tokenAddress || parsed.token;
  if (tokenAddr && !/^0x[a-fA-F0-9]{40}$/.test(tokenAddr)) {
    return { valid: false, error: `Invalid token address format: "${tokenAddr}". Expected 0x-prefixed 40-character hex.` };
  }

  // Validate chain (if provided)
  if (parsed.chain && !(parsed.chain in SUPPORTED_CHAINS)) {
    return { valid: false, error: `Unsupported chain: "${parsed.chain}". Supported: ${Object.keys(SUPPORTED_CHAINS).join(", ")}` };
  }

  // Validate portfolio_pulse requires tokens array
  if (parsed.service === "portfolio_pulse") {
    if (!parsed.tokens || !Array.isArray(parsed.tokens) || parsed.tokens.length === 0) {
      return { valid: false, error: "portfolio_pulse requires a non-empty 'tokens' array." };
    }
    for (const t of parsed.tokens) {
      if (!/^0x[a-fA-F0-9]{40}$/.test(t)) {
        return { valid: false, error: `Invalid token address in tokens array: "${t}"` };
      }
    }
  }

  // Validate market_momentum requires symbol (CEX API needs a trading symbol, not a contract address)
  if (parsed.service === "market_momentum" && !parsed.symbol) {
    return { valid: false, error: "market_momentum requires 'symbol' (e.g. \"BTC\", \"ETH\"). Contract address alone is not sufficient for CEX lookups." };
  }

  // Require at least one token identifier for token-based services
  const tokenServices: ServiceType[] = ["instant_verdict", "honeypot_shield", "whale_radar", "deep_verdict", "contract_audit"];
  if (parsed.service && tokenServices.includes(parsed.service)) {
    if (!parsed.tokenAddress && !parsed.token && !parsed.tokenName) {
      return { valid: false, error: `Service "${parsed.service}" requires 'tokenAddress', 'token', or 'tokenName'.` };
    }
  }

  // narrative_scanner: needs at least one token identifier (address, name, or symbol)
  if (parsed.service === "narrative_scanner") {
    if (!parsed.tokenAddress && !parsed.token && !parsed.tokenName && !parsed.symbol) {
      return { valid: false, error: "narrative_scanner requires 'tokenAddress', 'tokenName', or 'symbol'." };
    }
  }

  // trade_blueprint: requires symbol for Binance CEX candle data
  if (parsed.service === "trade_blueprint" && !parsed.symbol) {
    return { valid: false, error: "trade_blueprint requires 'symbol' (e.g. \"BTC\", \"ETH\"). Binance candle data needs a CEX symbol." };
  }

  return { valid: true, parsed };
}
