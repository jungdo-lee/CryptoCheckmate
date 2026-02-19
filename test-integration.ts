// test-integration.ts - Tests refactored service modules with real API calls
import dotenv from "dotenv";
dotenv.config();

import { instantVerdict } from "./services/instant-verdict.js";
import { honeypotShield } from "./services/honeypot-shield.js";
import { marketMomentum } from "./services/market-momentum.js";
import { whaleRadar } from "./services/whale-radar.js";
import { contractAudit } from "./services/contract-audit.js";
import { fullAnalysis } from "./services/full-analysis.js";
import { portfolioPulse } from "./services/portfolio-pulse.js";
import { narrativeScanner } from "./services/narrative-scanner.js";
import { tradeBlueprint } from "./services/trade-blueprint.js";
import { validateRequest } from "./lib/validation.js";
import { resolveToken } from "./lib/token-resolver.js";

const TOKEN = "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b"; // VIRTUAL on Base

async function test(name: string, fn: () => Promise<object>): Promise<boolean> {
  const start = Date.now();
  try {
    const result = await fn() as any;
    const ms = Date.now() - start;
    const hasService = !!result.service;
    const isError = result.status === "ERROR";
    const rawVerdict = result.verdict || result.signal || result.audit_grade || result.portfolio_health || result.strategy || "N/A";
    const verdict = typeof rawVerdict === "object" ? `${rawVerdict.narrative}/${rawVerdict.sentiment}` : rawVerdict;
    const icon = hasService && !isError ? "✅" : "❌";
    console.log(`${icon} ${name} (${ms}ms) → service=${result.service}, verdict=${verdict}`);
    if (isError) console.log(`   ERROR: ${result.error_code} - ${result.message}`);
    return hasService && !isError;
  } catch (err: any) {
    console.log(`❌ ${name} (${Date.now() - start}ms) → EXCEPTION: ${err.message}`);
    return false;
  }
}

async function main() {
  console.log("🧪 Integration Test: Refactored Service Modules\n");

  // Test lib modules
  console.log("--- lib/ modules ---");

  const valResult = validateRequest(JSON.stringify({ service: "instant_verdict", tokenAddress: TOKEN }));
  console.log(`${valResult.valid ? "✅" : "❌"} validation.ts → valid=${valResult.valid}`);

  const resolved = await resolveToken("virtual");
  console.log(`${resolved ? "✅" : "❌"} token-resolver.ts → resolved=${resolved?.symbol || "FAILED"}`);

  // Test service modules
  console.log("\n--- services/ modules ---");
  const results: boolean[] = [];

  results.push(await test("instant_verdict", () => instantVerdict(TOKEN)));
  results.push(await test("honeypot_shield", () => honeypotShield(TOKEN)));
  results.push(await test("market_momentum", () => marketMomentum("BTC")));
  results.push(await test("whale_radar", () => whaleRadar(TOKEN)));
  results.push(await test("contract_audit", () => contractAudit(TOKEN)));
  results.push(await test("portfolio_pulse", () => portfolioPulse([TOKEN])));
  results.push(await test("full_analysis", () => fullAnalysis(TOKEN, "VIRTUAL")));
  results.push(await test("narrative_scanner", () => narrativeScanner(TOKEN, "VIRTUAL")));
  results.push(await test("trade_blueprint", () => tradeBlueprint("BTC")));

  const passed = results.filter(r => r).length;
  console.log(`\n📊 Results: ${passed}/${results.length} services passed`);

  if (passed < results.length) {
    console.log("⚠️  Some services failed (may be due to external API issues)");
    process.exit(1);
  } else {
    console.log("✅ All services working correctly!");
  }
}

main().catch(console.error);
