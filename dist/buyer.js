// buyer.ts - CryptoCheckmate Test Buyer
// 가격: 0.03 USDC per full_analysis (ACP 수수료 20% → Seller 수령 0.024 USDC)
import dotenv from "dotenv";
dotenv.config();
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const AcpModule = require("@virtuals-protocol/acp-node");
const AcpClient = AcpModule.default;
const { AcpContractClientV2, AcpJobPhases, Fare, FareAmount } = AcpModule;
// Base USDC 주소
const BASE_USDC_ADDRESS = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913";
async function main() {
    console.log("🛒 CryptoCheckmate Test Buyer 시작...");
    // USDC Fare 생성
    const usdcFare = await Fare.fromContractAddress(BASE_USDC_ADDRESS);
    console.log("💵 USDC Fare 생성 완료");
    // 0x 접두사 자동 추가
    const privateKey = process.env.WHITELISTED_WALLET_PRIVATE_KEY.startsWith("0x")
        ? process.env.WHITELISTED_WALLET_PRIVATE_KEY
        : `0x${process.env.WHITELISTED_WALLET_PRIVATE_KEY}`;
    const buyerWalletAddress = process.env.BUYER_AGENT_WALLET_ADDRESS.startsWith("0x")
        ? process.env.BUYER_AGENT_WALLET_ADDRESS
        : `0x${process.env.BUYER_AGENT_WALLET_ADDRESS}`;
    const sellerWalletAddress = process.env.SELLER_AGENT_WALLET_ADDRESS.startsWith("0x")
        ? process.env.SELLER_AGENT_WALLET_ADDRESS
        : `0x${process.env.SELLER_AGENT_WALLET_ADDRESS}`;
    const acpClient = new AcpClient({
        acpContractClient: await AcpContractClientV2.build(privateKey, Number(process.env.BUYER_ENTITY_ID), buyerWalletAddress),
        // Seller가 수락하면 결제 진행
        onNewTask: async (job) => {
            console.log(`📥 작업 상태 업데이트: Job ID ${job.id}, Phase: ${job.phase}`);
            // NEGOTIATION 단계 (Seller가 수락함) → 결제 진행
            if (job.phase === AcpJobPhases.NEGOTIATION) {
                console.log(`💳 Seller가 수락함 — 결제 진행 중...`);
                try {
                    await job.payAndAcceptRequirement("결제 승인");
                    console.log(`✅ 결제 완료! Job ${job.id}`);
                }
                catch (err) {
                    console.error(`❌ 결제 실패:`, err);
                }
            }
        },
        onEvaluate: async (job) => {
            console.log(`📋 결과물 수신 — 평가 중: Job ${job.id}`);
            console.log(`📊 Deliverable:`, job.deliverable);
            // 자동 승인 (테스트)
            try {
                await job.evaluate(true, "Good result. Approved.");
                console.log(`✅ 작업 완료 & 결제 릴리스: Job ${job.id}`);
            }
            catch (err) {
                console.error(`❌ 평가 실패:`, err);
            }
        },
    });
    // === CryptoCheckmate 에이전트에게 작업 요청 ===
    // 가격: 0.03 USDC (ACP 수수료 20% 포함 → Seller 수령: 0.024 USDC)
    console.log("\n📤 CryptoCheckmate에게 토큰 분석 요청 생성 중...");
    console.log("   서비스: full_analysis (7개 서비스 통합)");
    console.log("   가격: 0.03 USDC\n");
    // 만료 시간: 지금부터 1시간 후
    const expiredAt = new Date(Date.now() + 60 * 60 * 1000);
    try {
        const jobId = await acpClient.initiateJob(sellerWalletAddress, // CryptoCheckmate Seller 주소
        JSON.stringify({
            service: "full_analysis",
            tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", // VIRTUAL 토큰
            symbol: "VIRTUAL",
        }), new FareAmount(0.03, usdcFare), // 가격: 0.03 USDC
        undefined, // evaluator address (optional)
        expiredAt);
        console.log(`✅ 작업 생성 완료! Job ID: ${jobId}`);
        console.log(`\n⏳ 결과물 대기 중... (이벤트 리스닝)`);
    }
    catch (err) {
        console.error("❌ 작업 생성 실패:", err);
    }
    // 프로세스 유지
    process.stdin.resume();
}
main().catch(console.error);
