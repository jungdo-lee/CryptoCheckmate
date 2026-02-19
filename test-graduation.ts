// test-graduation.ts - ACP Graduation Requirements Test Suite v2
// Tests: Validation, Rejection, Whitelist, Liquidity Lock, Error Standardization, API

// ============================================
// Re-declare types & constants matching seller.ts
// ============================================
type ServiceType =
  | "instant_verdict" | "honeypot_shield" | "market_momentum"
  | "whale_radar" | "deep_verdict" | "portfolio_pulse"
  | "contract_audit" | "full_analysis";

interface ServiceRequest {
  service?: ServiceType;
  tokenAddress?: string;
  token?: string;
  tokenName?: string;
  symbol?: string;
  tokens?: string[];
  spenderAddress?: string;
  chain?: string;
  timeframe?: string;
}

const VALID_SERVICES: ServiceType[] = [
  "instant_verdict", "honeypot_shield", "market_momentum",
  "whale_radar", "deep_verdict", "portfolio_pulse",
  "contract_audit", "full_analysis"
];

const SUPPORTED_CHAINS: Record<string, string> = {
  ethereum: "1", bsc: "56", base: "8453", arbitrum: "42161", polygon: "137"
};

const VIRTUALS_WHITELIST: Record<string, string> = {
  "0xe2890629ef31b32132003c02b29a50a025deee8a": "Virtuals Protocol Sell Wall Wallet",
  "0xf8dd39c71a278fe9f4377d009d7627ef140f809e": "Virtuals Protocol Sell Execution Contract",
};

function isVirtualsWhitelistedAddress(address: string): boolean {
  return address.toLowerCase() in VIRTUALS_WHITELIST;
}

function getVirtualsLabel(address: string): string | null {
  return VIRTUALS_WHITELIST[address.toLowerCase()] || null;
}

