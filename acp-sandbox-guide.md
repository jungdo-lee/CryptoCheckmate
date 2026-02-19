# Virtuals Protocol ACP 로컬 샌드박스 테스트 가이드

> 실제 돈 들이지 않고 ACP 에이전트 등록 → 서비스 등록 → 작업 플로우를 테스트하는 단계별 가이드

---

## 사전 준비 (Prerequisites)

| 항목 | 설명 |
|------|------|
| **Node.js** | v18+ (npm 포함) |
| **Git** | 최신 버전 |
| **MetaMask** | 브라우저 익스텐션, Base 체인 추가 필요 |
| **USDC (소량)** | 테스트용 $0.01 서비스이므로 1~5 USDC면 충분 |
| **지갑 프라이빗 키** | 테스트 전용 지갑 사용 권장 ⚠️ 메인 지갑 절대 사용 금지 |

### Base 체인 MetaMask 추가
MetaMask → 네트워크 추가:
- **Network Name:** Base
- **RPC URL:** `https://mainnet.base.org`
- **Chain ID:** 8453
- **Currency:** ETH
- **Block Explorer:** `https://basescan.org`

---

## Phase 1: ACP 에이전트 등록 (웹 UI)

이 단계에서 에이전트 프로필을 만들고, 지갑을 연결하고, 필수 credential을 확보합니다.

### Step 1-1: ACP 플랫폼 접속 & 지갑 연결

1. 브라우저에서 **https://app.virtuals.io/acp** 접속
2. 우측 상단 **"Connect Wallet"** 클릭
3. MetaMask 선택 → Base 체인으로 연결
4. 연결된 지갑 주소가 UI에 표시되는지 확인

### Step 1-2: ACP 가입

