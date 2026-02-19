# CryptoCheckmate v3.1 — Narrative Scanner & Trade Blueprint 구현 계획

## 개요

LLM 호출 없이 **규칙 기반 엔진**으로 동작하는 2개 신규 서비스 추가.

| 서비스 | 가격 | 핵심 로직 | 예상 레이턴시 |
|--------|------|-----------|--------------|
| `narrative_scanner` | $0.08 | 가중 스코어링 → 임계값 매핑 → 템플릿 텍스트 | 2-3초 |
| `trade_blueprint` | $0.15 | 기술적 지표 → 전략 선택 → 포지션/진입/청산 계산 | 1-2초 |

**원칙**: LLM 콜 0회, 결정론적 출력, 동일 입력 → 동일 결과.

---

## 설계 검토 결과

### Narrative Scanner 이슈 5건

| # | 이슈 | 심각도 | 해결 방안 |
|---|------|--------|-----------|
| 1 | Reddit API OAuth2 필수 | 높음 | 비인증 `.json` endpoint 사용 (불안정 허용, 실패시 CryptoPanic 가중치 상향) |
| 2 | CryptoPanic API key 필요 | 중간 | 무료 키 발급, `CRYPTOPANIC_API_KEY` env var 추가 |
| 3 | 토큰주소 → API ID 매핑 미상세 | 중간 | CoinGecko `/coins/{platform}/{address}` 로 1차 매핑, GitHub 링크도 여기서 추출 |
| 4 | 부분 실패시 graceful degradation 미정의 | 중간 | 각 소스 독립 계산, 실패시 가중치 재분배, `data_sources` 필드에 사용된 소스 명시 |
| 5 | `normalize()` 구현 세부 누락 | 낮음 | 선형 clamp 기본, log 커브는 reddit velocity에만 적용 |

### Trade Blueprint 이슈 4건

| # | 이슈 | 심각도 | 해결 방안 |
|---|------|--------|-----------|
| 1 | EMA200에 최소 200개 캔들 필요 | 중간 | Binance klines 1h interval x 300개 요청 (12.5일 데이터) |
| 2 | Support/Resistance가 `0`으로 초기화됨 | 중간 | 자체 계산: 최근 N캔들 swing high/low 사용 |
| 3 | Fear & Greed API 실패 가능 | 낮음 | alternative.me 사용, 실패시 neutral(50) 기본값 |
| 4 | symbol 필수 input validation 누락 | 중간 | market_momentum과 동일하게 symbol 필수 validation 추가 |

---

## 데이터 흐름

```
Narrative Scanner:
  CoinGecko ─────────┐ (필수: 메타데이터 + community + GitHub links)
  CryptoPanic ───────┤ (중요: 뉴스 피드 + 투표 감성)
  Reddit .json ──────┼──→ Signal Aggregator ──→ Weighted Score ──→ Threshold Map ──→ Template
  GitHub API ────────┤      (수집+정규화)        (가중 계산)        (verdict 분류)     (텍스트)
  DexScreener ───────┘

Trade Blueprint:
  Binance klines ────┐
  DexScreener ───────┼──→ technicalindicators ──→ Strategy Select ──→ Plan Generator ──→ Template
  Fear&Greed API ────┘     (npm, 로컬 계산)        (규칙 기반)         (수학 계산)        (텍스트)
  instant_verdict ───┘     (기존 서비스 연동)
```

**API 호출 수:**

| 서비스 | 외부 API | LLM | 예상 레이턴시 |
|--------|---------|-----|--------------|
| Narrative Scanner | 4-5 (CoinGecko, CryptoPanic, Reddit, GitHub, DexScreener) | 0 | 2-3초 |
| Trade Blueprint | 2-3 (Binance klines, Fear&Greed, DexScreener) | 0 | 1-2초 |

---

## 구현 Phase

### Phase 0: 의존성 및 타입 기반

**목표**: 새 서비스를 위한 타입, 검증, 패키지 기반 준비

#### 0-1. `package.json` — 의존성 추가