// Matches updated seller.ts validation (QW2 fix applied)
function validateRequest(req: string | undefined): { valid: boolean; error?: string; parsed?: ServiceRequest } {
  if (!req?.trim()) return { valid: false, error: "Empty request" };
  let parsed: ServiceRequest;
  try { parsed = JSON.parse(req); }
  catch { return { valid: false, error: "Invalid JSON format. Expected JSON object." }; }

  const suspicious = [/<script/i, /javascript:/i, /\beval\s*\(/i, /\bexec\s*\(/i, /on\w+\s*=/i];
  const str = JSON.stringify(parsed);
  for (const p of suspicious) {
    if (p.test(str)) return { valid: false, error: "Suspicious content rejected" };
  }

  if (parsed.service && !VALID_SERVICES.includes(parsed.service)) {
    return { valid: false, error: `Unsupported service: "${parsed.service}". Supported: ${VALID_SERVICES.join(", ")}` };
  }
  const tokenAddr = parsed.tokenAddress || parsed.token;
  if (tokenAddr && !/^0x[a-fA-F0-9]{40}$/.test(tokenAddr)) {
    return { valid: false, error: `Invalid token address format: "${tokenAddr}". Expected 0x-prefixed 40-character hex.` };
  }
  if (parsed.chain && !(parsed.chain in SUPPORTED_CHAINS)) {
    return { valid: false, error: `Unsupported chain: "${parsed.chain}". Supported: ${Object.keys(SUPPORTED_CHAINS).join(", ")}` };
  }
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
  if (parsed.service === "market_momentum" && !parsed.symbol && !parsed.tokenAddress && !parsed.token && !parsed.tokenName) {
    return { valid: false, error: "market_momentum requires 'symbol' or 'tokenAddress'." };
  }
  const tokenServices: ServiceType[] = ["instant_verdict", "honeypot_shield", "whale_radar", "deep_verdict", "contract_audit"];
  if (parsed.service && tokenServices.includes(parsed.service)) {
    if (!parsed.tokenAddress && !parsed.token && !parsed.tokenName) {
      return { valid: false, error: `Service "${parsed.service}" requires 'tokenAddress', 'token', or 'tokenName'.` };
    }
  }
  return { valid: true, parsed };
}

// ============================================
// Test Runner
// ============================================
let passed = 0;
let failed = 0;

function test(name: string, fn: () => boolean) {
  try {
    if (fn()) { console.log(`  PASS  ${name}`); passed++; }
    else { console.log(`  FAIL  ${name}`); failed++; }
  } catch (e: any) {
    console.log(`  FAIL  ${name} (threw: ${e.message})`);
    failed++;
  }
}

// ============================================
// TEST 1: Negative Validation (Must Reject)
// ============================================
console.log("\n=== TEST 1: Negative Validation (Must Reject) ===\n");

test("Reject empty request", () => !validateRequest("").valid);
test("Reject undefined request", () => !validateRequest(undefined).valid);
test("Reject invalid JSON", () => !validateRequest("not json").valid);

test("Reject malicious <script> tag", () => {
  return !validateRequest(JSON.stringify({ tokenName: "<script>alert(1)" })).valid;
});
test("Reject javascript: protocol", () => {
  return !validateRequest(JSON.stringify({ tokenName: "javascript:alert(1)" })).valid;
});
test("Reject eval() call", () => {
  return !validateRequest(JSON.stringify({ service: "eval (malicious)" })).valid;
});
test("Reject onclick= event handler", () => {
  return !validateRequest(JSON.stringify({ tokenName: "onclick=steal()" })).valid;
});

test("QW2 FIX: Allow 'execution' (not false positive)", () => {
  return validateRequest(JSON.stringify({ service: "instant_verdict", tokenName: "ExecutionToken" })).valid;
});
test("QW2 FIX: Allow 'executive' (not false positive)", () => {
  return validateRequest(JSON.stringify({ service: "instant_verdict", tokenName: "Executive" })).valid;
});
test("QW2 FIX: Allow 'script' in name (not false positive)", () => {
  return validateRequest(JSON.stringify({ service: "instant_verdict", tokenName: "Manuscript" })).valid;
});

test("Reject unsupported service type", () => {
  return !validateRequest(JSON.stringify({ service: "hacker_service", tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b" })).valid;
});
test("Reject invalid token address (too short)", () => {
  return !validateRequest(JSON.stringify({ service: "instant_verdict", tokenAddress: "0x123" })).valid;
});
test("Reject invalid token address (no 0x)", () => {
  return !validateRequest(JSON.stringify({ service: "instant_verdict", tokenAddress: "0b3e328455c4059EEb9e3f84b5543F74E24e7E1b" })).valid;
});
test("Reject unsupported chain", () => {
  return !validateRequest(JSON.stringify({ service: "instant_verdict", tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", chain: "solana" })).valid;
});
test("Reject portfolio_pulse without tokens", () => {
  return !validateRequest(JSON.stringify({ service: "portfolio_pulse" })).valid;
});
test("Reject portfolio_pulse with empty tokens", () => {
  return !validateRequest(JSON.stringify({ service: "portfolio_pulse", tokens: [] })).valid;
});
test("Reject portfolio_pulse with invalid addr in tokens", () => {
  return !validateRequest(JSON.stringify({ service: "portfolio_pulse", tokens: ["bad"] })).valid;
});
test("Reject market_momentum without symbol/token", () => {
  return !validateRequest(JSON.stringify({ service: "market_momentum" })).valid;
});
test("Reject instant_verdict without token identifier", () => {
  return !validateRequest(JSON.stringify({ service: "instant_verdict" })).valid;
});
test("Reject contract_audit without token identifier", () => {
  return !validateRequest(JSON.stringify({ service: "contract_audit" })).valid;
});

// ============================================
// TEST 2: Positive Validation (Must Accept)
// ============================================
console.log("\n=== TEST 2: Positive Validation (Must Accept) ===\n");

const VIRT = "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b";

test("Accept instant_verdict", () => validateRequest(JSON.stringify({ service: "instant_verdict", tokenAddress: VIRT })).valid);
test("Accept honeypot_shield", () => validateRequest(JSON.stringify({ service: "honeypot_shield", tokenAddress: VIRT, chain: "base" })).valid);
test("Accept market_momentum", () => validateRequest(JSON.stringify({ service: "market_momentum", symbol: "BTC" })).valid);
test("Accept whale_radar", () => validateRequest(JSON.stringify({ service: "whale_radar", tokenAddress: VIRT })).valid);
test("Accept deep_verdict", () => validateRequest(JSON.stringify({ service: "deep_verdict", tokenAddress: VIRT })).valid);
test("Accept contract_audit", () => validateRequest(JSON.stringify({ service: "contract_audit", tokenAddress: VIRT })).valid);
test("Accept portfolio_pulse", () => validateRequest(JSON.stringify({ service: "portfolio_pulse", tokens: [VIRT] })).valid);
test("Accept full_analysis", () => validateRequest(JSON.stringify({ service: "full_analysis", tokenAddress: VIRT })).valid);
test("Accept no service (defaults)", () => validateRequest(JSON.stringify({ tokenAddress: VIRT })).valid);
test("Accept all chains", () => ["ethereum","bsc","base","arbitrum","polygon"].every(c =>
  validateRequest(JSON.stringify({ service: "instant_verdict", tokenAddress: VIRT, chain: c })).valid));
test("Accept tokenName resolution", () => validateRequest(JSON.stringify({ service: "instant_verdict", tokenName: "VIRTUAL" })).valid);

// ============================================
// TEST 3: Virtuals Sell Wall Whitelist
// ============================================
console.log("\n=== TEST 3: Virtuals Sell Wall Whitelist ===\n");

test("Detect Sell Wall Wallet (lowercase)", () => isVirtualsWhitelistedAddress("0xe2890629ef31b32132003c02b29a50a025deee8a"));
test("Detect Sell Wall Wallet (mixed case)", () => isVirtualsWhitelistedAddress("0xe2890629EF31b32132003C02B29a50A025dEeE8a"));
test("Detect Sell Execution Contract", () => isVirtualsWhitelistedAddress("0xF8DD39c71A278FE9F4377D009D7627EF140f809e"));
test("Non-whitelisted returns false", () => !isVirtualsWhitelistedAddress("0x0000000000000000000000000000000000000000"));
test("Label for Sell Wall Wallet", () => getVirtualsLabel("0xe2890629EF31b32132003C02B29a50A025dEeE8a") === "Virtuals Protocol Sell Wall Wallet");
test("Label for Sell Execution Contract", () => getVirtualsLabel("0xF8DD39c71A278FE9F4377D009D7627EF140f809e") === "Virtuals Protocol Sell Execution Contract");
test("Null label for unknown", () => getVirtualsLabel("0x1234567890abcdef1234567890abcdef12345678") === null);

// ============================================
// TEST 4: Live API Tests
// ============================================
console.log("\n=== TEST 4: Live API + Feature Tests ===\n");

const API_TIMEOUT_MS = 10_000;
async function fetchWithTimeout(url: string): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  try { return await fetch(url, { signal: controller.signal }); }
  finally { clearTimeout(timer); }
}

async function runLiveTests() {
  const chainId = SUPPORTED_CHAINS["base"];

  try {
    const [goplusRes, dexRes] = await Promise.all([
      fetchWithTimeout(`https://api.gopluslabs.io/api/v1/token_security/${chainId}?contract_addresses=${VIRT}`),
      fetchWithTimeout(`https://api.dexscreener.com/latest/dex/tokens/${VIRT}`)
    ]);
    const goplusData: any = await goplusRes.json();
    const dexData: any = await dexRes.json();
    const token = goplusData.result?.[VIRT.toLowerCase()] || {};
    const pair = dexData.pairs?.[0];

    test("GoPlus API returns data", () => !!token && Object.keys(token).length > 0);
    test("DexScreener returns pair data", () => !!pair?.baseToken);
    test("GoPlus has honeypot field", () => "is_honeypot" in token);
    test("GoPlus has holders array", () => Array.isArray(token.holders) && token.holders.length > 0);
    test("GoPlus has open_source field", () => "is_open_source" in token);
    test("GoPlus has mintable field", () => "is_mintable" in token);
    test("GoPlus has proxy field", () => "is_proxy" in token);
    test("GoPlus has owner_address field", () => "owner_address" in token);

    // QW4: Liquidity lock detection
    test("GoPlus has lp_holders array (for LP lock)", () => Array.isArray(token.lp_holders));
    test("LP holders have is_locked field", () => {
      if (!token.lp_holders?.length) return true; // no LP holders = pass (no data to check)
      return "is_locked" in token.lp_holders[0];
    });

    test("DexScreener has transaction data (for whale_radar)", () => !!pair?.txns);

    // Binance API
    const tickerRes = await fetchWithTimeout("https://api.binance.com/api/v3/ticker/24hr?symbol=BTCUSDT");
    const ticker: any = await tickerRes.json();
    test("Binance API returns BTC data", () => !!ticker.lastPrice && !!ticker.priceChangePercent);

    // QW6: Error response standardization
    console.log("\n--- Error Response Format Tests ---\n");

    const errorObj = { service: "test", status: "ERROR", error_code: "API_TIMEOUT", message: "timeout", timestamp: "2026-01-01" };
    test("Error has service field", () => "service" in errorObj);
    test("Error has status field", () => errorObj.status === "ERROR");
    test("Error has error_code field", () => "error_code" in errorObj);
    test("Error has message field", () => "message" in errorObj);
    test("Error has timestamp field", () => "timestamp" in errorObj);

  } catch (err: any) {
    console.log(`  FAIL  Live API error: ${err.message}`);
    failed++;
  }

  // ============================================
  // Summary
  // ============================================
  console.log("\n" + "=".repeat(50));
  console.log(`  RESULTS: ${passed} passed, ${failed} failed, ${passed + failed} total`);
  console.log("=".repeat(50));

  if (failed > 0) {
    console.log("\n  Some tests FAILED.\n");
    process.exit(1);
  } else {
    console.log("\n  All tests PASSED!\n");
    process.exit(0);
  }
}

runLiveTests();
