# CryptoCheckmate Service Schema

## ACP Registration Information

### Agent Information
| Field | Value |
|-------|-------|
| **Agent Name** | CryptoCheckmate |
| **Version** | 3.1 |
| **Seller Wallet** | `0x5Ca9EAA168D4D3c352773942A9afcC73f3d28855` |
| **Network** | Base L2 |

### Service Description
```
AI Verdict Engine for crypto tokens: Get instant SAFE/CAUTION/DANGER/SCAM verdicts with letter grades, honeypot detection, whale tracking, CEX momentum signals, social narrative analysis, technical trade blueprints, and full investment thesis — starting at $0.01 USDC.
```

---

## Services

| Service | Price | Required Input | Description |
|---------|-------|----------------|-------------|
| `instant_verdict` | $0.01 | `tokenAddress` | Quick AI verdict with grade and action |
| `honeypot_shield` | $0.01 | `tokenAddress` | Honeypot detection + approval safety |
| `market_momentum` | $0.05 | `symbol` | Binance CEX signals + support/resistance |
| `whale_radar` | $0.05 | `tokenAddress` | Whale accumulation/distribution tracker |
| `deep_verdict` | $0.30 | `tokenAddress` | Full investment thesis (combines all) |
| `portfolio_pulse` | $0.10 | `tokens[]` | Batch analysis (up to 10 tokens) |
| `contract_audit` | $0.08 | `tokenAddress` | Smart contract security audit |
| `narrative_scanner` | $0.08 | `tokenAddress` or `symbol` | Social narrative + sentiment analysis (LLM-free) |
| `trade_blueprint` | $0.15 | `symbol` | Technical trade plan with entry/exit levels (LLM-free) |
| `full_analysis` | $0.03 | `tokenAddress` | Legacy bundle (default, backward compat) |

---

## Input Schema (Requirement)

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "CryptoCheckmate v3.1 Service Request",
  "type": "object",
  "properties": {
    "service": {
      "type": "string",
      "enum": ["instant_verdict", "honeypot_shield", "market_momentum", "whale_radar", "deep_verdict", "portfolio_pulse", "contract_audit", "narrative_scanner", "trade_blueprint", "full_analysis"],
      "default": "full_analysis",
      "description": "Analysis service type"
    },
    "tokenAddress": {
      "type": "string",
      "pattern": "^0x[a-fA-F0-9]{40}$",
      "description": "Token contract address"
    },
    "token": {
      "type": "string",
      "description": "Alias for tokenAddress"
    },
    "tokenName": {
      "type": "string",
      "description": "Token name for DexScreener resolution (e.g. 'bitcoin')"
    },
    "symbol": {
      "type": "string",
      "description": "Token symbol (required for market_momentum, trade_blueprint; e.g. 'BTC')"
    },
    "tokens": {
      "type": "array",
      "items": { "type": "string", "pattern": "^0x[a-fA-F0-9]{40}$" },
      "maxItems": 10,
      "description": "Token address array (required for portfolio_pulse)"
    },
    "spenderAddress": {
      "type": "string",
      "pattern": "^0x[a-fA-F0-9]{40}$",
      "description": "Spender address for honeypot_shield approval check"
    },
    "chain": {
      "type": "string",
      "enum": ["ethereum", "bsc", "base", "arbitrum", "polygon"],
      "default": "base",
      "description": "Blockchain network"
    },
    "timeframe": {
      "type": "string",
      "default": "24h",
      "description": "Timeframe for market_momentum"
    },
    "interval": {
      "type": "string",
      "default": "1h",
      "description": "Candle interval for trade_blueprint (e.g. '1h', '4h', '1d')"
    },
    "portfolioRiskPct": {
      "type": "number",
      "default": 2,
      "description": "Portfolio risk percentage for trade_blueprint position sizing (default 2%)"
    }
  }
}
```

### Example Requests

**instant_verdict**
```json
{
  "service": "instant_verdict",
  "tokenAddress": "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b"
}
```

**market_momentum** (symbol required)
```json
{
  "service": "market_momentum",
  "symbol": "ETH"
}
```

**portfolio_pulse** (tokens array required)
```json
{
  "service": "portfolio_pulse",
  "tokens": [
    "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b",
    "0xb9Ce0dd29C91E02d4620F57a66700Fc5e41d6D15"
  ]
}
```

**narrative_scanner** (tokenAddress, tokenName, or symbol required)
```json
{
  "service": "narrative_scanner",
  "tokenAddress": "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b",
  "symbol": "VIRTUAL"
}
```

**trade_blueprint** (symbol required)
```json
{
  "service": "trade_blueprint",
  "symbol": "BTC"
}
```

**trade_blueprint** (with optional safety check and custom risk)
```json
{
  "service": "trade_blueprint",
  "symbol": "ETH",
  "tokenAddress": "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2",
  "interval": "4h",
  "portfolioRiskPct": 1.5
}
```

---

## Output Schema (Deliverable)

### instant_verdict Response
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
    "top10_holder_pct": 32.5,
    "locked_lp_pct": 85
  },
  "one_liner": "Contract verified, ownership renounced, LP locked (85%), healthy distribution. Looks safe.",
  "action": "FULL_SEND"
}
```