```diff
  "dependencies": {
    "@virtuals-protocol/acp-node": "^0.3.0-beta.30",
    "dotenv": "^17.3.1",
+   "technicalindicators": "^3.1.0",
    "ts-node": "^10.9.2",
    "typescript": "^5.9.3"
  },
+ "devDependencies": {
+   "@types/node": "^25.2.3",
+   "tsx": "^4.21.0"
+ }
```

실행: `npm install technicalindicators`

#### 0-2. `lib/types.ts` — ServiceType 확장

```diff
  export type ServiceType =
    | "instant_verdict"
    | "honeypot_shield"
    | "market_momentum"
    | "whale_radar"
    | "deep_verdict"
    | "portfolio_pulse"
    | "contract_audit"
-   | "full_analysis";
+   | "full_analysis"
+   | "narrative_scanner"
+   | "trade_blueprint";

  export interface ServiceRequest {
    service?: ServiceType;
    tokenAddress?: string;
    token?: string;
    tokenName?: string;
    symbol?: string;
    tokens?: string[];
    spenderAddress?: string;
    chain?: string;
    timeframe?: string;
+   interval?: string;          // trade_blueprint: 캔들 간격 (기본 "1h")
+   portfolioRiskPct?: number;  // trade_blueprint: 포트폴리오 리스크 % (기본 2)
  }

  export const VALID_SERVICES: ServiceType[] = [
    "instant_verdict", "honeypot_shield", "market_momentum",
    "whale_radar", "deep_verdict", "portfolio_pulse",
-   "contract_audit", "full_analysis"
+   "contract_audit", "full_analysis",
+   "narrative_scanner", "trade_blueprint"
  ];
```

#### 0-3. `lib/validation.ts` — 검증 규칙 추가

```typescript
// narrative_scanner: tokenAddress 또는 tokenName/symbol 중 하나 필수
if (parsed.service === "narrative_scanner") {
  if (!parsed.tokenAddress && !parsed.token && !parsed.tokenName && !parsed.symbol) {
    return { valid: false, error: "narrative_scanner requires 'tokenAddress', 'tokenName', or 'symbol'." };
  }
}

// trade_blueprint: symbol 필수 (Binance CEX 데이터 필요)
if (parsed.service === "trade_blueprint" && !parsed.symbol) {
  return { valid: false, error: "trade_blueprint requires 'symbol' (e.g. \"BTC\", \"ETH\"). Binance candle data needs a CEX symbol." };
}
```

---

### Phase 1: 공통 유틸리티

**목표**: 두 서비스가 공유하는 scoring/sentiment/TA 유틸리티

#### 1-1. `lib/sentiment.ts` (신규)

**역할**: 크립토 감성 사전 + 텍스트 분석 + 정규화 함수

```typescript
// 핵심 exports:
export const SENTIMENT_DICT: Record<string, string[]>;  // strong_bull ~ strong_bear
export function analyzeSentiment(texts: string[]): { ratio: number; sample_size: number; top_keywords: string[] };
export function normalize(value: number, min: number, max: number, curve?: 'linear' | 'log'): number;
```

구현 상세:
- `SENTIMENT_DICT`: 설계안 그대로 (5 카테고리, 25+ 키워드)
- `analyzeSentiment()`: 가중 점수(-2~+2) → 0~1 정규화
- `normalize()`: 선형 clamp 기본, `curve: 'log'`일 때 `Math.log(1 + value)` 적용

#### 1-2. `lib/technical-analysis.ts` (신규)

**역할**: `technicalindicators` 래핑 + 지표 계산

```typescript
// 핵심 exports:
export interface OHLCV { open: number; high: number; low: number; close: number; volume: number; time: number; }
export interface TechnicalData {
  price: number; rsi_14: number; macd_histogram: number;
  macd_cross: 'BULLISH_CROSS' | 'BEARISH_CROSS' | 'NONE';
  bb_position: 'ABOVE_UPPER' | 'UPPER_HALF' | 'MIDDLE' | 'LOWER_HALF' | 'BELOW_LOWER';
  atr_14: number; volume_ratio: number;
  support: number; resistance: number;
  trend_ema: 'ABOVE_200' | 'BELOW_200';
  fear_greed: number;
}

export function calcIndicators(candles: OHLCV[], fearGreed?: number): TechnicalData;
export function detectMACDCross(current: any, previous: any): TechnicalData['macd_cross'];
export function getBBPosition(price: number, bb: any): TechnicalData['bb_position'];
export function findSwingLevels(candles: OHLCV[]): { support: number; resistance: number };
```

