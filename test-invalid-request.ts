// test-invalid-request.ts - Invalid Request Validation Test (Local)
import dotenv from "dotenv";
dotenv.config();

// Validation function (same as seller.ts)
interface ValidationResult {
  valid: boolean;
  error?: string;
}

function validateRequest(requirement: string | undefined): ValidationResult {
  if (!requirement || requirement.trim() === "") {
    return { valid: false, error: "Empty request. Please provide service and tokenAddress." };
  }

  let req: any;
  try {
    req = JSON.parse(requirement);
  } catch (e) {
    return { valid: false, error: "Invalid JSON format." };
  }

  const tokenAddress = req.tokenAddress || req.token;
  if (!tokenAddress) {
    return { valid: false, error: "Missing tokenAddress." };
  }

  const addressRegex = /^0x[a-fA-F0-9]{40}$/;
  if (!addressRegex.test(tokenAddress)) {
    return { valid: false, error: `Invalid tokenAddress format: ${tokenAddress}` };
  }

  const validServices = ["quick_scan", "deep_dive", "binance_intel", "whale_watch", "trend_analysis", "onchain_data", "safety_check", "full_analysis"];
  const service = req.service || "full_analysis";
  if (!validServices.includes(service)) {
    return { valid: false, error: `Invalid service: ${service}` };
  }

  const suspiciousPatterns = [/script/i, /eval/i, /exec/i];
  const reqString = JSON.stringify(req);
  for (const pattern of suspiciousPatterns) {
    if (pattern.test(reqString)) {
      return { valid: false, error: "Suspicious content rejected." };
    }
  }

  return { valid: true };
}

// Test Cases
const testCases = [
  { name: "Empty Request", input: "" },
  { name: "Invalid JSON", input: "not a json" },
  { name: "Missing tokenAddress", input: JSON.stringify({ service: "quick_scan" }) },
  { name: "Invalid tokenAddress Format", input: JSON.stringify({ tokenAddress: "invalid_address" }) },
  { name: "Short tokenAddress", input: JSON.stringify({ tokenAddress: "0x1234" }) },
  { name: "Invalid Service Type", input: JSON.stringify({ tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", service: "invalid_service" }) },
  { name: "Malicious Script Injection", input: JSON.stringify({ tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", symbol: "<script>alert(1)</script>" }) },
  { name: "Valid Request", input: JSON.stringify({ tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", service: "full_analysis", symbol: "VIRTUAL" }) },
];

console.log("🧪 CryptoCheckmate Request Validation Test\n");
console.log("=".repeat(60));

for (const tc of testCases) {
  const result = validateRequest(tc.input);
  const status = result.valid ? "✅ PASS" : "❌ REJECT";
  console.log(`\n${status} | ${tc.name}`);
  console.log(`   Input: ${tc.input.substring(0, 60)}${tc.input.length > 60 ? "..." : ""}`);
  if (!result.valid) {
    console.log(`   Reason: ${result.error}`);
  }
}

console.log("\n" + "=".repeat(60));
console.log("✅ Validation Test Complete");