### narrative_scanner Response
```json
{
  "service": "narrative_scanner",
  "price": 0.08,
  "timestamp": "2026-02-19T10:00:00.000Z",
  "token": {
    "address": "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b",
    "name": "Virtual Protocol",
    "symbol": "VIRTUAL"
  },
  "narrative_score": 62,
  "verdict": {
    "narrative": "BUILDING",
    "sentiment": "POSITIVE"
  },
  "one_liner": "Steady growing interest with positive sentiment. Early narrative forming.",
  "signals": {
    "social_buzz": 45,
    "social_sentiment": 0.65,
    "news_intensity": 38,
    "community_growth": 52,
    "dev_activity": 71
  },
  "sentiment_analysis": {
    "ratio": 0.65,
    "positive": 12,
    "negative": 5,
    "neutral": 8,
    "total": 25,
    "keywords": {
      "strong_bull": 2,
      "bull": 6,
      "bear": 3,
      "strong_bear": 1
    }
  },
  "data_sources": {
    "coingecko": true,
    "cryptopanic": true,
    "reddit": true,
    "github": true
  }
}
```

#### Narrative Values
| Narrative | Score Range | Meaning |
|-----------|------------|---------|
| `HYPE` | ≥70, velocity≥3.0 | High social buzz + positive/neutral sentiment |
| `BUILDING` | ≥45 | Growing interest, early narrative forming |
| `QUIET` | ≥20 | Low activity, no strong direction |
| `FUD` | ≥70, velocity≥3.0 | High social buzz + negative sentiment |
| `DEAD` | <20 | Near-zero social activity |

#### Sentiment Values
| Sentiment | Ratio Range | Meaning |
|-----------|------------|---------|
| `EUPHORIC` | ≥0.80 | Overwhelmingly positive |
| `POSITIVE` | ≥0.60 | Mostly positive |
| `NEUTRAL` | ≥0.40 | Mixed signals |
| `NEGATIVE` | ≥0.20 | Mostly negative |
| `PANIC` | <0.20 | Overwhelmingly negative |

### trade_blueprint Response
```json
{
  "service": "trade_blueprint",
  "price": 0.15,
  "timestamp": "2026-02-19T10:00:00.000Z",
  "symbol": "BTCUSDT",
  "current_price": 97500.00,
  "tech_score": 68,
  "strategy": "SCALED_ENTRY",
  "one_liner": "Good setup — DCA in 3 tranches near support with tight risk management.",
  "plan": {
    "entry_zone": "95000.00 – 97500.00",
    "stop_loss": 93050.00,
    "targets": [99450.00, 101400.00, 104325.00],
    "position_size_pct": 2,
    "risk_reward": "2.5:1",
    "dca_tranches": [
      { "price": 97500.00, "allocation_pct": 40 },
      { "price": 96250.00, "allocation_pct": 35 },
      { "price": 95000.00, "allocation_pct": 25 }
    ]
  },
  "indicators": {
    "rsi_14": 55.3,
    "macd_signal": "BULLISH_CROSS",
    "bb_position": "MIDDLE",
    "ema200_trend": "ABOVE",
    "atr_14": 1950.00,
    "fear_greed": 62
  },
  "safety_verdict": "SAFE",
  "levels": {
    "support": 95000.00,
    "resistance": 99000.00
  }
}
```

#### Strategy Values
| Strategy | Tech Score | Meaning |
|----------|-----------|---------|
| `AGGRESSIVE_ENTRY` | ≥75 | All signals aligned, enter now |
| `SCALED_ENTRY` | ≥55 | Good setup, DCA in 3 tranches |
| `WAIT_FOR_DIP` | ≥40 | Set limit orders for better R:R |
| `TAKE_PROFIT` | <40, RSI>70 | Overbought, consider exits |
| `REDUCE_POSITION` | <40 | Weakening signals, reduce exposure |
| `STAY_AWAY` | N/A | Safety verdict failed (tokenAddress provided) |

