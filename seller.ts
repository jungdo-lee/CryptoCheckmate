// seller.ts - CryptoCheckmate Verdict Engine
// Version 3.0 - AI Verdict Engine: "Don't just scan — decide."
import dotenv from "dotenv";
dotenv.config();

import { createRequire } from "module";
const require = createRequire(import.meta.url);
const AcpModule = require("@virtuals-protocol/acp-node");
const AcpClient = AcpModule.default;
const { AcpContractClientV2, AcpJobPhases } = AcpModule;
type AcpJob = typeof AcpModule.AcpJob;

import { ServiceRequest } from "./lib/types.js";
import { makeError } from "./lib/api-client.js";
import { resolveToken } from "./lib/token-resolver.js";
import { validateRequest } from "./lib/validation.js";
import { JobQueue } from "./lib/queue.js";
import { instantVerdict } from "./services/instant-verdict.js";
import { honeypotShield } from "./services/honeypot-shield.js";
import { marketMomentum } from "./services/market-momentum.js";
import { whaleRadar } from "./services/whale-radar.js";
import { deepVerdict } from "./services/deep-verdict.js";
import { portfolioPulse } from "./services/portfolio-pulse.js";
import { contractAudit } from "./services/contract-audit.js";
import { fullAnalysis } from "./services/full-analysis.js";
import { narrativeScanner } from "./services/narrative-scanner.js";
import { tradeBlueprint } from "./services/trade-blueprint.js";

const jobQueue = new JobQueue();

// ============================================
// Service Router
// ============================================
async function executeService(request: ServiceRequest, job?: any): Promise<string> {
  const notify = async (msg: string) => {
    console.log(`   📢 ${msg}`);
    if (job?.createNotification) {
      try { await job.createNotification(msg); } catch { /* non-critical */ }
    }
  };
  const service = request.service || "full_analysis";
  let tokenAddress = request.tokenAddress || request.token;
  const symbol = request.symbol || "";

  // Resolve token name if needed
  if (!tokenAddress && request.tokenName) {
    const resolved = await resolveToken(request.tokenName);
    if (!resolved) {
      return JSON.stringify(makeError(service, "TOKEN_NOT_FOUND", `Token "${request.tokenName}" not found`));
    }
    tokenAddress = resolved.address;
  }

  tokenAddress = tokenAddress || "";

  let result: object;

  switch (service) {
    case "instant_verdict":
      await notify("Running instant safety verdict...");
      result = await instantVerdict(tokenAddress, request.chain);
      break;
    case "honeypot_shield":
      await notify("Scanning for honeypot and approval risks...");
      result = await honeypotShield(tokenAddress, request.chain, request.spenderAddress);
      break;
    case "market_momentum":
      await notify("Analyzing CEX market momentum...");
      result = await marketMomentum(symbol, request.timeframe);
      break;
    case "whale_radar":
      await notify("Tracking whale activity patterns...");
      result = await whaleRadar(tokenAddress);
      break;
    case "deep_verdict":
      await notify("Starting deep analysis (1/3): Security scan...");
      result = await deepVerdict(tokenAddress, symbol);
      break;
    case "portfolio_pulse": {
      const count = (request.tokens || [tokenAddress]).length;
      await notify(`Scanning ${count} token(s) in portfolio...`);
      result = await portfolioPulse(request.tokens || [tokenAddress]);
      break;
    }
    case "contract_audit":
      await notify("Running smart contract security audit...");
      result = await contractAudit(tokenAddress, request.chain);
      break;
    case "narrative_scanner":
      await notify("Scanning social narratives and sentiment...");
      result = await narrativeScanner(tokenAddress, symbol);
      break;
    case "trade_blueprint":
      await notify("Generating technical trade blueprint...");
      result = await tradeBlueprint(symbol, tokenAddress || undefined, request.interval, request.portfolioRiskPct);
      break;
    case "full_analysis":
    default:
      await notify("Starting comprehensive analysis (1/3): Security...");
      result = await fullAnalysis(tokenAddress, symbol);
  }

  return JSON.stringify(result, null, 2);
}

