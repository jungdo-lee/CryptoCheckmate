# CryptoCheckmate Service Schema

## ACP Registration Information

### Agent Information
| Field | Value |
|-------|-------|
| **Agent Name** | CryptoCheckmate |
| **Version** | 3.0 |
| **Seller Wallet** | `0x5Ca9EAA168D4D3c352773942A9afcC73f3d28855` |
| **Network** | Base L2 |

### Service Description
```
AI Verdict Engine for crypto tokens: Get instant SAFE/CAUTION/DANGER/SCAM verdicts with letter grades, honeypot detection, whale tracking, CEX momentum signals, and full investment thesis — starting at $0.01 USDC.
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
| `full_analysis` | $0.03 | `tokenAddress` | Legacy bundle (default, backward compat) |

---

## Input Schema (Requirement)

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "CryptoCheckmate v3.0 Service Request",
  "type": "object",
  "properties": {
    "service": {
      "type": "string",
      "enum": ["instant_verdict", "honeypot_shield", "market_momentum", "whale_radar", "deep_verdict", "portfolio_pulse", "contract_audit", "full_analysis"],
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
      "description": "Token symbol (required for market_momentum, e.g. 'BTC')"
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
| `NOT_LISTED` | Token not listed on Binance (market_momentum) |

---

## Validation Rules

| Field | Rule | Error |
|-------|------|-------|
| `tokenAddress` / `token` | `0x` + 40 hex chars | Invalid token address format |
| `service` | Must be valid v3.0 service | Unsupported service |
| `chain` | Must be supported chain | Unsupported chain |
| `market_momentum` | `symbol` required | CEX lookups need symbol |
| `portfolio_pulse` | `tokens[]` required, non-empty | Requires tokens array |
| Token-based services | At least one of `tokenAddress`, `token`, `tokenName` | Requires token identifier |
| All requests | No `<script>`, `javascript:`, `eval()`, `exec()` | Suspicious content rejected |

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
