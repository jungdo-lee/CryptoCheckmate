// test-invalid-request.ts - Request Validation Test (matches seller.ts v3.0)
import dotenv from "dotenv";
dotenv.config();

interface ValidationResult {
  valid: boolean;
  error?: string;
}

type ServiceType =
  | "instant_verdict"
  | "honeypot_shield"
  | "market_momentum"
  | "whale_radar"
  | "deep_verdict"
  | "portfolio_pulse"
  | "contract_audit"
  | "full_analysis"
  | "narrative_scanner"
  | "trade_blueprint";

const VALID_SERVICES: ServiceType[] = [
  "instant_verdict", "honeypot_shield", "market_momentum",
  "whale_radar", "deep_verdict", "portfolio_pulse",
  "contract_audit", "full_analysis",
  "narrative_scanner", "trade_blueprint"
];

const SUPPORTED_CHAINS: Record<string, string> = {
  ethereum: "1", bsc: "56", base: "8453", arbitrum: "42161", polygon: "137"
};

// Validation function (mirrors seller.ts v3.0 logic)
function validateRequest(requirement: string | undefined): ValidationResult {
  if (!requirement?.trim()) {
    return { valid: false, error: "Empty request" };
  }

  let parsed: any;
  try {
    parsed = JSON.parse(requirement);
  } catch {
    return { valid: false, error: "Invalid JSON format. Expected JSON object." };
  }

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

  // Validate market_momentum requires symbol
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

  // narrative_scanner requires at least one token identifier
  if (parsed.service === "narrative_scanner") {
    if (!parsed.tokenAddress && !parsed.token && !parsed.tokenName && !parsed.symbol) {
      return { valid: false, error: "narrative_scanner requires 'tokenAddress', 'tokenName', or 'symbol'." };
    }
  }

  // trade_blueprint requires symbol for Binance CEX data
  if (parsed.service === "trade_blueprint" && !parsed.symbol) {
    return { valid: false, error: "trade_blueprint requires 'symbol' (e.g. \"BTC\", \"ETH\"). Binance candle data needs a CEX symbol." };
  }

  return { valid: true };
}

// Test Cases
const testCases: Array<{ name: string; input: string; expectValid: boolean }> = [
  // Basic validation
  { name: "Empty Request", input: "", expectValid: false },
  { name: "Invalid JSON", input: "not a json", expectValid: false },

  // Token address validation
  { name: "Invalid tokenAddress Format", input: JSON.stringify({ tokenAddress: "invalid_address" }), expectValid: false },
  { name: "Short tokenAddress", input: JSON.stringify({ tokenAddress: "0x1234" }), expectValid: false },

  // Service validation
  { name: "Invalid Service Type", input: JSON.stringify({ tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", service: "quick_scan" }), expectValid: false },
  { name: "Old Service Name (deep_dive)", input: JSON.stringify({ tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", service: "deep_dive" }), expectValid: false },

  // Security
  { name: "Script Injection", input: JSON.stringify({ tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", symbol: "<script>alert(1)</script>" }), expectValid: false },
  { name: "Javascript URI Injection", input: JSON.stringify({ tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", symbol: "javascript:void(0)" }), expectValid: false },

  // Chain validation
  { name: "Unsupported Chain", input: JSON.stringify({ tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", chain: "solana" }), expectValid: false },

  // market_momentum requires symbol
  { name: "market_momentum Without Symbol", input: JSON.stringify({ service: "market_momentum", tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b" }), expectValid: false },
  { name: "market_momentum With Symbol", input: JSON.stringify({ service: "market_momentum", symbol: "BTC" }), expectValid: true },

  // portfolio_pulse requires tokens array
  { name: "portfolio_pulse Without Tokens", input: JSON.stringify({ service: "portfolio_pulse" }), expectValid: false },
  { name: "portfolio_pulse With Invalid Token", input: JSON.stringify({ service: "portfolio_pulse", tokens: ["not_an_address"] }), expectValid: false },
  { name: "portfolio_pulse Valid", input: JSON.stringify({ service: "portfolio_pulse", tokens: ["0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b"] }), expectValid: true },

  // Token-based services require token identifier
  { name: "instant_verdict Without Token", input: JSON.stringify({ service: "instant_verdict" }), expectValid: false },
  { name: "honeypot_shield Without Token", input: JSON.stringify({ service: "honeypot_shield" }), expectValid: false },

  // narrative_scanner validation
  { name: "narrative_scanner Without Any Identifier", input: JSON.stringify({ service: "narrative_scanner" }), expectValid: false },
  { name: "narrative_scanner With Symbol Only", input: JSON.stringify({ service: "narrative_scanner", symbol: "VIRTUAL" }), expectValid: true },
  { name: "narrative_scanner With tokenAddress", input: JSON.stringify({ service: "narrative_scanner", tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b" }), expectValid: true },

  // trade_blueprint validation
  { name: "trade_blueprint Without Symbol", input: JSON.stringify({ service: "trade_blueprint", tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b" }), expectValid: false },
  { name: "trade_blueprint With Symbol", input: JSON.stringify({ service: "trade_blueprint", symbol: "BTC" }), expectValid: true },

  // Valid requests
  { name: "Valid instant_verdict", input: JSON.stringify({ service: "instant_verdict", tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b" }), expectValid: true },
  { name: "Valid full_analysis (default)", input: JSON.stringify({ tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", symbol: "VIRTUAL" }), expectValid: true },
  { name: "Valid With Chain", input: JSON.stringify({ service: "contract_audit", tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", chain: "base" }), expectValid: true },
  { name: "Valid With tokenName", input: JSON.stringify({ service: "whale_radar", tokenName: "bitcoin" }), expectValid: true },
];

console.log("🧪 CryptoCheckmate v3.1 Request Validation Test\n");
console.log("=".repeat(60));

let passed = 0;
let failed = 0;

for (const tc of testCases) {
  const result = validateRequest(tc.input);
  const matchesExpectation = result.valid === tc.expectValid;

  if (matchesExpectation) {
    passed++;
    const status = result.valid ? "✅ PASS (accepted)" : "✅ PASS (rejected)";
    console.log(`\n${status} | ${tc.name}`);
  } else {
    failed++;
    console.log(`\n❌ FAIL | ${tc.name}`);
    console.log(`   Expected: ${tc.expectValid ? "valid" : "invalid"}, Got: ${result.valid ? "valid" : "invalid"}`);
  }

  console.log(`   Input: ${tc.input.substring(0, 70)}${tc.input.length > 70 ? "..." : ""}`);
  if (!result.valid && result.error) {
    console.log(`   Reason: ${result.error}`);
  }
}

console.log("\n" + "=".repeat(60));
console.log(`\n📊 Results: ${passed} passed, ${failed} failed, ${testCases.length} total`);

if (failed > 0) {
  console.log("❌ Some tests failed!");
  process.exit(1);
} else {
  console.log("✅ All validation tests passed!");
}
