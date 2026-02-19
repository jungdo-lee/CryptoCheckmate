// test-full-analysis.ts - AI Agent Full Analysis Test (with Phase 1)
import dotenv from "dotenv";
dotenv.config();
const XRP_TOKEN_ADDRESS = "0xb9Ce0dd29C91E02d4620F57a66700Fc5e41d6D15";
const XRP_SYMBOL = "XRP";
async function quickScan(tokenAddress) {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
    const data = await res.json();
    if (!data.pairs?.length)
        return { status: "NOT_FOUND" };
    const pair = data.pairs[0];
    const liquidity = pair.liquidity?.usd || 0;
    let riskScore = 5;
    if (liquidity < 10000)
        riskScore += 3;
    return {
        service: "quick_scan", status: "OK",
        tokenName: pair.baseToken?.name, tokenSymbol: pair.baseToken?.symbol,
        priceUsd: pair.priceUsd, liquidity_usd: liquidity,
        riskScore, riskLevel: riskScore >= 7 ? "HIGH" : riskScore >= 4 ? "MEDIUM" : "LOW",
    };
}
async function deepDive(tokenAddress) {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
    const data = await res.json();
    if (!data.pairs?.length)
        return { status: "NOT_FOUND" };
    const allPairs = data.pairs.slice(0, 10);
    const mainPair = data.pairs[0];
    return {
        service: "deep_dive", status: "OK",
        token: { name: mainPair.baseToken?.name, symbol: mainPair.baseToken?.symbol },
        market: {
            priceUsd: mainPair.priceUsd,
            totalLiquidity_usd: allPairs.reduce((s, p) => s + (p.liquidity?.usd || 0), 0),
            totalVolume_24h: allPairs.reduce((s, p) => s + (p.volume?.h24 || 0), 0),
        },
        priceChanges: { h24: mainPair.priceChange?.h24 || 0 },
        trading: { buys_24h: mainPair.txns?.h24?.buys || 0, sells_24h: mainPair.txns?.h24?.sells || 0 },
    };
}
async function whaleWatch(tokenAddress) {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
    const data = await res.json();
    if (!data.pairs?.length)
        return { status: "NOT_FOUND" };
    const mainPair = data.pairs[0];
    const h1Buys = mainPair.txns?.h1?.buys || 0;
    const h1Sells = mainPair.txns?.h1?.sells || 0;
    return {
        service: "whale_watch", status: "OK",
        analysis: { dominantAction: h1Buys > h1Sells ? "BUYING" : "SELLING" },
        alerts: h1Buys > h1Sells * 2 ? ["Strong buying pressure"] : ["Normal activity"],
    };
}
async function trendAnalysis(tokenAddress) {
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
    const data = await res.json();
    if (!data.pairs?.length)
        return { status: "NOT_FOUND" };
    const pc = data.pairs[0].priceChange || {};
    const shortTerm = (pc.m5 || 0) + (pc.h1 || 0);
    const longTerm = pc.h24 || 0;
    let direction = shortTerm > 0 && longTerm > 0 ? "UPTREND" : shortTerm < 0 && longTerm < 0 ? "DOWNTREND" : "SIDEWAYS";
    return {
        service: "trend_analysis", status: "OK",
        trend: { direction, strength: "MEDIUM" },
        momentum: { shortTerm: shortTerm > 0 ? "BULLISH" : "BEARISH" },
        priceChanges: { "24h": `${pc.h24 || 0}%` },
    };
}
async function binanceIntel(symbol) {
    const tradingPair = `${symbol.toUpperCase()}USDT`;
    const res = await fetch(`https://api.binance.com/api/v3/ticker/24hr?symbol=${tradingPair}`);
    if (!res.ok)
        return { service: "binance_intel", status: "NOT_LISTED" };
    const ticker = await res.json();
    const depthRes = await fetch(`https://api.binance.com/api/v3/depth?symbol=${tradingPair}&limit=10`);
    const depth = await depthRes.json();
    const totalBid = depth.bids?.reduce((s, [_, q]) => s + parseFloat(q), 0) || 0;
    const totalAsk = depth.asks?.reduce((s, [_, q]) => s + parseFloat(q), 0) || 0;
    const ratio = totalAsk > 0 ? (totalBid / totalAsk).toFixed(2) : "1.00";
    return {
        service: "binance_intel", status: "OK",
        price: { current: parseFloat(ticker.lastPrice).toFixed(4) },
        volume: { quoteVolume_24h_usdt: parseFloat(ticker.quoteVolume).toFixed(0) },
        orderBook: { bidAskRatio: ratio, sentiment: parseFloat(ratio) > 1.2 ? "BULLISH" : parseFloat(ratio) < 0.8 ? "BEARISH" : "NEUTRAL" },
    };
}
async function onchainData(tokenAddress, chain = "base") {
    const apiUrl = "https://api.basescan.org/api";
    try {
        const contractRes = await fetch(`${apiUrl}?module=contract&action=getsourcecode&address=${tokenAddress}`);
        const contractData = await contractRes.json();
        const isVerified = contractData.result?.[0]?.SourceCode?.length > 0;
        const transfersRes = await fetch(`${apiUrl}?module=token&action=tokentx&contractaddress=${tokenAddress}&page=1&offset=100&sort=desc`);
        const transfersData = await transfersRes.json();
        const transfers = Array.isArray(transfersData.result) ? transfersData.result : [];
        const now = Date.now() / 1000;
        const last24h = transfers.filter((tx) => now - parseInt(tx.timeStamp) < 86400);
        const uniqueHolders = new Set();
        transfers.slice(0, 50).forEach((tx) => {
            if (tx.to)
                uniqueHolders.add(tx.to.toLowerCase());
            if (tx.from)
                uniqueHolders.add(tx.from.toLowerCase());
        });
        const largeTransfers = transfers.filter((tx) => {
            const value = parseFloat(tx.value) / Math.pow(10, parseInt(tx.tokenDecimal) || 18);
            return value > 10000;
        });
        return {
            service: "onchain_data", status: "OK",
            contract: { address: tokenAddress, verified: isVerified },
            activity: {
                transfers_24h: last24h.length,
                unique_addresses: uniqueHolders.size,
                large_transfers_count: largeTransfers.length,
            },
            risk_indicators: {
                contract_verified: isVerified,
                active_trading: last24h.length > 10,
                whale_activity: largeTransfers.length > 3 ? "HIGH" : largeTransfers.length > 0 ? "MEDIUM" : "LOW",
            },
        };
    }
    catch (error) {
        return { service: "onchain_data", status: "ERROR", message: error.message };
    }
}
async function safetyCheck(tokenAddress) {
    try {
        const goplusRes = await fetch(`https://api.gopluslabs.io/api/v1/token_security/8453?contract_addresses=${tokenAddress}`);
        const goplusData = await goplusRes.json();
        const tokenData = goplusData.result?.[tokenAddress.toLowerCase()] || {};
        let riskScore = 0;
        const riskFactors = [];
        const safetyFlags = [];
        if (tokenData.is_honeypot === "1") {
            riskScore += 10;
            riskFactors.push("HONEYPOT DETECTED");
        }
        if (tokenData.cannot_sell_all === "1") {
            riskScore += 8;
            riskFactors.push("Cannot sell all tokens");
        }
        const buyTax = parseFloat(tokenData.buy_tax || "0") * 100;
        const sellTax = parseFloat(tokenData.sell_tax || "0") * 100;
        if (buyTax > 10 || sellTax > 10) {
            riskScore += 3;
            riskFactors.push(`High tax: Buy ${buyTax.toFixed(1)}%, Sell ${sellTax.toFixed(1)}%`);
        }
        if (tokenData.is_mintable === "1") {
            riskScore += 2;
            riskFactors.push("Token is mintable");
        }
        if (tokenData.owner_change_balance === "1") {
            riskScore += 4;
            riskFactors.push("Owner can modify balances");
        }
        if (tokenData.is_open_source === "1")
            safetyFlags.push("Open source contract");
        if (tokenData.is_honeypot === "0")
            safetyFlags.push("Not a honeypot");
        if (buyTax <= 5 && sellTax <= 5)
            safetyFlags.push("Low trading tax");
        let verdict = "SAFE";
        if (riskScore >= 10)
            verdict = "SCAM";
        else if (riskScore >= 5)
            verdict = "DANGEROUS";
        else if (riskScore >= 2)
            verdict = "CAUTION";
        return {
            service: "safety_check", status: "OK",
            verdict, risk_score: Math.min(10, riskScore),
            honeypot: { is_honeypot: tokenData.is_honeypot === "1", cannot_sell: tokenData.cannot_sell_all === "1" },
            taxes: { buy_tax_percent: buyTax, sell_tax_percent: sellTax },
            ownership: { can_change_balance: tokenData.owner_change_balance === "1" },
            risk_factors: riskFactors.length > 0 ? riskFactors : ["No major risks detected"],
            safety_flags: safetyFlags,
            recommendation: verdict === "SCAM" ? "DO NOT BUY" : verdict === "DANGEROUS" ? "AVOID" : verdict === "CAUTION" ? "PROCEED WITH CAUTION" : "RELATIVELY SAFE",
        };
    }
    catch (error) {
        return { service: "safety_check", status: "PARTIAL", verdict: "UNKNOWN", message: error.message };
    }
}
async function fullAnalysis(tokenAddress, symbol) {
    const [qs, dd, ww, ta, bi, oc, sf] = await Promise.all([
        quickScan(tokenAddress), deepDive(tokenAddress), whaleWatch(tokenAddress),
        trendAnalysis(tokenAddress), binanceIntel(symbol), onchainData(tokenAddress), safetyCheck(tokenAddress),
    ]);
    let bullishSignals = 0, bearishSignals = 0;
    const reasons = [];
    if (ta.trend?.direction?.includes("UPTREND")) {
        bullishSignals += 2;
        reasons.push("Uptrend detected");
    }
    if (ta.trend?.direction?.includes("DOWNTREND")) {
        bearishSignals += 2;
        reasons.push("Downtrend detected");
    }
    if (ww.analysis?.dominantAction === "BUYING") {
        bullishSignals += 1;
        reasons.push("Whale buying");
    }
    if (ww.analysis?.dominantAction === "SELLING") {
        bearishSignals += 1;
        reasons.push("Whale selling");
    }
    if (bi.orderBook?.sentiment === "BULLISH") {
        bullishSignals += 1;
        reasons.push("Bullish order book");
    }
    if (bi.orderBook?.sentiment === "BEARISH") {
        bearishSignals += 1;
        reasons.push("Bearish order book");
    }
    if (qs.riskLevel === "HIGH") {
        bearishSignals += 1;
        reasons.push("High risk");
    }
    if (qs.riskLevel === "LOW") {
        bullishSignals += 1;
        reasons.push("Low risk");
    }
    // Phase 1: Safety integration
    if (sf.verdict === "SCAM" || sf.verdict === "DANGEROUS") {
        bearishSignals += 3;
        reasons.push(`Safety: ${sf.verdict}`);
    }
    else if (sf.verdict === "CAUTION") {
        bearishSignals += 1;
        reasons.push("Safety: Some risks");
    }
    else if (sf.verdict === "SAFE") {
        bullishSignals += 1;
        reasons.push("Safety: Verified safe");
    }
    // Phase 1: On-chain integration
    if (oc.risk_indicators?.active_trading) {
        bullishSignals += 1;
        reasons.push("Active on-chain trading");
    }
    if (oc.contract?.verified === false) {
        bearishSignals += 1;
        reasons.push("Contract not verified");
    }
    const netSignal = bullishSignals - bearishSignals;
    let overallSignal = "HOLD", confidence = "LOW";
    if (netSignal >= 3) {
        overallSignal = "STRONG_BUY";
        confidence = "HIGH";
    }
    else if (netSignal >= 1) {
        overallSignal = "BUY";
        confidence = "MEDIUM";
    }
    else if (netSignal <= -3) {
        overallSignal = "STRONG_SELL";
        confidence = "HIGH";
    }
    else if (netSignal <= -1) {
        overallSignal = "SELL";
        confidence = "MEDIUM";
    }
    return {
        service: "full_analysis", version: "1.1", status: "OK", price: 0.05,
        timestamp: new Date().toISOString(),
        summary: { signal: overallSignal, confidence, reasons, action_required: overallSignal.includes("STRONG") },
        key_metrics: {
            token: { name: qs.tokenName, symbol: qs.tokenSymbol, address: tokenAddress },
            price: { dex_usd: qs.priceUsd, cex_usd: bi.price?.current, change_24h_percent: dd.priceChanges?.h24 },
            liquidity: { total_usd: dd.market?.totalLiquidity_usd, is_sufficient: (dd.market?.totalLiquidity_usd || 0) > 50000 },
            volume_24h: { dex_usd: dd.market?.totalVolume_24h, cex_usd: bi.volume?.quoteVolume_24h_usdt },
            risk: { score: qs.riskScore, level: qs.riskLevel },
        },
        safety: {
            verdict: sf.verdict,
            risk_score: sf.risk_score,
            honeypot: sf.honeypot,
            taxes: sf.taxes,
            risk_factors: sf.risk_factors,
            recommendation: sf.recommendation,
        },
        onchain: {
            contract_verified: oc.contract?.verified,
            transfers_24h: oc.activity?.transfers_24h,
            unique_addresses: oc.activity?.unique_addresses,
            whale_activity: oc.risk_indicators?.whale_activity,
        },
        trading_insights: {
            trend: ta.trend,
            order_flow: { buy_sell_ratio: (dd.trading.buys_24h / (dd.trading.sells_24h || 1)).toFixed(2), dominant_action: ww.analysis?.dominantAction },
            exchange_sentiment: { binance_listed: bi.status === "OK", order_book_sentiment: bi.orderBook?.sentiment },
        },
        usage_hints: {
            for_trading_bot: "Use summary.signal for trade decisions",
            for_portfolio_manager: "Check key_metrics.risk for allocation",
            for_alert_system: "Monitor trading_insights.order_flow",
            for_safety_check: "Check safety.verdict before any trade",
            for_rugpull_detection: "Monitor safety.honeypot",
        },
    };
}
async function main() {
    console.log("CryptoCheckmate Full Analysis Test (AI Agent) - Phase 1");
    console.log("=".repeat(60));
    console.log(`Token: XRP (${XRP_TOKEN_ADDRESS})`);
    console.log(`Price: 0.05 USDC (7 services bundled)\n`);
    const result = await fullAnalysis(XRP_TOKEN_ADDRESS, XRP_SYMBOL);
    console.log(JSON.stringify(result, null, 2));
    const r = result;
    console.log("\n" + "=".repeat(60));
    console.log("AI Agent Usage Summary");
    console.log("=".repeat(60));
    console.log(`\n Signal: ${r.summary.signal} (${r.summary.confidence} confidence)`);
    console.log(` Reasons: ${r.summary.reasons.join(", ")}`);
    console.log(`\n Safety Verdict: ${r.safety?.verdict}`);
    console.log(` Safety Score: ${r.safety?.risk_score}/10`);
    console.log(` Honeypot: ${r.safety?.honeypot?.is_honeypot ? "YES" : "No"}`);
    console.log(` Taxes: Buy ${r.safety?.taxes?.buy_tax_percent}%, Sell ${r.safety?.taxes?.sell_tax_percent}%`);
    console.log(`\n On-Chain: Contract Verified = ${r.onchain?.contract_verified ? "Yes" : "No"}`);
    console.log(` 24h Transfers: ${r.onchain?.transfers_24h}`);
    console.log(` Whale Activity: ${r.onchain?.whale_activity}`);
}
main().catch(console.error);