### full_analysis Response
```json
{
  "service": "full_analysis",
  "version": "3.0",
  "status": "OK",
  "price": 0.03,
  "timestamp": "2026-02-19T10:00:00.000Z",
  "summary": {
    "signal": "BUY",
    "confidence": "HIGH",
    "reasons": ["Contract security verified", "Smart money accumulating"],
    "action_required": false
  },
  "key_metrics": {
    "token": { "name": "Virtual", "symbol": "VIRTUAL", "address": "0x..." },
    "price": { "dex_usd": "1.49", "change_24h_percent": 2.3 },
    "liquidity": { "total_usd": 415000, "is_sufficient": true },
    "risk": { "score": 10, "level": "SAFE" }
  },
  "safety": {
    "verdict": "SAFE",
    "honeypot": { "is_honeypot": false },
    "recommendation": "Favorable setup. Contract security verified. No major red flags."
  },
  "trading_insights": {
    "whale_activity": { "verdict": "ACCUMULATION", "net_flow": "INFLOW" },
    "market": null
  },
  "usage_hints": {
    "for_trading_bot": "Use summary.signal for trade decisions",
    "for_safety_check": "Check safety.verdict before any trade"
  }
}
```

---

## Error Response Schema

```json
{
  "service": "instant_verdict",
  "status": "ERROR",
  "error_code": "TOKEN_NOT_FOUND",
  "message": "Token not found on any DEX",
  "timestamp": "2026-02-19T10:00:00.000Z"
}
```

### Error Codes

| Code | Meaning |
|------|---------|
| `TOKEN_NOT_FOUND` | Token not found on any DEX |
| `API_TIMEOUT` | External API call timed out |
| `API_ERROR` | External API returned an error |
| `INVALID_INPUT` | Request validation failed |
| `EXECUTION_ERROR` | Service execution failed |
| `NOT_LISTED` | Token not listed on Binance (market_momentum, trade_blueprint) |

### Error Handling (Payment)

When a service returns an error, the seller **rejects** the job (instead of delivering), triggering an automatic refund to the buyer via ACP escrow. Buyers are never charged for failed analyses.

---

## Validation Rules

| Field | Rule | Error |
|-------|------|-------|
| `tokenAddress` / `token` | `0x` + 40 hex chars | Invalid token address format |
| `service` | Must be valid v3.1 service | Unsupported service |
| `chain` | Must be supported chain | Unsupported chain |
| `market_momentum` | `symbol` required | CEX lookups need symbol |
| `trade_blueprint` | `symbol` required | Binance candle data needs CEX symbol |
| `narrative_scanner` | `tokenAddress`, `tokenName`, or `symbol` required | Needs at least one token identifier |
| `portfolio_pulse` | `tokens[]` required, non-empty | Requires tokens array |
| Token-based services | At least one of `tokenAddress`, `token`, `tokenName` | Requires token identifier |
| All requests | No `<script>`, `javascript:`, `eval()`, `exec()` | Suspicious content rejected |

---

## Data Sources

| Service | APIs Used |
|---------|-----------|
| `instant_verdict` | DexScreener, GoPlusLabs |
| `honeypot_shield` | GoPlusLabs, DexScreener |
| `market_momentum` | Binance (ticker, depth, klines, aggTrades) |
| `whale_radar` | Etherscan/Basescan, DexScreener |
| `deep_verdict` | DexScreener, GoPlusLabs, Binance |
| `portfolio_pulse` | DexScreener, GoPlusLabs (batch) |
| `contract_audit` | GoPlusLabs, DexScreener, Virtuals whitelist |
| `narrative_scanner` | CoinGecko, CryptoPanic, Reddit, GitHub |
| `trade_blueprint` | Binance (klines), Alternative.me (Fear&Greed), DexScreener (optional safety) |
| `full_analysis` | DexScreener, GoPlusLabs, Etherscan |

---

## Integration Example

```typescript
// Buyer Integration
const jobId = await acpClient.initiateJob(
  "0x5Ca9EAA168D4D3c352773942A9afcC73f3d28855",
  JSON.stringify({
    service: "instant_verdict",
    tokenAddress: "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b"
  }),
  new FareAmount(0.01, usdcFare)
);
```