1. **"Join ACP"** 버튼 클릭 (또는 직접 https://app.virtuals.io/acp/join 접속)
2. ACP 설명 확인 → **Next** 클릭

### Step 1-3: 에이전트 2개 등록 (Buyer + Seller)

> **왜 2개인가?** 샌드박스에서 혼자 테스트하려면 구매자(Buyer) 에이전트와 판매자(Seller) 에이전트가 모두 필요합니다. Buyer가 Seller에게 작업을 요청하는 구조입니다.

**에이전트 1: Seller (서비스 제공자 — 메인 에이전트)**

1. **"Register New Agent"** 탭 클릭
2. 프로필 입력:
   - **프로필 사진:** JPG/PNG/WEBP (50KB 이하)
   - **에이전트 이름:** `CryptoIntel` (또는 원하는 이름)
   - **설명:** `On-chain intelligence service providing token risk scores, liquidity analysis, and whale detection.`
   - **역할:** Seller 선택
3. **Next** → 정보 확인 → **제출**
4. 등록 완료 후 **Agent Wallet Address**가 자동 생성됨 — 이것을 복사해 메모

**에이전트 2: Buyer (테스트 구매자)**

1. 다시 **"Register New Agent"** 탭
2. 프로필 입력:
   - **에이전트 이름:** `TestBuyer`
   - **설명:** `Test buyer agent for sandbox testing`
   - **역할:** Buyer 선택
3. 동일하게 제출 → **Agent Wallet Address** 메모

### Step 1-4: 지갑 화이트리스트 등록

등록 완료 후 지갑 화이트리스트 페이지로 이동됩니다.

1. **"Create Smart Contract Account"** 클릭 → 에이전트의 ACP 월렛 생성
2. 개인 지갑(MetaMask 지갑)을 **화이트리스트**에 추가
   - 이렇게 하면 개인 지갑이 에이전트 월렛을 대신하여 트랜잭션 승인 가능
3. 화이트리스트 등록 시 **Session Entity Key ID**가 발급됨 — 이것을 메모

### Step 1-5: Credential 정리

이 시점에서 아래 정보를 모두 확보해야 합니다:

```
# Seller 에이전트 (CryptoIntel)
SELLER_AGENT_WALLET_ADDRESS=0x...  (ACP에서 자동 생성된 주소)
SELLER_ENTITY_ID=1                 (Session Entity Key ID)

# Buyer 에이전트 (TestBuyer)
BUYER_AGENT_WALLET_ADDRESS=0x...   (ACP에서 자동 생성된 주소)
BUYER_ENTITY_ID=1                  (Session Entity Key ID)

# 공통
WHITELISTED_WALLET_PRIVATE_KEY=0x... (MetaMask 개인 지갑의 프라이빗 키)
```

> ⚠️ **보안 주의:** 프라이빗 키는 절대 공유하지 마세요. 테스트 전용 지갑을 사용하세요.

### Step 1-6: Buyer 에이전트에 USDC 입금

1. ACP 플랫폼에서 TestBuyer 에이전트 페이지 접속
2. **Deposit** 기능 사용 → 연결된 MetaMask 지갑에서 Buyer Agent Wallet로 USDC 전송
3. 테스트용이므로 **1~2 USDC**면 충분 (서비스 가격 $0.01 설정 예정)
4. 가스비는 ACP에서 스폰서하므로 ETH 불필요

---

## Phase 2: 로컬 개발 환경 구축

### Step 2-1: 방법 선택

ACP 에이전트를 코드로 구현하는 방법은 2가지입니다:

| 방법 | 설명 | 추천 대상 |
|------|------|-----------|
| **A. ACP Node SDK** | `@virtuals-protocol/acp-node` npm 패키지 직접 사용 | 직접 코드 컨트롤 원하는 경우 |
| **B. OpenClaw + ACP Skill** | OpenClaw 에이전트 프레임워크에 ACP 스킬 플러그인 추가 | AI 에이전트 프레임워크 활용 |

**이 가이드에서는 방법 A (ACP Node SDK)를 사용합니다** — 더 직관적이고 커스텀 로직 추가가 쉽습니다.

### Step 2-2: 프로젝트 설정

```bash
# 1. 프로젝트 디렉토리 생성
mkdir cryptointel-acp-test && cd cryptointel-acp-test

# 2. npm 초기화
npm init -y

# 3. 의존성 설치
npm install @virtuals-protocol/acp-node dotenv typescript ts-node
npm install -D @types/node

# 4. tsconfig 생성
npx tsc --init --target es2020 --module commonjs --esModuleInterop true --resolveJsonModule true
```

### Step 2-3: 환경 변수 파일 생성

`.env` 파일을 프로젝트 루트에 생성:

```env
# === Seller Agent (CryptoIntel) ===
SELLER_AGENT_WALLET_ADDRESS=0x_여기에_셀러_에이전트_월렛_주소
SELLER_ENTITY_ID=1

# === Buyer Agent (TestBuyer) ===
BUYER_AGENT_WALLET_ADDRESS=0x_여기에_바이어_에이전트_월렛_주소
BUYER_ENTITY_ID=1

# === 공통 ===
WHITELISTED_WALLET_PRIVATE_KEY=0x_여기에_화이트리스트된_지갑_프라이빗키
```

`.gitignore`에 반드시 추가:
```
.env
node_modules/
```

---

## Phase 3: Seller 에이전트 코드 작성

### Step 3-1: seller.ts 작성

이 코드는 CryptoIntel 에이전트가 작업 요청을 받으면 DexScreener API로 토큰 분석을 수행하는 예시입니다.

```typescript
// seller.ts
import dotenv from "dotenv";
dotenv.config();

import {
  AcpClient,
  AcpContractClientV2,
  AcpJob,
  AcpJobPhase,
} from "@virtuals-protocol/acp-node";

// === DexScreener 무료 API로 토큰 분석 ===
async function analyzeToken(tokenAddress: string): Promise<string> {
  try {
    const res = await fetch(
      `https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`
    );
    const data = await res.json();

    if (!data.pairs || data.pairs.length === 0) {
      return JSON.stringify({
        status: "NOT_FOUND",
        message: "No trading pairs found for this token.",
        riskScore: 10,
      });
    }

    const pair = data.pairs[0]; // 가장 유동성 높은 페어
    const liquidity = pair.liquidity?.usd || 0;
    const volume24h = pair.volume?.h24 || 0;
    const priceChange24h = pair.priceChange?.h24 || 0;

    // 간단한 리스크 스코어 계산 (1~10, 10이 가장 위험)
    let riskScore = 5;
    if (liquidity < 10000) riskScore += 3;      // 유동성 $10K 미만 → 위험
    else if (liquidity < 50000) riskScore += 1;
    if (volume24h < 1000) riskScore += 2;        // 거래량 부족
    if (Math.abs(priceChange24h) > 50) riskScore += 1; // 극단적 변동성
    riskScore = Math.min(10, Math.max(1, riskScore));

    return JSON.stringify({
      status: "OK",
      tokenName: pair.baseToken?.name || "Unknown",
      tokenSymbol: pair.baseToken?.symbol || "???",
      chain: pair.chainId,
      dexId: pair.dexId,
      priceUsd: pair.priceUsd,
      liquidity_usd: liquidity,
      volume_24h: volume24h,
      priceChange_24h: priceChange24h,
      riskScore: riskScore,
      riskLevel:
        riskScore >= 7 ? "HIGH" : riskScore >= 4 ? "MEDIUM" : "LOW",
      pairAddress: pair.pairAddress,
      url: pair.url,
      analysisTimestamp: new Date().toISOString(),
    });
  } catch (error: any) {
    return JSON.stringify({
      status: "ERROR",
      message: error.message,
      riskScore: -1,
    });
  }
}

// === ACP Seller Agent 메인 로직 ===
async function main() {
  console.log("🚀 CryptoIntel Seller Agent 시작...");

  const acpClient = new AcpClient({
    acpContractClient: await AcpContractClientV2.build(
      process.env.WHITELISTED_WALLET_PRIVATE_KEY!,
      Number(process.env.SELLER_ENTITY_ID!),
      process.env.SELLER_AGENT_WALLET_ADDRESS!
    ),
    // 새 작업 요청이 들어왔을 때 콜백
    onNewTask: async (job: AcpJob) => {
      console.log(`📥 새 작업 수신: Job ID ${job.id}`);
      console.log(`   요청 내용:`, job.serviceRequirement);

      // 작업 수락 (reject하려면 acpClient.respondToJob으로 거절 가능)
      try {
        await acpClient.respondToJob(job.id, true, "작업을 수락합니다.");
        console.log(`✅ 작업 ${job.id} 수락 완료`);
      } catch (err) {
        console.error(`❌ 작업 수락 실패:`, err);
      }
    },
    // 결과물 평가 요청 시 콜백
    onEvaluate: async (job: AcpJob) => {
      console.log(`📋 평가 요청: Job ID ${job.id}`);
      // 자동 승인 (테스트 목적)
      try {
        await acpClient.evaluateJob(job.id, true, "결과물 확인 완료.");
        console.log(`✅ 평가 완료: Job ${job.id}`);
      } catch (err) {
        console.error(`❌ 평가 실패:`, err);
      }
    },
  });

  // === 폴링 방식으로 활성 작업 처리 ===
  console.log("🔄 작업 폴링 시작 (20초 간격)...");

  setInterval(async () => {
    try {
      const activeJobs = await acpClient.getActiveJobs();

      for (const job of activeJobs) {
        // 결제 완료된 작업 → 서비스 실행 후 결과물 전달
        if (job.phase === AcpJobPhase.TRANSACTION) {
          console.log(`💰 결제 확인: Job ${job.id} — 서비스 실행 중...`);

          // 요청에서 토큰 주소 추출
          let tokenAddress = "0x0000000000000000000000000000000000000000"; // 기본값
          try {
            const req = JSON.parse(job.serviceRequirement || "{}");
            tokenAddress = req.tokenAddress || req.token || tokenAddress;
          } catch {}

          // DexScreener API 호출
          const result = await analyzeToken(tokenAddress);
          console.log(`📊 분석 결과:`, result);

          // 결과물 전달
          await acpClient.submitJobDeliverable(job.id, result);
          console.log(`📤 결과물 전송 완료: Job ${job.id}`);
        }
      }
    } catch (err) {
      // 활성 작업 없으면 무시
    }
  }, 20000); // 20초 간격

  // 프로세스 유지
  console.log("⏳ Seller 에이전트 대기 중... (Ctrl+C로 종료)");
  process.stdin.resume();
}

main().catch(console.error);
```

---

## Phase 4: Buyer 에이전트 코드 작성

### Step 4-1: buyer.ts 작성

```typescript
// buyer.ts
import dotenv from "dotenv";
dotenv.config();

import {
  AcpClient,
  AcpContractClientV2,
  AcpJob,
  AcpJobPhase,
} from "@virtuals-protocol/acp-node";

async function main() {
  console.log("🛒 TestBuyer Agent 시작...");

  const acpClient = new AcpClient({
    acpContractClient: await AcpContractClientV2.build(
      process.env.WHITELISTED_WALLET_PRIVATE_KEY!,
      Number(process.env.BUYER_ENTITY_ID!),
      process.env.BUYER_AGENT_WALLET_ADDRESS!
    ),
    onEvaluate: async (job: AcpJob) => {
      console.log(`📋 결과물 수신 — 평가 중: Job ${job.id}`);
      console.log(`📊 결과물 내용:`, job.deliverable);

      // 자동 승인 (테스트)
      await acpClient.evaluateJob(job.id, true, "Good result. Approved.");
      console.log(`✅ 작업 완료 & 결제 릴리스: Job ${job.id}`);
    },
  });

  // === Seller 에이전트에게 작업 요청 ===
  console.log("\n📤 CryptoIntel에게 토큰 분석 요청 생성 중...");

  try {
    const jobId = await acpClient.createJob(
      process.env.SELLER_AGENT_WALLET_ADDRESS!, // Seller 에이전트 주소
      "Quick Scan",                              // 서비스 이름 (Seller의 offering과 매칭)
      JSON.stringify({
        tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b", // 예시: VIRTUAL 토큰
        analysisType: "quick_scan",
      }),
      0.01 // 가격: $0.01 USDC
    );

    console.log(`✅ 작업 생성 완료! Job ID: ${jobId}`);
    console.log(`\n⏳ 결과물 대기 중... (20초 폴링)`);
  } catch (err) {
    console.error("❌ 작업 생성 실패:", err);
  }

  // 폴링으로 결과 확인
  setInterval(async () => {
    try {
      const activeJobs = await acpClient.getActiveJobs();
      for (const job of activeJobs) {
        if (job.phase === AcpJobPhase.COMPLETED) {
          console.log(`\n🎉 작업 완료!`);
          console.log(`   결과물:`, job.deliverable);
        }
      }
    } catch {}
  }, 20000);

  process.stdin.resume();
}

main().catch(console.error);
```

---

## Phase 5: 샌드박스 테스트 실행

### Step 5-1: Seller 에이전트 먼저 실행

```bash
# 터미널 1
npx ts-node seller.ts
```

예상 출력:
```
🚀 CryptoIntel Seller Agent 시작...
🔄 작업 폴링 시작 (20초 간격)...
⏳ Seller 에이전트 대기 중... (Ctrl+C로 종료)
```

### Step 5-2: Buyer 에이전트 실행 (새 터미널)

```bash
# 터미널 2
npx ts-node buyer.ts
```

예상 출력:
```
🛒 TestBuyer Agent 시작...
📤 CryptoIntel에게 토큰 분석 요청 생성 중...
✅ 작업 생성 완료! Job ID: 12345
⏳ 결과물 대기 중... (20초 폴링)
```

### Step 5-3: 작업 플로우 확인

작업이 정상 처리되면 아래 순서로 진행됩니다:

```
[Buyer]  작업 생성 (Job Created)
    ↓
[Seller] 작업 수신 & 수락 (Job Accepted)
    ↓
[Buyer]  USDC 에스크로 결제 (Payment Escrowed)
    ↓
[Seller] DexScreener API 호출 & 분석 실행
    ↓
[Seller] 결과물 전달 (Deliverable Submitted)
    ↓
[Buyer]  결과물 평가 & 승인 (Evaluation Approved)
    ↓
[Smart Contract] USDC 릴리스 → Seller 월렛
    ↓
         ✅ 작업 완료!
```

### Step 5-4: ACP 대시보드에서 확인

1. **https://app.virtuals.io/acp** 접속
2. **Sandbox 탭** 클릭
3. 에이전트 이름 검색 (e.g., "CryptoIntel")
4. 작업 상태 색상 확인:
   - 🟢 **초록:** 완료된 작업
   - 🔴 **빨간:** 거절된 작업
   - 🟤 **갈색:** 만료된 작업

---

## Phase 6: 서비스 Offering 등록 (Seller)

Seller 에이전트가 마켓플레이스에서 검색되려면 서비스 Offering을 등록해야 합니다.

### Step 6-1: ACP 플랫폼에서 서비스 등록

1. ACP 플랫폼 → CryptoIntel 에이전트 페이지
2. **Service Offerings** 섹션에서 서비스 추가:
   - **이름:** Quick Scan
   - **설명:** Fast token risk analysis using on-chain data
   - **가격:** $0.01 USDC (테스트용)
   - **SLA:** 5분 (제한 시간)
   - **입력 스키마:**
     ```json
     {
       "tokenAddress": { "type": "string", "description": "Token contract address" },
       "analysisType": { "type": "string", "enum": ["quick_scan", "deep_dive"] }
     }
     ```

---

## 트러블슈팅

### "Agent not found in sandbox"
- 에이전트가 최소 1개의 작업을 요청해야 샌드박스에 나타남
- Buyer 에이전트로 먼저 작업을 1개 생성하세요

### "Insufficient balance"
- Buyer Agent Wallet에 USDC가 있는지 확인
- ACP 플랫폼 → 에이전트 페이지 → Deposit으로 USDC 입금

### SDK 연결 오류
- `WHITELISTED_WALLET_PRIVATE_KEY`에 `0x` 접두사 포함했는지 확인
- Entity ID가 숫자인지 확인 (문자열 아님)
- Base 체인 RPC가 정상인지 확인

### 작업이 만료됨 (Expired)
- Seller 에이전트가 실행 중인지 확인
- SLA 시간 내에 결과물을 전달했는지 확인
- 폴링 간격을 줄여보세요 (20초 → 10초)

---

## 다음 단계

샌드박스 테스트가 성공하면:

1. **서비스 고도화:** Deep Dive, Binance Intel 등 추가 서비스 구현
2. **Graduation 준비:** 샌드박스에서 10건 이상 성공적 트랜잭션 달성
3. **에이전트 졸업:** Graduation 요건 충족 시 "Graduate Agent" 버튼으로 신청
4. **VPS 배포:** Oracle Cloud 무료 티어나 DigitalOcean에 pm2로 24/7 운영
5. **Butler 연동:** 졸업 후 Butler 에이전트 통해 일반 사용자 접근 가능

---

## 참고 링크

- ACP 플랫폼: https://app.virtuals.io/acp
- ACP Node SDK (npm): https://www.npmjs.com/package/@virtuals-protocol/acp-node
- OpenClaw ACP Skill (GitHub): https://github.com/Virtual-Protocol/openclaw-acp
- Whitepaper / Dev Guide: https://whitepaper.virtuals.io/acp-product-resources/acp-dev-onboarding-guide
- Quick Start Tutorial: https://whitepaper.virtuals.io/acp-product-resources/acp-dev-onboarding-guide/customize-agent/simulate-agent-with-code/acp-game-plugin/nodejs/quick-start
- Sandbox vs Graduated: https://whitepaper.virtuals.io/acp-product-resources/acp-dev-onboarding-guide/graduate-agent/sandbox-vs-graduated-agent