구현 상세:
- `calcIndicators()`: RSI(14), MACD(12,26,9), BB(20,2), ATR(14), EMA(200) 계산
- `findSwingLevels()`: 최근 50캔들의 local min/max로 support/resistance 산출
- `detectMACDCross()`: 히스토그램 부호 변화 감지
- `getBBPosition()`: 현재 가격의 BB 내 위치 5단계 분류

---

### Phase 2: Narrative Scanner 서비스

**목표**: `services/narrative-scanner.ts` 구현

#### 입력

```json
{
  "service": "narrative_scanner",
  "tokenAddress": "0x...",        // 또는
  "tokenName": "virtual",        // 또는
  "symbol": "VIRTUAL"            // 최소 1개 필수
}
```

#### 내부 처리 순서

```
1. 토큰 resolve (DexScreener → 주소, 이름, 심볼 확보)
2. CoinGecko: /coins/{platform}/{address}
   → community_data (twitter, reddit, telegram followers)
   → developer_data (commits, contributors)
   → links.repos_url → GitHub repo 추출
3. 병렬 호출:
   a. CryptoPanic: /posts/?auth_token={key}&currencies={symbol}&filter=hot&public=true
   b. Reddit: /r/CryptoCurrency/search.json?q={symbol}&sort=new&t=day
   c. GitHub API: /repos/{owner}/{repo} (있는 경우만)
4. Signal Aggregation → NarrativeSignals 구성
5. calcNarrativeScore() → 0-100 점수
6. deriveNarrativeVerdict() → narrative + sentiment
7. generateOneLiner() → 템플릿 텍스트
8. 응답 구성
```

#### Graceful Degradation 전략

| 소스 | 기본 가중치 | 실패시 | 재분배 대상 |
|------|------------|--------|-------------|
| CoinGecko | - | 서비스 실패 (필수 소스) | - |
| CryptoPanic | 0.50 (news 0.20 + social 0.30) | 0으로 → 나머지 재분배 | community, dev |
| Reddit | 포함 in social_buzz/sentiment | 0으로 → CryptoPanic만으로 social 계산 | CryptoPanic |
| GitHub | 0.15 | 0으로 → 나머지 재분배 | social, community |

#### 출력 스키마

```json
{
  "service": "narrative_scanner",
  "price": 0.08,
  "timestamp": "...",
  "token": { "address": "...", "name": "...", "symbol": "..." },
  "narrative_score": 72,
  "verdict": {
    "narrative": "HYPE",
    "sentiment": "POSITIVE"
  },
  "one_liner": "Strong social traction with real catalysts driving discussion.",
  "signals": {
    "social_buzz": 85,
    "social_sentiment": 0.68,
    "news_intensity": 70,
    "community_growth": 45,
    "dev_activity": 60
  },
  "sentiment_analysis": {
    "ratio": 0.68,
    "sample_size": 42,
    "top_keywords": ["bullish", "breakout", "listing"]
  },
  "data_sources": {
    "coingecko": true,
    "cryptopanic": true,
    "reddit": true,
    "github": false
  }
}
```

---

### Phase 3: Trade Blueprint 서비스

**목표**: `services/trade-blueprint.ts` 구현

#### 입력

```json
{
  "service": "trade_blueprint",
  "symbol": "BTC",                    // 필수 (Binance CEX)
  "tokenAddress": "0x...",            // 선택 (instant_verdict 연동)
  "interval": "1h",                   // 선택 (기본 "1h")
  "portfolioRiskPct": 2              // 선택 (기본 2%)
}
```

