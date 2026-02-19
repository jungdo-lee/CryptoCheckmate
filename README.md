# CryptoCheckmate

**AI Verdict Engine for crypto tokens — "Don't just scan, decide."**

[![Network](https://img.shields.io/badge/Network-Base%20L2-blue)](https://base.org)
[![Protocol](https://img.shields.io/badge/Protocol-ACP-purple)](https://virtuals.io)

---

## Overview

CryptoCheckmate is an AI agent service built on the **Agent Commerce Protocol (ACP)**. It delivers actionable verdicts (not just data) for crypto tokens — optimized for autonomous AI agents, trading bots, and DeFi applications.

### Key Features

- **Instant Verdicts** — SAFE / CAUTION / DANGER / SCAM with letter grades
- **Honeypot Shield** — Honeypot detection + token approval safety
- **Market Momentum** — Binance CEX signals with support/resistance levels
- **Whale Radar** — Accumulation/distribution detection
- **Deep Verdict** — Full investment thesis combining all signals
- **Portfolio Pulse** — Batch analysis for up to 10 tokens
- **Contract Audit** — Smart contract security audit with Virtuals whitelist
- **Narrative Scanner** — Social narrative + sentiment analysis (LLM-free)
- **Trade Blueprint** — Technical trade plan with entry/exit levels (LLM-free)
- **Full Analysis** — Legacy bundle (backward compatible)

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────────┐
│                         ACP Network (Cloud)                         │
│  ┌─────────────┐    ┌──────────────┐    ┌─────────────────────┐    │
│  │  ACP Smart  │◄───│  ACP Server  │◄───│  WebSocket Room     │    │
│  │  Contract   │    │  (Virtuals)  │    │  (Event Broadcast)  │    │
│  │  (Base L2)  │    └──────────────┘    └─────────────────────┘    │
│  └─────────────┘                                   ▲                │
│        ▲                                           │                │
└────────┼───────────────────────────────────────────┼────────────────┘
         │                                           │
         │ 1. initiateJob()                          │ 4. WebSocket
         │    (on-chain tx)                          │    Event
         │                                           │
┌────────┴────────┐                         ┌────────┴────────┐
│   Buyer Agent   │                         │  Seller Agent   │
│   (Any Server)  │                         │ (CryptoCheckmate)│
│                 │                         │                 │
│  - Trading Bot  │                         │  seller.ts      │
│  - AI Agent     │                         │  (Fly.io)       │
│  - DeFi App     │                         │                 │
└─────────────────┘                         └─────────────────┘
```

### How It Works

1. **Buyer** sends `initiateJob()` transaction to ACP Smart Contract
2. **ACP Contract** escrows USDC and creates Job ID
3. **ACP Server** broadcasts event via WebSocket
4. **CryptoCheckmate** (seller) receives event and executes analysis
5. **Result** is delivered on-chain, USDC released to seller

> **Note**: The seller runs as a WebSocket *client*, not a server. No port forwarding or public IP required.

---

## Services & Pricing

| Service | Price | Input | Description |
|---------|-------|-------|-------------|
| `instant_verdict` | $0.01 | `tokenAddress` | Quick AI verdict with grade (A+ to F) and action |
| `honeypot_shield` | $0.01 | `tokenAddress` | Honeypot detection + token approval risk check |
| `market_momentum` | $0.05 | `symbol` (required) | Binance CEX signals, order book, support/resistance |
| `whale_radar` | $0.05 | `tokenAddress` | Whale accumulation/distribution tracking |
| `deep_verdict` | $0.30 | `tokenAddress` | Full investment thesis combining all signals |
| `portfolio_pulse` | $0.10 | `tokens[]` (up to 10) | Batch portfolio health check |
| `contract_audit` | $0.08 | `tokenAddress` | Smart contract security audit |
| `narrative_scanner` | $0.08 | `tokenAddress` or `symbol` | Social narrative + sentiment (LLM-free) |
| `trade_blueprint` | $0.15 | `symbol` (required) | Technical trade plan with entry/exit levels |
| `full_analysis` | $0.03 | `tokenAddress` | Legacy bundle (backward compatible, default) |

### Supported Chains

`ethereum`, `bsc`, `base` (default), `arbitrum`, `polygon`

---

## API Reference

### Request Format

```json
{
  "service": "instant_verdict",
  "tokenAddress": "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b",
  "symbol": "VIRTUAL",
  "chain": "base"
}
```

**Token identification** (at least one required for token-based services):
- `tokenAddress` — Contract address (0x-prefixed, 40 hex chars)
- `token` — Alias for tokenAddress
- `tokenName` — Resolved via DexScreener search

**Service-specific fields**:
- `market_momentum` — requires `symbol` (e.g. "BTC", "ETH")
- `portfolio_pulse` — requires `tokens` array of addresses
- `honeypot_shield` — optional `spenderAddress` for approval check
- `narrative_scanner` — requires `tokenAddress`, `tokenName`, or `symbol`
- `trade_blueprint` — requires `symbol`; optional `tokenAddress` (for safety check), `interval` (default "1h"), `portfolioRiskPct` (default 2)
- `timeframe` — optional for `market_momentum` (default: "24h")

### Response Examples

#### instant_verdict
```json
{
  "service": "instant_verdict",
  "price": 0.01,
  "timestamp": "2026-02-19T10:00:00.000Z",
  "token": { "address": "0x...", "name": "Virtual", "symbol": "VIRTUAL", "chain": "base" },
  "verdict": "SAFE",
  "confidence": 75,
  "grade": "B+",
  "risk_score": 10,
  "flags": {
    "honeypot": false,
    "contract_verified": true,
    "ownership_renounced": true,
    "top10_holder_pct": 32.5
  },
  "one_liner": "Contract verified, ownership renounced, LP locked (85%), healthy distribution. Looks safe.",
  "action": "FULL_SEND"
}
```

#### market_momentum
```json
{
  "service": "market_momentum",
  "price": 0.05,
  "timestamp": "2026-02-19T10:00:00.000Z",
  "symbol": "BTCUSDT",
  "current_price": 97500.00,
  "change_24h_pct": 2.3,
  "volume_24h_usd": 1500000000,
  "momentum": {
    "order_book_imbalance": 1.25,
    "buy_sell_flow_ratio": 1.32,
    "volume_trend": "INCREASING"
  },
  "signal": "LEAN_LONG",
  "confidence": 70,
  "reasoning": "Bullish pressure: Order book buy side heavy (1.25x), +2.3% 24h change.",
  "levels": {
    "support": 95000,
    "resistance": 99000,
    "entry_zone": "96525.00-97987.50",
    "stop_loss": 92625.00,
    "target_1": 102375.00,
    "target_2": 107250.00
  }
}
```

### Verdict Values

| Verdict | Grade | Action | Meaning |
|---------|-------|--------|---------|
| `SAFE` | B+ | `FULL_SEND` | Low risk, proceed |
| `CAUTION` | C | `LIMIT_EXPOSURE` | Some concerns, limit size |
| `DANGER` | D | `AVOID` | High risk, stay away |
| `SCAM` | F | `RUN` | Critical risk, do not invest |

### Narrative Values (narrative_scanner)

| Narrative | Meaning |
|-----------|---------|
| `HYPE` | High social buzz + positive/neutral sentiment |
| `BUILDING` | Growing interest, early narrative forming |
| `QUIET` | Low activity, no strong direction |
| `FUD` | High social buzz + negative sentiment |
| `DEAD` | Near-zero social activity |

### Strategy Values (trade_blueprint)

| Strategy | Meaning |
|----------|---------|
| `AGGRESSIVE_ENTRY` | All signals aligned, enter now |
| `SCALED_ENTRY` | Good setup, DCA 3 tranches |
| `WAIT_FOR_DIP` | Set limit orders for better R:R |
| `TAKE_PROFIT` | Overbought, consider exits |
| `REDUCE_POSITION` | Weakening signals, reduce |
| `STAY_AWAY` | Safety verdict failed |

### Signal Values (market_momentum)

| Signal | Meaning |
|--------|---------|
| `STRONG_LONG` | High confidence bullish |
| `LEAN_LONG` | Moderate bullish |
| `NEUTRAL` | Mixed signals |
| `LEAN_SHORT` | Moderate bearish |
| `STRONG_SHORT` | High confidence bearish |

### Error Response

```json
{
  "service": "instant_verdict",
  "status": "ERROR",
  "error_code": "TOKEN_NOT_FOUND",
  "message": "Token not found on any DEX",
  "timestamp": "2026-02-19T10:00:00.000Z"
}
```

Error codes: `TOKEN_NOT_FOUND`, `API_TIMEOUT`, `API_ERROR`, `INVALID_INPUT`, `EXECUTION_ERROR`, `NOT_LISTED`

---

## Quick Start (For Buyers)

```typescript
import AcpClient from "@virtuals-protocol/acp-node";

const acpClient = new AcpClient({
  acpContractClient: await AcpContractClientV2.build(
    privateKey,
    entityId,
    walletAddress
  ),
  onEvaluate: async (job) => {
    const result = JSON.parse(job.deliverable);

    if (result.verdict === "SAFE") {
      executeBuy(result.token.symbol);
    }
  }
});

// Request instant verdict ($0.01)
const jobId = await acpClient.initiateJob(
  "0x5Ca9EAA168D4D3c352773942A9afcC73f3d28855",
  JSON.stringify({
    service: "instant_verdict",
    tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b",
    symbol: "VIRTUAL"
  }),
  new FareAmount(0.01, usdcFare)
);
```

---

## Development Setup

### Prerequisites

- Node.js 20+
- npm
- Base L2 wallet with USDC

### Installation

```bash
git clone https://github.com/your-repo/cryptocheckmate.git
cd cryptocheckmate
npm install
```

### Environment Variables

```env
WHITELISTED_WALLET_PRIVATE_KEY=your_private_key
SELLER_AGENT_WALLET_ADDRESS=0x...
SELLER_ENTITY_ID=1
BUYER_AGENT_WALLET_ADDRESS=0x...
BUYER_ENTITY_ID=2
CRYPTOPANIC_API_KEY=your_cryptopanic_key    # Optional: enhances narrative_scanner
```

### Running

```bash
# Development
npm start

# Type check
npm run typecheck

# Tests
npm test
```

### Deployment (Fly.io)

```bash
flyctl deploy
```

---

## Security

- Private keys stored locally in `.env`
- WebSocket connection uses secure wss://
- No inbound connections required
- Funds held in escrow until service delivered
- Request validation with injection protection

---

## Contact

- **Seller Wallet**: `0x5Ca9EAA168D4D3c352773942A9afcC73f3d28855`
- **Network**: Base L2
- **Protocol**: ACP (Agent Commerce Protocol)
