# CryptoCheckmate

**AI-native crypto intelligence API delivering instant trading signals with risk scores, whale alerts, and multi-exchange analysis.**

[![Price](https://img.shields.io/badge/Price-0.05%20USDC-green)](https://acp.virtuals.io)
[![Network](https://img.shields.io/badge/Network-Base%20L2-blue)](https://base.org)
[![Protocol](https://img.shields.io/badge/Protocol-ACP-purple)](https://virtuals.io)

---

## 📋 Overview

CryptoCheckmate is an AI agent service built on the **Agent Commerce Protocol (ACP)**. It provides comprehensive crypto token analysis optimized for autonomous AI agents, trading bots, and DeFi applications.

### Key Features

- 🎯 **Instant Signals** - STRONG_BUY / BUY / HOLD / SELL / STRONG_SELL
- 📊 **Risk Scoring** - 1-10 scale with LOW/MEDIUM/HIGH levels
- 🐋 **Whale Detection** - Large transaction & accumulation alerts
- 📈 **Trend Analysis** - Price momentum & reversal signals
- 🏦 **Multi-Exchange** - DEX + Binance combined analysis
- 🛡️ **Safety Check** - Honeypot/rugpull detection via GoPlus API
- ⛓️ **On-Chain Data** - Contract verification & holder analysis

---

## 🏗️ Architecture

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
│  - AI Agent     │                         │  (pm2 running)  │
│  - DeFi App     │                         │                 │
└─────────────────┘                         └─────────────────┘
```

### How It Works

1. **Buyer** sends `initiateJob()` transaction to ACP Smart Contract
2. **ACP Contract** escrows 0.05 USDC and creates Job ID
3. **ACP Server** broadcasts event via WebSocket
4. **CryptoCheckmate** (seller) receives event and executes analysis
5. **Result** is delivered on-chain, USDC released to seller

> **Note**: The seller runs as a WebSocket *client*, not a server. No port forwarding or public IP required.

---

## 💰 Pricing

| Service | Price | Description |
|---------|-------|-------------|
| **full_analysis** | 0.05 USDC | All 7 services bundled (default) |
| quick_scan | included | Basic token metrics |
| deep_dive | included | Multi-DEX analysis |
| binance_intel | included | CEX order book data |
| whale_watch | included | Large transaction alerts |
| trend_analysis | included | Price momentum signals |
| safety_check | included | Honeypot/rugpull detection |
| onchain_data | included | Contract verification & transfers |

---

## 📡 API Reference

### Request Format

```json
{
  "service": "full_analysis",
  "tokenAddress": "0x...",
  "symbol": "XRP"
}
```

### Response Format

```json
{
  "service": "full_analysis",
  "version": "1.0",
  "status": "OK",
  "price": 0.05,
  "timestamp": "2026-02-17T21:05:44.192Z",

  "summary": {
    "signal": "STRONG_BUY",
    "confidence": "HIGH",
    "reasons": ["Uptrend detected", "Whale buying", "Contract verified safe"],
    "action_required": true
  },

  "key_metrics": {
    "token": {
      "name": "XRP",
      "symbol": "XRP",
      "address": "0x..."
    },
    "price": {
      "dex_usd": "1.48",
      "cex_usd": "1.49",
      "change_24h_percent": 0.29
    },
    "liquidity": {
      "total_usd": 414138.27,
      "is_sufficient": true
    },
    "risk": {
      "score": 5,
      "level": "MEDIUM"
    }
  },

  "safety": {
    "verdict": "SAFE",
    "risk_score": 0,
    "honeypot": {
      "is_honeypot": false,
      "cannot_sell": false
    },
    "taxes": {
      "buy_tax_percent": 0,
      "sell_tax_percent": 0
    },
    "recommendation": "RELATIVELY SAFE - Standard precautions apply"
  },

  "onchain": {
    "contract_verified": true,
    "transfers_24h": 156,
    "unique_addresses": 89,
    "whale_activity": "MEDIUM"
  },

  "trading_insights": {
    "trend": {
      "direction": "UPTREND",
      "strength": "MEDIUM"
    },
    "order_flow": {
      "buy_sell_ratio": "1.44",
      "dominant_action": "BUYING"
    },
    "exchange_sentiment": {
      "binance_listed": true,
      "order_book_sentiment": "NEUTRAL"
    }
  },

  "usage_hints": {
    "for_trading_bot": "Use summary.signal for trade decisions",
    "for_portfolio_manager": "Check key_metrics.risk for allocation",
    "for_alert_system": "Monitor trading_insights.order_flow",
    "for_safety_check": "Check safety.verdict before any trade",
    "for_rugpull_detection": "Monitor safety.honeypot and safety.ownership"
  }
}
```

### Signal Values

| Signal | Meaning | Action |
|--------|---------|--------|
| `STRONG_BUY` | High confidence bullish | Consider buying |
| `BUY` | Moderate bullish signals | Watch for entry |
| `HOLD` | Mixed or neutral signals | Wait |
| `SELL` | Moderate bearish signals | Consider reducing |
| `STRONG_SELL` | High confidence bearish | Consider exiting |

---

## 🚀 Quick Start (For Buyers)

### Using ACP Client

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

    // Use the signal for trading decisions
    if (result.summary.signal === "STRONG_BUY") {
      executeBuy(result.key_metrics.token.symbol);
    }
  }
});

// Request analysis
const jobId = await acpClient.initiateJob(
  "0x5Ca9EAA168D4D3c352773942A9afcC73f3d28855", // CryptoCheckmate address
  JSON.stringify({
    service: "full_analysis",
    tokenAddress: "0xTokenAddress...",
    symbol: "TOKEN"
  }),
  new FareAmount(0.05, usdcFare)
);
```

---

## 🛠️ Development Setup

### Prerequisites

- Node.js 18+
- npm or yarn
- Base L2 wallet with USDC

### Installation

```bash
# Clone repository
git clone https://github.com/your-repo/cryptocheckmate.git
cd cryptocheckmate

# Install dependencies
npm install

# Configure environment
cp .env.example .env
# Edit .env with your wallet credentials
```

### Environment Variables

```env
WHITELISTED_WALLET_PRIVATE_KEY=your_private_key
SELLER_AGENT_WALLET_ADDRESS=0x...
SELLER_ENTITY_ID=1
BUYER_AGENT_WALLET_ADDRESS=0x...
BUYER_ENTITY_ID=2
```

### Running the Seller Agent

```bash
# Development
npx tsx seller.ts

# Production (with pm2)
npm install -g pm2
pm2 start "npx tsx seller.ts" --name seller
pm2 save
pm2 startup  # Auto-start on reboot
```

### Testing

```bash
# Test all services directly (no ACP)
npx tsx test-direct.ts

# Test full analysis
npx tsx test-full-analysis.ts

# Run buyer test (requires USDC)
npx tsx buyer.ts
```

---

## 📊 Services Detail

### 1. Quick Scan
Basic token analysis with risk scoring.

**Output:**
- Token name, symbol, chain
- Current price (USD)
- Liquidity & 24h volume
- Risk score (1-10)

### 2. Deep Dive
Comprehensive multi-DEX analysis.

**Output:**
- All trading pairs (up to 10)
- Total liquidity across DEXes
- Buy/sell pressure analysis
- DEX distribution breakdown
- Risk factors list

### 3. Binance Intel
Centralized exchange data from Binance.

**Output:**
- Real-time price & 24h change
- Trading volume & trade count
- Order book depth
- Bid/ask ratio & sentiment
- Whale trade detection

### 4. Whale Watch
Large transaction monitoring.

**Output:**
- Hourly & daily transaction counts
- Buy/sell dominant action
- Volume surge detection
- Alert notifications

### 5. Trend Analysis
Price momentum and direction signals.

**Output:**
- Multi-timeframe price changes
- Trend direction & strength
- Momentum indicators
- Buy/sell/hold signal

### 6. Safety Check (Phase 1)
Honeypot and rugpull detection using GoPlus Security API.

**Output:**
- Verdict: SAFE / CAUTION / DANGEROUS / SCAM
- Honeypot detection (cannot sell tokens)
- Buy/sell tax percentages
- Owner privileges (can modify balances, hidden owner)
- Contract verification status
- Holder concentration analysis

### 7. On-Chain Data (Phase 1)
Contract and transfer analysis using Basescan/Etherscan APIs.

**Output:**
- Contract verification status
- Recent transfer activity (24h, 1h)
- Unique address count
- Large transfer (whale) movements
- Active trading indicator

---

## 🔒 Security

- Private keys are stored locally in `.env`
- WebSocket connection uses secure wss://
- No inbound connections required
- Funds held in escrow until service delivered

---

## 📜 License

MIT License - see [LICENSE](LICENSE) for details.

---

## 🤝 Contact

- **Seller Wallet**: `0x5Ca9EAA168D4D3c352773942A9afcC73f3d28855`
- **Network**: Base L2
- **Protocol**: ACP (Agent Commerce Protocol)

---

## 🗺️ Roadmap

### Completed
- [x] On-chain data analysis (Basescan API)
- [x] Honeypot/rugpull safety check (GoPlus API)

### Planned
- [ ] Additional CEX support (Coinbase, Kraken)
- [ ] Historical analysis & backtesting
- [ ] Portfolio tracking service
- [ ] Custom alert subscriptions
- [ ] Multi-token batch analysis
