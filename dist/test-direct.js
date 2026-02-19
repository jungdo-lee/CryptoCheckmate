// test-direct.ts - CryptoCheckmate 서비스 직접 테스트 (ACP 없이)
import dotenv from "dotenv";
dotenv.config();
// XRP 정보
const XRP_TOKEN_ADDRESS = "0xb9Ce0dd29C91E02d4620F57a66700Fc5e41d6D15"; // Cronos XRP
const XRP_SYMBOL = "XRP";
// ============================================
// 1. Quick Scan
// ============================================
async function quickScan(tokenAddress) {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
    const data = await res.json();
    if (!data.pairs || data.pairs.length === 0) {
        return { status: "NOT_FOUND", message: "No trading pairs found" };
    }
    const pair = data.pairs[0];
    const liquidity = pair.liquidity?.usd || 0;
    const volume24h = pair.volume?.h24 || 0;
    let riskScore = 5;
    if (liquidity < 10000)
        riskScore += 3;
    if (volume24h < 1000)
        riskScore += 2;
    riskScore = Math.min(10, Math.max(1, riskScore));
    return {
        service: "quick_scan",
        status: "OK",
        tokenName: pair.baseToken?.name,
        tokenSymbol: pair.baseToken?.symbol,
        chain: pair.chainId,
        priceUsd: pair.priceUsd,
        liquidity_usd: liquidity,
        volume_24h: volume24h,
        riskScore,
        riskLevel: riskScore >= 7 ? "HIGH" : riskScore >= 4 ? "MEDIUM" : "LOW",
    };
}
// ============================================
// 2. Deep Dive
// ============================================
async function deepDive(tokenAddress) {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
    const data = await res.json();
    if (!data.pairs || data.pairs.length === 0) {
        return { status: "NOT_FOUND" };
    }
    const allPairs = data.pairs.slice(0, 10);
    const mainPair = data.pairs[0];
    const totalLiquidity = allPairs.reduce((sum, p) => sum + (p.liquidity?.usd || 0), 0);
    const totalVolume = allPairs.reduce((sum, p) => sum + (p.volume?.h24 || 0), 0);
    const txns = mainPair.txns || {};
    const buys24h = txns.h24?.buys || 0;
    const sells24h = txns.h24?.sells || 0;
    return {
        service: "deep_dive",
        status: "OK",
        token: { name: mainPair.baseToken?.name, symbol: mainPair.baseToken?.symbol },
        market: {
            priceUsd: mainPair.priceUsd,
            totalLiquidity_usd: totalLiquidity,
            totalVolume_24h: totalVolume,
            pairCount: allPairs.length,
        },
        priceChanges: {
            m5: mainPair.priceChange?.m5 || 0,
            h1: mainPair.priceChange?.h1 || 0,
            h24: mainPair.priceChange?.h24 || 0,
        },
        trading: { buys_24h: buys24h, sells_24h: sells24h },
    };
}
// ============================================
// 3. Binance Intel
// ============================================
async function binanceIntel(symbol) {
    const tradingPair = `${symbol.toUpperCase()}USDT`;
    const tickerRes = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${tradingPair}`);
    if (!tickerRes.ok) {
        return { service: "binance_intel", status: "NOT_LISTED", symbol };
    }
    const ticker = await tickerRes.json();
    const depthRes = await fetch(`https://api.binance.com/api/v3/depth?symbol=${tradingPair}&limit=10`);
    const depth = await depthRes.json();
    const totalBid = depth.bids?.reduce((s, [_, q]) => s + parseFloat(q), 0) || 0;
    const totalAsk = depth.asks?.reduce((s, [_, q]) => s + parseFloat(q), 0) || 0;
    const ratio = totalAsk > 0 ? (totalBid / totalAsk).toFixed(2) : "N/A";
    return {
        service: "binance_intel",
        status: "OK",
        symbol: tradingPair,
        price: {
            current: parseFloat(ticker.lastPrice).toFixed(4),
            change_24h: ticker.priceChangePercent + "%",
        },
        volume: {
            volume_24h: parseFloat(ticker.volume).toFixed(0),
            quoteVolume_usdt: parseFloat(ticker.quoteVolume).toFixed(0),
        },
        orderBook: {
            bidVolume: totalBid.toFixed(0),
            askVolume: totalAsk.toFixed(0),
            bidAskRatio: ratio,
            sentiment: parseFloat(ratio) > 1.2 ? "BULLISH" : parseFloat(ratio) < 0.8 ? "BEARISH" : "NEUTRAL",
        },
    };
}
// ============================================
// 4. Whale Watch
// ============================================
async function whaleWatch(tokenAddress) {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
    const data = await res.json();
    if (!data.pairs || data.pairs.length === 0) {
        return { status: "NOT_FOUND" };
    }
    const mainPair = data.pairs[0];
    const txns = mainPair.txns || {};
    const h1Buys = txns.h1?.buys || 0;
    const h1Sells = txns.h1?.sells || 0;
    const h24Buys = txns.h24?.buys || 0;
    const h24Sells = txns.h24?.sells || 0;
    const avgTxnRate = (h24Buys + h24Sells) / 24;
    const currentRate = h1Buys + h1Sells;
    const surge = avgTxnRate > 0 ? (currentRate / avgTxnRate).toFixed(2) : "N/A";
    const alerts = [];
    if (parseFloat(surge) > 3)
        alerts.push("🚨 Transaction surge (>3x)");
    if (h1Sells > h1Buys * 2)
        alerts.push("⚠️ Heavy selling pressure");
    if (h1Buys > h1Sells * 2)
        alerts.push("📈 Strong buying pressure");
    return {
        service: "whale_watch",
        status: "OK",
        token: { name: mainPair.baseToken?.name, price: mainPair.priceUsd },
        activity: {
            h1: { buys: h1Buys, sells: h1Sells },
            h24: { buys: h24Buys, sells: h24Sells },
        },
        analysis: {
            surgeMultiplier: surge,
            dominantAction: h1Buys > h1Sells ? "BUYING" : "SELLING",
        },
        alerts: alerts.length > 0 ? alerts : ["✅ Normal activity"],
    };
}
// ============================================
// 5. Trend Analysis
// ============================================
async function trendAnalysis(tokenAddress) {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
    const data = await res.json();
    if (!data.pairs || data.pairs.length === 0) {
        return { status: "NOT_FOUND" };
    }
    const mainPair = data.pairs[0];
    const pc = mainPair.priceChange || {};
    const shortTerm = (pc.m5 || 0) + (pc.h1 || 0);
    const longTerm = pc.h24 || 0;
    let direction;
    if (shortTerm > 0 && longTerm > 0)
        direction = "UPTREND";
    else if (shortTerm < 0 && longTerm < 0)
        direction = "DOWNTREND";
    else if (shortTerm > 0 && longTerm < 0)
        direction = "REVERSAL_UP";
    else if (shortTerm < 0 && longTerm > 0)
        direction = "REVERSAL_DOWN";
    else
        direction = "SIDEWAYS";
    return {
        service: "trend_analysis",
        status: "OK",
        token: { name: mainPair.baseToken?.name, price: mainPair.priceUsd },
        priceChanges: {
            "5m": `${pc.m5 || 0}%`,
            "1h": `${pc.h1 || 0}%`,
            "24h": `${pc.h24 || 0}%`,
        },
        trend: {
            direction,
            signal: direction === "UPTREND" ? "🟢 BUY" : direction === "DOWNTREND" ? "🔴 SELL" : "⚪ HOLD",
        },
    };
}
// ============================================
// Main Test Runner
// ============================================
async function main() {
    console.log("🧪 CryptoCheckmate 서비스 테스트 (XRP)");
    console.log("=".repeat(50));
    console.log("\n📊 1. Quick Scan");
    console.log("-".repeat(40));
    const qs = await quickScan(XRP_TOKEN_ADDRESS);
    console.log(JSON.stringify(qs, null, 2));
    console.log("\n📊 2. Deep Dive");
    console.log("-".repeat(40));
    const dd = await deepDive(XRP_TOKEN_ADDRESS);
    console.log(JSON.stringify(dd, null, 2));
    console.log("\n📊 3. Binance Intel");
    console.log("-".repeat(40));
    const bi = await binanceIntel(XRP_SYMBOL);
    console.log(JSON.stringify(bi, null, 2));
    console.log("\n📊 4. Whale Watch");
    console.log("-".repeat(40));
    const ww = await whaleWatch(XRP_TOKEN_ADDRESS);
    console.log(JSON.stringify(ww, null, 2));
    console.log("\n📊 5. Trend Analysis");
    console.log("-".repeat(40));
    const ta = await trendAnalysis(XRP_TOKEN_ADDRESS);
    console.log(JSON.stringify(ta, null, 2));
    console.log("\n" + "=".repeat(50));
    console.log("✅ 모든 서비스 테스트 완료!");
}
main().catch(console.error);