#### 내부 처리 순서

```
1. 병렬 호출:
   a. Binance klines: /api/v3/klines?symbol={pair}&interval={interval}&limit=300
   b. Fear & Greed: https://api.alternative.me/fng/?limit=1
   c. instant_verdict(tokenAddress) — tokenAddress 있을 때만
2. calcIndicators(candles, fearGreed) → TechnicalData
3. selectStrategy(tech, verdict, narrativeScore?) → strategy, horizon, confidence
4. generatePlan(tech, strategy, portfolioRiskPct) → entry, exit, position_size
5. generateBlueprintOneLiner() → 템플릿 텍스트
6. 응답 구성
```

#### 전략 매핑 규칙

| techScore | Strategy | 설명 |
|-----------|----------|------|
| >= 75 | AGGRESSIVE_ENTRY | 모든 신호 정렬, 즉시 진입 |
| >= 60 | SCALED_ENTRY | 좋은 셋업, 3 트랜치 분할 진입 |
| >= 45 | WAIT_FOR_DIP | 괜찮으나 고평가, 하락 대기 |
| >= 30 | REDUCE_POSITION | 약화 신호, 익스포저 축소 |
| < 30 | TAKE_PROFIT | 과매수, 이익 실현 고려 |
| SCAM/DANGER verdict | STAY_AWAY | 안전성 미달, 자본 보존 |

#### 출력 스키마

```json
{
  "service": "trade_blueprint",
  "price": 0.15,
  "timestamp": "...",
  "symbol": "BTCUSDT",
  "current_price": 67500.00,
  "strategy": "SCALED_ENTRY",
  "horizon": "SWING",
  "confidence": 68,
  "one_liner": "Good setup. Scale in 3 tranches from $67500 to $65200. Risk 2% of portfolio.",
  "technical": {
    "rsi_14": 42.3,
    "macd_histogram": 15.2,
    "macd_cross": "BULLISH_CROSS",
    "bb_position": "LOWER_HALF",
    "atr_14": 1250.0,
    "volume_ratio": 1.35,
    "trend_ema": "ABOVE_200",
    "fear_greed": 38
  },
  "plan": {
    "entry": {
      "method": "DCA_3_TRANCHES",
      "levels": [
        { "price": 67500, "allocation_pct": 40, "trigger": "NOW — current level" },
        { "price": 66875, "allocation_pct": 35, "trigger": "IF dips 0.5 ATR" },
        { "price": 65404, "allocation_pct": 25, "trigger": "IF tests support" }
      ]
    },
    "exit": {
      "stop_loss": { "price": 65000, "loss_pct": -3.7, "type": "ATR_BASED" },
      "take_profit": [
        { "price": 68920, "sell_pct": 30, "label": "TP1 — 0.618 extension" },
        { "price": 70875, "sell_pct": 40, "label": "TP2 — resistance breakout" },
        { "price": 71220, "sell_pct": 30, "label": "TP3 — 1.618 extension" }
      ]
    },
    "position_size": {
      "recommended_pct_of_portfolio": 5.4,
      "max_risk_pct": 2
    }
  },
  "safety": {
    "verdict": "SAFE",
    "grade": "B+",
    "note": "instant_verdict integrated"
  }
}
```

---

### Phase 4: 통합

#### 4-1. `seller.ts` — 서비스 라우터 확장

```diff
  import { fullAnalysis } from "./services/full-analysis.js";
+ import { narrativeScanner } from "./services/narrative-scanner.js";
+ import { tradeBlueprint } from "./services/trade-blueprint.js";

  // executeService() switch 내부:
+ case "narrative_scanner":
+   await notify("Scanning social narratives and sentiment...");
+   result = await narrativeScanner(tokenAddress, symbol);
+   break;
+ case "trade_blueprint":
+   await notify("Generating technical trade blueprint...");
+   result = await tradeBlueprint(symbol, tokenAddress, request.interval, request.portfolioRiskPct);
+   break;
```

