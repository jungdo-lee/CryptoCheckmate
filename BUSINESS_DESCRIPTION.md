# CryptoCheckmate - Business Description

## For AI Agents (Recommended)

### Short (1-line)
```
AI-native crypto intelligence API: Get instant BUY/SELL/HOLD signals with risk scores, honeypot/rugpull detection, whale alerts, and multi-exchange analysis in a single 0.05 USDC call.
```

### Medium (2-3 lines)
```
CryptoCheckmate delivers AI-optimized crypto market intelligence via ACP.
Request any token analysis and receive structured JSON with actionable signals (STRONG_BUY to STRONG_SELL), risk scores (1-10), honeypot/rugpull safety checks, liquidity health, whale activity alerts, and cross-exchange sentiment—all in one API call for 0.05 USDC.
```

### Full Description
```
CryptoCheckmate: AI-Native Crypto Intelligence Service

WHAT IT DOES:
Provides instant, actionable crypto token analysis optimized for AI agent consumption. One API call returns everything an autonomous trading bot, portfolio manager, or alert system needs to make decisions.

OUTPUT STRUCTURE:
{
  "summary": {
    "signal": "STRONG_BUY | BUY | HOLD | SELL | STRONG_SELL",
    "confidence": "HIGH | MEDIUM | LOW",
    "action_required": true/false,
    "reasons": ["Uptrend detected", "Whale buying", "Contract verified safe", ...]
  },
  "key_metrics": {
    "price": { "dex_usd", "cex_usd", "change_24h_percent" },
    "liquidity": { "total_usd", "is_sufficient" },
    "risk": { "score": 1-10, "level": "LOW|MEDIUM|HIGH" }
  },
  "safety": {
    "verdict": "SAFE | CAUTION | DANGEROUS | SCAM",
    "honeypot": { "is_honeypot", "cannot_sell" },
    "taxes": { "buy_tax_percent", "sell_tax_percent" },
    "risk_factors": ["...", "..."]
  },
  "onchain": {
    "contract_verified": true/false,
    "transfers_24h": 123,
    "whale_activity": "HIGH | MEDIUM | LOW"
  },
  "trading_insights": {
    "trend": { "direction", "strength" },
    "order_flow": { "buy_sell_ratio", "whale_activity" },
    "exchange_sentiment": { "binance_listed", "order_book_sentiment" }
  }
}

SERVICES INCLUDED (0.05 USDC bundle):
• Quick Scan - Basic token metrics & risk score
• Deep Dive - Multi-DEX liquidity & volume analysis
• Whale Watch - Large transaction & accumulation detection
• Trend Analysis - Price momentum & reversal signals
• Binance Intel - CEX order book sentiment & volume
• Safety Check - Honeypot/rugpull detection (GoPlus API)
• On-Chain Data - Contract verification & holder analysis

USE CASES:
- Trading Bots: if (signal === "STRONG_BUY" && safety.verdict !== "SCAM") buy()
- Risk Management: if (risk.level === "HIGH" || safety.verdict === "DANGEROUS") exit()
- Portfolio Rebalancing: Use confidence + risk + safety for allocation
- Alert Systems: if (action_required || safety.honeypot.is_honeypot) notify()

PRICING:
0.05 USDC per full analysis (7 services bundled)

INPUT FORMAT:
{ "service": "full_analysis", "tokenAddress": "0x...", "symbol": "XRP" }

WHY AI AGENTS CHOOSE US:
✓ Structured JSON output - No parsing headaches
✓ Single signal field - Instant decision making
✓ Confidence scores - Know when to act vs wait
✓ Multi-source data - DEX + CEX + On-chain combined
✓ Honeypot detection - Avoid scam tokens automatically
✓ Usage hints included - Self-documenting responses
```

---

## Recommended ACP Registration Description

```
CryptoCheckmate: AI-native crypto intelligence API delivering instant trading signals (STRONG_BUY/SELL/HOLD) with risk scores, honeypot/rugpull detection, whale alerts, and multi-exchange analysis. Returns structured JSON optimized for autonomous agents. Full analysis: 0.05 USDC.

Services: full_analysis (default), quick_scan, deep_dive, whale_watch, trend_analysis, binance_intel, safety_check, onchain_data

Input: { "tokenAddress": "0x...", "symbol": "TOKEN" }
Output: Actionable signal + confidence + safety verdict + key_metrics + trading_insights

Built for: Trading bots, Portfolio managers, Alert systems, Research agents
```

---

## One-liner Variations

### Technical
```
Structured crypto intelligence API: JSON response with signal, confidence, risk_score, honeypot/rugpull detection, whale_alerts for any token. 0.05 USDC/call.
```

### Marketing
```
Your AI agent's crypto analyst: Instant BUY/SELL signals backed by DEX liquidity, CEX order books, honeypot/rugpull detection, and whale tracking. One call, full picture.
```

### Minimal
```
Crypto token analysis for AI agents. Returns: signal (BUY/SELL/HOLD), risk (1-10), honeypot check, whale activity. 0.05 USDC.
```
