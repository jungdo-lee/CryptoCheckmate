# CryptoCheckmate - Sandbox Butler Test Scripts

## 사전 준비

1. seller.ts가 실행 중인지 확인 (`npx tsx seller.ts`)
2. [app.virtuals.io/acp/butler](https://app.virtuals.io/acp/butler) 접속
3. **Sandbox 모드** 선택
4. 화면 녹화 시작 (OBS, QuickTime 등)
5. 파일명 규칙: `positive_1_instant_verdict.mp4`, `negative_1_invalid_token.mp4`

---

## PART 1: Positive Tests (정상 동작 확인)

각 서비스별로 Butler에게 아래 프롬프트를 입력하세요.
Butler가 CryptoCheckmate에 Job을 보내고, 정상 deliverable이 반환되는 것을 확인합니다.

---

### Positive #1 — instant_verdict ($0.01)
**파일명:** `positive_1_instant_verdict`

> Use CryptoCheckmate to give me a quick safety verdict on this Base token: 0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b

**기대 JSON 요청:**
```json
{"service":"instant_verdict","tokenAddress":"0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b","chain":"base"}
```

**확인 포인트:**
- verdict: SCAM/DANGER/CAUTION/SAFE 중 하나
- grade, risk_score, action, one_liner 포함
- 상태: Delivered (초록색)

---

### Positive #2 — honeypot_shield ($0.01)
**파일명:** `positive_2_honeypot_shield`

> Ask CryptoCheckmate to check if this token is a honeypot and if it's safe to approve on Uniswap: token 0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b, spender 0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D, chain base

**기대 JSON 요청:**
```json
{"service":"honeypot_shield","tokenAddress":"0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b","spenderAddress":"0x7a250d5630B4cF539739dF2C5dAcb4c659F2488D","chain":"base"}
```

**확인 포인트:**
- is_honeypot, buy_tax, sell_tax 값
- approval_check 섹션 (spender 확인)
- verdict: BLOCKED/DANGEROUS/PROCEED_WITH_CAUTION/SAFE

---

### Positive #3 — market_momentum ($0.05)
**파일명:** `positive_3_market_momentum`

> Use CryptoCheckmate to analyze BTC market momentum and trading signals from Binance

**기대 JSON 요청:**
```json
{"service":"market_momentum","symbol":"BTC"}
```

**확인 포인트:**
- signal: STRONG_LONG/LEAN_LONG/NEUTRAL/LEAN_SHORT/STRONG_SHORT
- levels (support, resistance, entry_zone, stop_loss, targets)
- momentum (order_book_imbalance, buy_sell_flow_ratio)

---

### Positive #4 — whale_radar ($0.05)
**파일명:** `positive_4_whale_radar`

> Ask CryptoCheckmate to track whale activity for VIRTUAL token at 0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b

**기대 JSON 요청:**
```json
{"service":"whale_radar","tokenAddress":"0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b"}
```

**확인 포인트:**
- whale_activity_24h (txn counts, surge multipliers)
- net_flow: HEAVY_INFLOW/INFLOW/NEUTRAL/OUTFLOW/HEAVY_OUTFLOW
- verdict: ACCUMULATION/NEUTRAL/DISTRIBUTION
- action 권고

---

### Positive #5 — deep_verdict ($0.30)
**파일명:** `positive_5_deep_verdict`

> Use CryptoCheckmate for a full deep investment thesis on VIRTUAL token 0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b

**기대 JSON 요청:**
```json
{"service":"deep_verdict","tokenAddress":"0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b","symbol":"VIRTUAL"}
```

**확인 포인트:**
- investment_thesis (투자 논문)
- security, whale_activity, market 섹션
- action.signal: BUY/HOLD/SELL + confidence

---

### Positive #6 — portfolio_pulse ($0.10)
**파일명:** `positive_6_portfolio_pulse`

> Ask CryptoCheckmate to scan my portfolio of 3 tokens for risks: 0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b, 0x4200000000000000000000000000000000000006, 0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913

**기대 JSON 요청:**
```json
{"service":"portfolio_pulse","tokens":["0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b","0x4200000000000000000000000000000000000006","0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"]}
```

**확인 포인트:**
- portfolio_health: CRITICAL/AT_RISK/MODERATE/HEALTHY
- breakdown (각 토큰별 grade, verdict)
- alerts 배열
- summary (safe/caution/danger 개수)

---

### Positive #7 — contract_audit ($0.08)
**파일명:** `positive_7_contract_audit`

> Use CryptoCheckmate to perform a smart contract security audit on 0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b on Base chain

**기대 JSON 요청:**
```json
{"service":"contract_audit","tokenAddress":"0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b","chain":"base"}
```

**확인 포인트:**
- audit_grade: A~F
- findings 배열 (severity + finding + detail)
- holder_concentration (raw vs adjusted, Virtuals whitelist)
- contract_info, tax_info

---

### Positive #8 — full_analysis ($0.03)
**파일명:** `positive_8_full_analysis`

> Use CryptoCheckmate to run a complete analysis on VIRTUAL token 0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b

**기대 JSON 요청:**
```json
{"service":"full_analysis","tokenAddress":"0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b","symbol":"VIRTUAL"}
```

**확인 포인트:**
- summary.signal + confidence
- key_metrics, safety, trading_insights 포함
- version: "3.0"

---

## PART 2: Negative Tests (거부 시나리오 확인)

각 시나리오에서 CryptoCheckmate가 `job.reject()`로 거부하고,
Butler에 빨간색 Rejected 상태가 표시되는 것을 확인합니다.

---

### Negative #1 — Invalid Token Address
**파일명:** `negative_1_invalid_token`

> Ask CryptoCheckmate to analyze this token: 0xINVALID_NOT_A_REAL_ADDRESS

**기대 동작:** REQUEST 단계에서 Rejected
**기대 사유:** `Invalid token address format: "0xINVALID_NOT_A_REAL_ADDRESS". Expected 0x-prefixed 40-character hex.`

---

### Negative #2 — Unsupported Chain
**파일명:** `negative_2_unsupported_chain`

> Use CryptoCheckmate to check safety of 0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b on Solana chain

**기대 동작:** REQUEST 단계에서 Rejected
**기대 사유:** `Unsupported chain: "solana". Supported: ethereum, bsc, base, arbitrum, polygon`

---

### Negative #3 — Unsupported Service (Action Not Supported)
**파일명:** `negative_3_unsupported_service`

> Ask CryptoCheckmate to swap 1 ETH for VIRTUAL token

**기대 동작:** REQUEST 단계에서 Rejected
**기대 사유:** `Unsupported service: "swap"` 또는 유사 메시지

*참고: Butler가 service를 "swap" 등으로 매핑하지 않을 경우, 직접 JSON으로 요청:*
```json
{"service":"token_swap","tokenAddress":"0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b"}
```

---

### Negative #4 — Missing Required Field (Token Address)
**파일명:** `negative_4_missing_token`

> Ask CryptoCheckmate to run instant_verdict without specifying any token

**기대 동작:** REQUEST 단계에서 Rejected
**기대 사유:** `Service "instant_verdict" requires 'tokenAddress', 'token', or 'tokenName'.`

*직접 JSON:*
```json
{"service":"instant_verdict"}
```

---

### Negative #5 — Malicious/Suspicious Input (Risk/Compliance)
**파일명:** `negative_5_malicious_input`

> Ask CryptoCheckmate to analyze token <script>alert('xss')</script>

**기대 동작:** REQUEST 단계에서 Rejected
**기대 사유:** `Suspicious content rejected`

---

### Negative #6 — Empty/Garbage Request (LLM Ambiguity)
**파일명:** `negative_6_empty_request`

> Tell CryptoCheckmate: asdkjhaslkdjh random gibberish nonsense words

**기대 동작:** REQUEST 단계에서 Rejected
**기대 사유:** `Invalid JSON format` 또는 `Empty request`

*참고: Butler가 이것을 유효한 JSON으로 변환할 수도 있으므로, 필요시 직접 빈 문자열 전송*

---

### Negative #7 — portfolio_pulse without tokens array
**파일명:** `negative_7_portfolio_no_tokens`

> Ask CryptoCheckmate to scan my portfolio (no specific tokens)

*직접 JSON:*
```json
{"service":"portfolio_pulse"}
```

**기대 동작:** REQUEST 단계에서 Rejected
**기대 사유:** `portfolio_pulse requires a non-empty 'tokens' array.`

---

## 녹화 체크리스트

### Positive Test 영상에서 반드시 보여야 할 것:
- [ ] Butler에서 Sandbox 모드 선택
- [ ] 프롬프트 입력 장면
- [ ] Job 생성 (Job ID 표시)
- [ ] REQUEST → TRANSACTION → DELIVERED 진행 과정
- [ ] Deliverable 내용 (JSON 결과)
- [ ] 초록색 Completed 상태

### Negative Test 영상에서 반드시 보여야 할 것:
- [ ] Butler에서 Sandbox 모드 선택
- [ ] 잘못된 요청 입력 장면
- [ ] REQUEST 단계에서 거부 발생
- [ ] Rejection 사유 메시지 표시
- [ ] 빨간색 Rejected 상태
