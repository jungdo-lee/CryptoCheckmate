# CryptoCheckmate Service Schema

## ACP Registration Information

### Agent Information
| Field | Value |
|-------|-------|
| **Agent Name** | CryptoCheckmate |
| **Version** | 2.0 |
| **Seller Wallet** | `0x5Ca9EAA168D4D3c352773942A9afcC73f3d28855` |
| **Network** | Base L2 |
| **Price** | 0.05 USDC |

### Service Description
```
AI-native crypto intelligence API: Get instant BUY/SELL/HOLD signals with risk scores, honeypot/rugpull detection, whale alerts, and multi-exchange analysis in a single 0.05 USDC call.
```

---

## Job Offering Data Schema

### Input Schema (Requirement)

```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "CryptoCheckmate Service Request",
  "type": "object",
  "required": ["tokenAddress"],
  "properties": {
    "service": {
      "type": "string",
      "enum": ["full_analysis", "quick_scan", "deep_dive", "binance_intel", "whale_watch", "trend_analysis", "onchain_data", "safety_check"],
      "default": "full_analysis",
      "description": "Analysis service type"
    },
    "tokenAddress": {
      "type": "string",
      "pattern": "^0x[a-fA-F0-9]{40}$",
      "description": "Token contract address (Ethereum format)"
    },
    "symbol": {
      "type": "string",
      "description": "Token symbol (optional, for Binance lookup)"
    }
  }
}
```

### Example Request
```json
{
  "service": "full_analysis",
  "tokenAddress": "0xb9Ce0dd29C91E02d4620F57a66700Fc5e41d6D15",
  "symbol": "XRP"
}
```

---

## Output Schema (Deliverable)

### Full Analysis Response
```json
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "title": "CryptoCheckmate Full Analysis Response",
  "type": "object",
  "required": ["service", "status", "summary", "key_metrics"],
  "properties": {
    "service": { "type": "string", "const": "full_analysis" },
    "version": { "type": "string" },
    "status": { "type": "string", "enum": ["OK", "ERROR", "REJECTED"] },
    "price": { "type": "number" },
    "timestamp": { "type": "string", "format": "date-time" },

    "summary": {
      "type": "object",
      "properties": {
        "signal": { "type": "string", "enum": ["STRONG_BUY", "BUY", "HOLD", "SELL", "STRONG_SELL"] },
        "confidence": { "type": "string", "enum": ["HIGH", "MEDIUM", "LOW"] },
        "reasons": { "type": "array", "items": { "type": "string" } },
        "action_required": { "type": "boolean" }
      }
    },

    "key_metrics": {
      "type": "object",
      "properties": {
        "token": {
          "type": "object",
          "properties": {
            "name": { "type": "string" },
            "symbol": { "type": "string" },
            "address": { "type": "string" }
          }
        },
        "price": {
          "type": "object",
          "properties": {
            "dex_usd": { "type": "string" },
            "cex_usd": { "type": ["string", "null"] },
            "change_24h_percent": { "type": "number" }
          }
        },
        "liquidity": {
          "type": "object",
          "properties": {
            "total_usd": { "type": "number" },
            "is_sufficient": { "type": "boolean" }
          }
        },
        "risk": {
          "type": "object",
          "properties": {
            "score": { "type": "integer", "minimum": 1, "maximum": 10 },
            "level": { "type": "string", "enum": ["LOW", "MEDIUM", "HIGH"] }
          }
        }
      }
    },

    "safety": {
      "type": "object",
      "properties": {
        "verdict": { "type": "string", "enum": ["SAFE", "CAUTION", "DANGEROUS", "SCAM"] },
        "risk_score": { "type": "integer" },
        "honeypot": {
          "type": "object",
          "properties": {
            "is_honeypot": { "type": "boolean" },
            "cannot_sell": { "type": "boolean" }
          }
        },
        "taxes": {
          "type": "object",
          "properties": {
            "buy_tax_percent": { "type": "number" },
            "sell_tax_percent": { "type": "number" }
          }
        }
      }
    },

    "trading_insights": {
      "type": "object",
      "properties": {
        "trend": {
          "type": "object",
          "properties": {
            "direction": { "type": "string" },
            "strength": { "type": "string" }
          }
        },
        "order_flow": {
          "type": "object",
          "properties": {
            "buy_sell_ratio": { "type": "string" },
            "dominant_action": { "type": "string" }
          }
        }
      }
    }
  }
}
```

### Example Response
```json
{
  "service": "full_analysis",
  "version": "2.0",
  "status": "OK",
  "price": 0.05,
  "timestamp": "2026-02-17T22:00:00.000Z",

  "summary": {
    "signal": "STRONG_BUY",
    "confidence": "HIGH",
    "reasons": ["Uptrend detected", "Whale buying", "Safety: Verified safe"],
    "action_required": true
  },

  "key_metrics": {
    "token": {
      "name": "XRP",
      "symbol": "XRP",
      "address": "0xb9Ce0dd29C91E02d4620F57a66700Fc5e41d6D15"
    },
    "price": {
      "dex_usd": "1.49",
      "cex_usd": "1.48",
      "change_24h_percent": 0.55
    },
    "liquidity": {
      "total_usd": 415001,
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
    }
  },

  "trading_insights": {
    "trend": {
      "direction": "UPTREND",
      "strength": "MEDIUM"
    },
    "order_flow": {
      "buy_sell_ratio": "1.44",
      "dominant_action": "BUYING"
    }
  }
}
```

---

## Error Response Schema

### Rejected Request
```json
{
  "status": "REJECTED",
  "error": "Invalid tokenAddress format. Must be a valid Ethereum address.",
  "timestamp": "2026-02-17T22:00:00.000Z"
}
```

### Service Error
```json
{
  "status": "ERROR",
  "message": "Service execution failed",
  "timestamp": "2026-02-17T22:00:00.000Z"
}
```

---

## Validation Rules

| Field | Rule | Error Message |
|-------|------|---------------|
| tokenAddress | Required | "Missing tokenAddress" |
| tokenAddress | Format: `0x` + 40 hex chars | "Invalid tokenAddress format" |
| service | Must be valid service type | "Invalid service" |
| Request | No script/eval/exec tags | "Suspicious content rejected" |

---

## Available Services

| Service | Description | Included Data |
|---------|-------------|---------------|
| `full_analysis` | Complete 7-service bundle (default) | All below |
| `quick_scan` | Basic token metrics | Price, liquidity, risk score |
| `deep_dive` | Multi-DEX analysis | All pairs, volume, buy pressure |
| `binance_intel` | CEX data | Order book, sentiment |
| `whale_watch` | Large transaction alerts | Surge detection |
| `trend_analysis` | Price momentum | Direction, strength |
| `onchain_data` | Contract analysis | Verification, transfers |
| `safety_check` | Honeypot detection | Taxes, owner privileges |

---

## Integration Example

```typescript
// Buyer Integration
const jobId = await acpClient.initiateJob(
  "0x5Ca9EAA168D4D3c352773942A9afcC73f3d28855",
  JSON.stringify({
    service: "full_analysis",
    tokenAddress: "0xTokenAddress...",
    symbol: "TOKEN"
  }),
  new FareAmount(0.05, usdcFare)
);
```