// ============================================
// ACP Seller Agent
// ============================================
async function main() {
  console.log("🚀 CryptoCheckmate Verdict Engine v3.1");
  console.log("   \"Don't just scan — decide.\"\n");
  console.log("📦 Services:");
  console.log("   $0.01 instant_verdict    - Quick AI verdict + action");
  console.log("   $0.01 honeypot_shield    - Honeypot + approval check");
  console.log("   $0.05 market_momentum    - CEX signals + levels");
  console.log("   $0.05 whale_radar        - Whale activity tracker");
  console.log("   $0.30 deep_verdict       - Full investment thesis");
  console.log("   $0.10 portfolio_pulse    - Batch analysis (10 tokens)");
  console.log("   $0.08 contract_audit     - Smart contract audit");
  console.log("   $0.03 full_analysis      - Legacy bundle");
  console.log("   $0.08 narrative_scanner  - Social narrative + sentiment");
  console.log("   $0.15 trade_blueprint    - Technical trade plan\n");

  const privateKey = process.env.WHITELISTED_WALLET_PRIVATE_KEY!.startsWith("0x")
    ? process.env.WHITELISTED_WALLET_PRIVATE_KEY!
    : `0x${process.env.WHITELISTED_WALLET_PRIVATE_KEY!}`;
  const walletAddress = process.env.SELLER_AGENT_WALLET_ADDRESS!.startsWith("0x")
    ? process.env.SELLER_AGENT_WALLET_ADDRESS!
    : `0x${process.env.SELLER_AGENT_WALLET_ADDRESS!}`;

  const acpClient = new AcpClient({
    acpContractClient: await AcpContractClientV2.build(
      privateKey as `0x${string}`,
      Number(process.env.SELLER_ENTITY_ID!),
      walletAddress as `0x${string}`
    ),
    onNewTask: async (job: AcpJob) => {
      const ts = new Date().toISOString();
      console.log(`\n[${ts}] 📥 Job ${job.id} | Phase: ${job.phase}`);

      if (job.phase === AcpJobPhases.REQUEST || job.phase === AcpJobPhases.NEGOTIATION) {
        // Validate request BEFORE accepting
        let rawReq = job.requirement || (job as any).serviceRequirement || "{}";
        if (typeof rawReq === "object") rawReq = JSON.stringify(rawReq);

        const validation = validateRequest(rawReq as string);

        if (!validation.valid) {
          try {
            await job.reject(`Request rejected: ${validation.error}`);
            console.log(`   ❌ Rejected: ${validation.error}`);
          } catch (err) {
            console.error(`   ❌ Reject failed:`, err);
          }
          return;
        }

        try {
          await job.respond(true, "CryptoCheckmate ready. Request validated.");
          console.log(`   ✅ Accepted (validated)`);
        } catch (err) {
          console.error(`   ❌ Accept failed:`, err);
        }
      }

      if (job.phase === AcpJobPhases.TRANSACTION) {
        await jobQueue.add(job, async (queuedJob) => {
          const start = Date.now();
          console.log(`[${new Date().toISOString()}] 💰 Processing Job ${queuedJob.id}`);

          let rawReq = queuedJob.requirement || (queuedJob as any).serviceRequirement || "{}";
          if (typeof rawReq === "object") rawReq = JSON.stringify(rawReq);

          const validation = validateRequest(rawReq as string);

          if (!validation.valid || !validation.parsed) {
            try {
              await queuedJob.reject(`Transaction rejected: ${validation.error || "Invalid request"}`);
              console.log(`   ❌ Rejected at TRANSACTION: ${validation.error}`);
            } catch (err) {
              console.error(`   ❌ Reject failed:`, err);
            }
            return;
          }

          try {
            const result = await executeService(validation.parsed, queuedJob);
            const elapsed = ((Date.now() - start) / 1000).toFixed(2);

            // Check if service returned an error — reject instead of deliver
            const parsed = JSON.parse(result);
            if (parsed.status === "ERROR") {
              console.log(`   ⚠️ Service error in ${elapsed}s: ${parsed.error_code} - ${parsed.message}`);
              await queuedJob.reject(`Service failed: ${parsed.error_code} - ${parsed.message}`);
              console.log(`   ↩️ Rejected (buyer refunded)`);
              return;
            }

            console.log(`   📊 Done in ${elapsed}s`);
            await queuedJob.deliver(result);
            console.log(`   📤 Delivered`);
          } catch (err: any) {
            console.error(`   ❌ Error:`, err);
            try {
              await queuedJob.reject(`Execution failed: ${err.message || "Unknown error"}`);
              console.log(`   ↩️ Rejected (buyer refunded)`);
            } catch {
              console.error(`   ❌ Reject also failed — delivering error as fallback`);
              await queuedJob.deliver(JSON.stringify(makeError("unknown", "EXECUTION_ERROR", "Service execution failed")));
            }
          }
        });
      }
    },
    onEvaluate: async (job: AcpJob) => {
      try {
        const deliverable = job.deliverable;
        let isValid = false;
        let reason = "No deliverable found";

        if (deliverable) {
          try {
            const parsed = typeof deliverable === "string" ? JSON.parse(deliverable) : deliverable;
            if (parsed.service && parsed.status !== "ERROR") {
              isValid = true;
              reason = `Verified: ${parsed.service} delivered successfully`;
            } else if (parsed.status === "ERROR") {
              reason = `Deliverable is an error response: ${parsed.message || parsed.error_code}`;
            } else {
              reason = "Deliverable missing expected 'service' field";
            }
          } catch {
            reason = "Deliverable is not valid JSON";
          }
        }

        await job.evaluate(isValid, reason);
        console.log(`📋 Job ${job.id} evaluated: ${isValid ? "APPROVED" : "REJECTED"} — ${reason}`);
      } catch (err) {
        console.error(`❌ Eval failed:`, err);
      }
    },
  });

  console.log("⏳ Listening for jobs... (Ctrl+C to exit)\n");
  process.stdin.resume();
}

main().catch(console.error);