```diff
  // main() 콘솔 출력:
+ console.log("   $0.08 narrative_scanner - Social narrative + sentiment");
+ console.log("   $0.15 trade_blueprint  - Technical trade plan");
```

---

### Phase 5: 테스트 및 문서

#### 5-1. `test-invalid-request.ts` — 검증 테스트 추가

추가 테스트 케이스:
- narrative_scanner: 토큰 식별자 없이 요청 → 거부
- narrative_scanner: symbol만으로 요청 → 통과
- narrative_scanner: tokenAddress만으로 요청 → 통과
- trade_blueprint: symbol 없이 요청 → 거부
- trade_blueprint: symbol 있으면 → 통과

#### 5-2. `test-integration.ts` — 실제 API 테스트 추가

```typescript
results.push(await test("narrative_scanner", () => narrativeScanner(TOKEN, "VIRTUAL")));
results.push(await test("trade_blueprint", () => tradeBlueprint("BTC")));
```

#### 5-3. `README.md` 및 `SERVICE_SCHEMA.md` 업데이트

- 새 서비스 2개 설명, 가격, input/output 스키마 추가
- 환경 변수 섹션에 `CRYPTOPANIC_API_KEY` 추가

---

## 필요 환경 변수

| 변수 | 용도 | 필수 |
|------|------|------|
| `CRYPTOPANIC_API_KEY` | CryptoPanic 뉴스 API 인증 | 권장 (없으면 뉴스 소스 비활성) |

기존 변수는 변경 없음.

---

## 파일 목록

### 신규 파일 (4개)

| 파일 | 역할 | 예상 LOC |
|------|------|---------|
| `lib/sentiment.ts` | 감성 사전, 텍스트 분석, normalize | ~80 |
| `lib/technical-analysis.ts` | TA 지표 계산, OHLCV 타입 | ~120 |
| `services/narrative-scanner.ts` | Narrative Scanner 서비스 | ~200 |
| `services/trade-blueprint.ts` | Trade Blueprint 서비스 | ~250 |

### 수정 파일 (8개)

| 파일 | 변경 내용 |
|------|----------|
| `package.json` | `technicalindicators` 의존성 추가 |
| `lib/types.ts` | ServiceType, ServiceRequest, VALID_SERVICES 확장 |
| `lib/validation.ts` | 새 서비스 검증 규칙 추가 |
| `seller.ts` | import + switch case + 콘솔 출력 추가 |
| `test-integration.ts` | 새 서비스 테스트 추가 |
| `test-invalid-request.ts` | 새 검증 테스트 케이스 추가 |
| `README.md` | 서비스 목록 + 환경변수 업데이트 |
| `SERVICE_SCHEMA.md` | input/output 스키마 추가 |

---

## 작업 순서 및 의존성

```
Phase 0 ──→ Phase 1 ──→ Phase 2 + Phase 3 ──→ Phase 4 ──→ Phase 5
 (기반)       (유틸)      (병렬 가능)           (통합)       (검증)
                             │                    │
                    narrative-scanner.ts    seller.ts 라우팅
                    trade-blueprint.ts      test + docs
```

- Phase 0 → 1 → 2/3 → 4 → 5 순서 (2와 3은 독립적이므로 병렬 가능)
- 각 Phase 완료 후 `npm run typecheck` 통과 확인

---

## 서비스 총 정리 (v3.1)

| # | 서비스 | 가격 | 카테고리 |
|---|--------|------|----------|
| 1 | instant_verdict | $0.01 | 안전성 |
| 2 | honeypot_shield | $0.01 | 안전성 |
| 3 | market_momentum | $0.05 | 시장 분석 |
| 4 | whale_radar | $0.05 | 시장 분석 |
| 5 | deep_verdict | $0.30 | 종합 분석 |
| 6 | portfolio_pulse | $0.10 | 포트폴리오 |
| 7 | contract_audit | $0.08 | 감사 |
| 8 | full_analysis | $0.03 | 레거시 |
| **9** | **narrative_scanner** | **$0.08** | **소셜/내러티브** |
| **10** | **trade_blueprint** | **$0.15** | **트레이딩** |
