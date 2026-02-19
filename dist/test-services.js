// test-services.ts - CryptoCheckmate Verdict Engine v3.0 Local Test
// Tests all 7 services directly without ACP overhead
import dotenv from "dotenv";
dotenv.config();
// Test token: VIRTUAL on Base
const TEST_TOKEN = "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b";
const TEST_SYMBOL = "VIRTUAL";
// API Endpoints
const DEXSCREENER_API = "https://api.dexscreener.com/latest/dex";
const BINANCE_API = "https://api.binance.com/api/v3";
const GOPLUS_API = "https://api.gopluslabs.io/api/v1";
// ============================================================
// SERVICE IMPLEMENTATIONS (copied from seller.ts for local test)
// ============================================================
// 1. Quick Scan - Basic token info
async function quickScan(tokenAddress) {
    const res = await fetch(`${DEXSCREENER_API}/tokens/${tokenAddress}`);
    const data = await res.json();
    const pair = data.pairs?.[0];
    if (!pair)
        return { status: "ERROR", message: "Token not found" };
    return {
        status: "OK",
        token: pair.baseToken?.symbol,
        price: pair.priceUsd,
        change24h: pair.priceChange?.h24,
        volume24h: pair.volume?.h24,
        liquidity: pair.liquidity?.usd,
        fdv: pair.fdv,
        chain: pair.chainId,
        dex: pair.dexId,
    };
}
// 2. Honeypot Shield - Combined honeypot + approval check
async function honeypotShield(tokenAddress) {
    const res = await fetch(`${GOPLUS_API}/token_security/base?contract_addresses=${tokenAddress}`);
    const data = await res.json();
    const info = data.result?.[tokenAddress.toLowerCase()];
    if (!info)
        return { status: "ERROR", message: "Token not found in GoPlus" };
    const isHoneypot = info.is_honeypot === "1";
    const sellTax = parseFloat(info.sell_tax || "0") * 100;
    const buyTax = parseFloat(info.buy_tax || "0") * 100;
    const canSell = info.cannot_sell_all !== "1";
    let verdict = "SAFE";
    if (isHoneypot)
        verdict = "SCAM";
    else if (sellTax > 10 || !canSell)
        verdict = "DANGER";
    else if (sellTax > 5 || buyTax > 5)
        verdict = "CAUTION";
    return {
        status: "OK",
        verdict,
        honeypot: isHoneypot,
        sellTax: `${sellTax.toFixed(1)}%`,
        buyTax: `${buyTax.toFixed(1)}%`,
        canSellAll: canSell,
        ownerCanChangeBalance: info.owner_change_balance === "1",
        hiddenOwner: info.hidden_owner === "1",
        action: isHoneypot ? "RUN" : sellTax > 10 ? "AVOID" : sellTax > 5 ? "LIMIT_EXPOSURE" : "FULL_SEND",
    };
}
// 3. Market Momentum - CEX signals + levels
async function marketMomentum(symbol) {
    try {
        const [tickerRes, depthRes, klineRes] = await Promise.all([
            fetch(`${BINANCE_API}/ticker/24hr?symbol=${symbol}USDT`),
            fetch(`${BINANCE_API}/depth?symbol=${symbol}USDT&limit=20`),
            fetch(`${BINANCE_API}/klines?symbol=${symbol}USDT&interval=1h&limit=24`),
        ]);
        const ticker = await tickerRes.json();
        const depth = await depthRes.json();
        const klines = await klineRes.json();
        if (ticker.code) {
            return { status: "NOT_LISTED", message: `${symbol} not on Binance` };
        }
        // Calculate order book imbalance
        const bidVolume = depth.bids?.slice(0, 10).reduce((sum, [_, qty]) => sum + parseFloat(qty), 0) || 0;
        const askVolume = depth.asks?.slice(0, 10).reduce((sum, [_, qty]) => sum + parseFloat(qty), 0) || 0;
        const imbalance = ((bidVolume - askVolume) / (bidVolume + askVolume)) * 100;
        // Determine signal
        let signal = "NEUTRAL";
        if (imbalance > 30)
            signal = "STRONG_LONG";
        else if (imbalance > 10)
            signal = "LONG";
        else if (imbalance < -30)
            signal = "STRONG_SHORT";
        else if (imbalance < -10)
            signal = "SHORT";
        // Calculate levels from recent klines
        const closes = klines.map((k) => parseFloat(k[4]));
        const high24h = Math.max(...closes);
        const low24h = Math.min(...closes);
        const currentPrice = parseFloat(ticker.lastPrice);
        return {
            status: "OK",
            symbol,
            price: currentPrice,
            change24h: `${parseFloat(ticker.priceChangePercent).toFixed(2)}%`,
            volume24h: parseFloat(ticker.volume),
            signal,
            orderBookImbalance: `${imbalance.toFixed(1)}%`,
            levels: {
                resistance: high24h,
                support: low24h,
                entry: currentPrice * 0.98,
                stopLoss: low24h * 0.95,
                takeProfit: high24h * 1.05,
            },
        };
    }
    catch (err) {
        return { status: "ERROR", message: err.message };
    }
}
// 4. Whale Radar - Whale activity tracker
async function whaleRadar(tokenAddress) {
    const res = await fetch(`${DEXSCREENER_API}/tokens/${tokenAddress}`);
    const data = await res.json();
    const pairs = data.pairs?.slice(0, 3) || [];
    if (pairs.length === 0)
        return { status: "ERROR", message: "Token not found" };
    // Aggregate data from top pairs
    const totalBuys = pairs.reduce((sum, p) => sum + (p.txns?.h24?.buys || 0), 0);
    const totalSells = pairs.reduce((sum, p) => sum + (p.txns?.h24?.sells || 0), 0);
    const totalVolume = pairs.reduce((sum, p) => sum + (p.volume?.h24 || 0), 0);
    const netFlow = totalBuys - totalSells;
    const flowRatio = totalBuys / (totalSells || 1);
    let pattern = "NEUTRAL";
    if (flowRatio > 1.5)
        pattern = "ACCUMULATION";
    else if (flowRatio < 0.67)
        pattern = "DISTRIBUTION";
    return {
        status: "OK",
        token: pairs[0]?.baseToken?.symbol,
        pattern,
        netFlow: netFlow > 0 ? `+${netFlow}` : `${netFlow}`,
        buyCount24h: totalBuys,
        sellCount24h: totalSells,
        volume24h: totalVolume,
        flowRatio: flowRatio.toFixed(2),
        action: pattern === "ACCUMULATION" ? "FOLLOW_WHALES" : pattern === "DISTRIBUTION" ? "EXIT_WITH_WHALES" : "WATCH",
    };
}
// 5. Instant Verdict - Quick AI verdict + action
async function instantVerdict(tokenAddress) {
    const [scanRes, shieldRes] = await Promise.all([
        quickScan(tokenAddress),
        honeypotShield(tokenAddress),
    ]);
    if (scanRes.status !== "OK")
        return scanRes;
    const change = parseFloat(scanRes.change24h || "0");
    const liquidity = parseFloat(scanRes.liquidity || "0");
    const shield = shieldRes;
    // Calculate grade
    let grade = "C";
    let score = 50;
    if (shield.honeypot) {
        grade = "F";
        score = 0;
    }
    else if (shield.verdict === "DANGER") {
        grade = "D";
        score = 30;
    }
    else if (liquidity > 1000000) {
        score += 20;
    }
    else if (liquidity > 100000) {
        score += 10;
    }
    if (change > 50)
        score += 15;
    else if (change > 20)
        score += 10;
    else if (change < -20)
        score -= 10;
    if (score >= 80)
        grade = "A+";
    else if (score >= 70)
        grade = "A";
    else if (score >= 60)
        grade = "B";
    else if (score >= 40)
        grade = "C";
    else if (score >= 20)
        grade = "D";
    else
        grade = "F";
    const verdict = shield.honeypot ? "SCAM" : shield.verdict === "DANGER" ? "DANGER" : liquidity < 50000 ? "CAUTION" : "SAFE";
    const action = shield.honeypot ? "RUN" : shield.verdict === "DANGER" ? "AVOID" : liquidity < 50000 ? "LIMIT_EXPOSURE" : "FULL_SEND";
    const oneLiner = verdict === "SCAM" ? "Confirmed honeypot - stay away!"
        : verdict === "DANGER" ? "High sell tax or suspicious contract"
            : verdict === "CAUTION" ? "Low liquidity - trade carefully"
                : `Looks solid with $${(liquidity / 1000).toFixed(0)}K liquidity`;
    return {
        status: "OK",
        token: scanRes.token,
        price: scanRes.price,
        verdict,
        grade,
        action,
        oneLiner,
        metrics: {
            liquidity: scanRes.liquidity,
            volume24h: scanRes.volume24h,
            change24h: scanRes.change24h,
        },
    };
}
// 6. Deep Verdict - Full investment thesis
async function deepVerdict(tokenAddress) {
    const [instant, whale] = await Promise.all([
        instantVerdict(tokenAddress),
        whaleRadar(tokenAddress),
    ]);
    if (instant.status !== "OK")
        return instant;
    const whalePat = whale.pattern || "NEUTRAL";
    const instantRes = instant;
    // Generate thesis
    const bullCase = [
        instantRes.grade.startsWith("A") ? "Strong fundamentals" : null,
        whalePat === "ACCUMULATION" ? "Whale accumulation detected" : null,
        parseFloat(instantRes.metrics?.change24h || "0") > 20 ? "Strong momentum" : null,
    ].filter(Boolean);
    const bearCase = [
        instantRes.verdict === "DANGER" ? "Contract risk detected" : null,
        whalePat === "DISTRIBUTION" ? "Whales exiting" : null,
        parseFloat(instantRes.metrics?.liquidity || "0") < 100000 ? "Low liquidity risk" : null,
    ].filter(Boolean);
    return {
        status: "OK",
        token: instantRes.token,
        verdict: instantRes.verdict,
        grade: instantRes.grade,
        action: instantRes.action,
        thesis: {
            summary: instantRes.oneLiner,
            bullCase: bullCase.length > 0 ? bullCase : ["No significant bull signals"],
            bearCase: bearCase.length > 0 ? bearCase : ["No significant bear signals"],
            recommendation: instantRes.action === "FULL_SEND"
                ? "Consider accumulating on dips"
                : instantRes.action === "LIMIT_EXPOSURE"
                    ? "Small position only, set tight stops"
                    : "Avoid this token",
        },
        whaleActivity: whale,
        metrics: instantRes.metrics,
    };
}
// 7. Portfolio Pulse - Batch analysis
async function portfolioPulse(tokens) {
    const results = await Promise.all(tokens.slice(0, 10).map(async (token) => {
        try {
            const verdict = await instantVerdict(token);
            return { token, ...verdict };
        }
        catch (err) {
            return { token, status: "ERROR", message: err.message };
        }
    }));
    const safe = results.filter((r) => r.verdict === "SAFE").length;
    const caution = results.filter((r) => r.verdict === "CAUTION").length;
    const danger = results.filter((r) => r.verdict === "DANGER" || r.verdict === "SCAM").length;
    return {
        status: "OK",
        totalTokens: results.length,
        summary: {
            safe,
            caution,
            danger,
            healthScore: Math.round((safe / results.length) * 100),
        },
        tokens: results,
    };
}
// ============================================================
// TEST RUNNER
// ============================================================
async function runTests() {
    console.log("🧪 CryptoCheckmate Verdict Engine v3.0 - Local Test");
    console.log("=".repeat(60));
    console.log(`📍 Test Token: ${TEST_SYMBOL} (${TEST_TOKEN})`);
    console.log("=".repeat(60));
    const tests = [
        { name: "1. Quick Scan", fn: () => quickScan(TEST_TOKEN) },
        { name: "2. Honeypot Shield", fn: () => honeypotShield(TEST_TOKEN) },
        { name: "3. Market Momentum", fn: () => marketMomentum(TEST_SYMBOL) },
        { name: "4. Whale Radar", fn: () => whaleRadar(TEST_TOKEN) },
        { name: "5. Instant Verdict", fn: () => instantVerdict(TEST_TOKEN) },
        { name: "6. Deep Verdict", fn: () => deepVerdict(TEST_TOKEN) },
        { name: "7. Portfolio Pulse", fn: () => portfolioPulse([TEST_TOKEN, "0x532f27101965dd16442E59d40670FaF5eBB142E4"]) }, // VIRTUAL + BRETT
    ];
    const results = [];
    for (const test of tests) {
        console.log(`\n${"─".repeat(60)}`);
        console.log(`🔍 ${test.name}`);
        console.log(`${"─".repeat(60)}`);
        const start = Date.now();
        try {
            const result = await test.fn();
            const elapsed = Date.now() - start;
            results.push({ name: test.name, status: "OK", time: elapsed, data: result });
            console.log(JSON.stringify(result, null, 2));
            console.log(`✅ Completed in ${elapsed}ms`);
        }
        catch (err) {
            const elapsed = Date.now() - start;
            results.push({ name: test.name, status: "ERROR", time: elapsed });
            console.log(`❌ Error: ${err.message}`);
        }
    }
    // Summary
    console.log(`\n${"=".repeat(60)}`);
    console.log("📊 TEST SUMMARY");
    console.log(`${"=".repeat(60)}`);
    const passed = results.filter(r => r.status === "OK").length;
    const failed = results.filter(r => r.status === "ERROR").length;
    results.forEach(r => {
        const icon = r.status === "OK" ? "✅" : "❌";
        console.log(`${icon} ${r.name} - ${r.time}ms`);
    });
    console.log(`\n📈 Results: ${passed}/${tests.length} passed, ${failed} failed`);
    console.log("🏁 Test Complete!");
}
runTests().catch(console.error);
