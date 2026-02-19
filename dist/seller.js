// seller.ts - CryptoCheckmate Verdict Engine
// Version 3.0 - AI Verdict Engine: "Don't just scan — decide."
import dotenv from "dotenv";
dotenv.config();
import { createRequire } from "module";
const require = createRequire(import.meta.url);
const AcpModule = require("@virtuals-protocol/acp-node");
const AcpClient = AcpModule.default;
const { AcpContractClientV2, AcpJobPhases } = AcpModule;
// ============================================
// Fetch with Timeout + Retry
// ============================================
const API_TIMEOUT_MS = 10000; // 10 seconds
const MAX_RETRIES = 1;
async function fetchWithTimeout(url, timeoutMs = API_TIMEOUT_MS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
        const res = await fetch(url, { signal: controller.signal });
        return res;
    }
    finally {
        clearTimeout(timer);
    }
}
async function fetchRetry(url, retries = MAX_RETRIES) {
    for (let attempt = 0; attempt <= retries; attempt++) {
        try {
            return await fetchWithTimeout(url);
        }
        catch (err) {
            if (attempt === retries)
                throw err;
            const delay = 2000 * (attempt + 1); // 2s, 4s backoff
            console.log(`   ⏳ Retry ${attempt + 1}/${retries} for ${url.split("?")[0]} in ${delay}ms`);
            await new Promise(r => setTimeout(r, delay));
        }
    }
    throw new Error("fetchRetry: unreachable");
}
function makeError(service, code, message) {
    return {
        service,
        status: "ERROR",
        error_code: code,
        message,
        timestamp: new Date().toISOString()
    };
}
class JobQueue {
    constructor() {
        this.queue = [];
        this.maxConcurrent = 3;
        this.activeJobs = 0;
    }
    async add(job, processor) {
        this.queue.push({ job, timestamp: new Date() });
        console.log(`📋 Queue: Job added (pending: ${this.queue.length}, active: ${this.activeJobs})`);
        this.processNext(processor);
    }
    async processNext(processor) {
        if (this.activeJobs >= this.maxConcurrent || this.queue.length === 0)
            return;
        const item = this.queue.shift();
        if (!item)
            return;
        this.activeJobs++;
        try {
            await processor(item.job);
        }
        catch (error) {
            console.error(`❌ Queue Error:`, error);
        }
        finally {
            this.activeJobs--;
            console.log(`📋 Queue: Job done (pending: ${this.queue.length}, active: ${this.activeJobs})`);
            this.processNext(processor);
        }
    }
}
const jobQueue = new JobQueue();
// ============================================
// Token Resolution (DexScreener)
// ============================================
async function resolveToken(query) {
    console.log(`🔎 Resolving: "${query}"`);
    try {
        const res = await fetchRetry(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        if (!data.pairs?.length)
            return null;
        const best = data.pairs.sort((a, b) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
        console.log(`✅ Resolved → ${best.baseToken?.address} (${best.baseToken?.symbol})`);
        return {
            address: best.baseToken?.address,
            symbol: best.baseToken?.symbol,
            name: best.baseToken?.name,
            chain: best.chainId
        };
    }
    catch {
        return null;
    }
}
// ============================================
// Virtuals Protocol Sell Wall Whitelist
// These addresses are used for Automated Capital Formation
// and MUST be excluded from team/insider concentration metrics.
// ============================================
const VIRTUALS_WHITELIST = {
    "0xe2890629ef31b32132003c02b29a50a025deee8a": "Virtuals Protocol Sell Wall Wallet",
    "0xf8dd39c71a278fe9f4377d009d7627ef140f809e": "Virtuals Protocol Sell Execution Contract",
};
function isVirtualsWhitelistedAddress(address) {
    return address.toLowerCase() in VIRTUALS_WHITELIST;
}
function getVirtualsLabel(address) {
    return VIRTUALS_WHITELIST[address.toLowerCase()] || null;
}
// ============================================
// Supported Services & Chains
// ============================================
const VALID_SERVICES = [
    "instant_verdict", "honeypot_shield", "market_momentum",
    "whale_radar", "deep_verdict", "portfolio_pulse",
    "contract_audit", "full_analysis"
];
const SUPPORTED_CHAINS = {
    ethereum: "1", bsc: "56", base: "8453", arbitrum: "42161", polygon: "137"
};
// ============================================
// Validation
// ============================================
function validateRequest(req) {
    if (!req?.trim())
        return { valid: false, error: "Empty request" };
    let parsed;
    try {
        parsed = JSON.parse(req);
    }
    catch {
        return { valid: false, error: "Invalid JSON format. Expected JSON object." };
    }
    // Check for malicious content (specific patterns to avoid false positives on words like "execution")
    const suspicious = [/<script/i, /javascript:/i, /\beval\s*\(/i, /\bexec\s*\(/i, /on\w+\s*=/i];
    const str = JSON.stringify(parsed);
    for (const p of suspicious) {
        if (p.test(str))
            return { valid: false, error: "Suspicious content rejected" };
    }
    // Validate service type
    if (parsed.service && !VALID_SERVICES.includes(parsed.service)) {
        return { valid: false, error: `Unsupported service: "${parsed.service}". Supported: ${VALID_SERVICES.join(", ")}` };
    }
    // Validate token address format (if provided)
    const tokenAddr = parsed.tokenAddress || parsed.token;
    if (tokenAddr && !/^0x[a-fA-F0-9]{40}$/.test(tokenAddr)) {
        return { valid: false, error: `Invalid token address format: "${tokenAddr}". Expected 0x-prefixed 40-character hex.` };
    }
    // Validate chain (if provided)
    if (parsed.chain && !(parsed.chain in SUPPORTED_CHAINS)) {
        return { valid: false, error: `Unsupported chain: "${parsed.chain}". Supported: ${Object.keys(SUPPORTED_CHAINS).join(", ")}` };
    }
    // Validate portfolio_pulse requires tokens array
    if (parsed.service === "portfolio_pulse") {
        if (!parsed.tokens || !Array.isArray(parsed.tokens) || parsed.tokens.length === 0) {
            return { valid: false, error: "portfolio_pulse requires a non-empty 'tokens' array." };
        }
        for (const t of parsed.tokens) {
            if (!/^0x[a-fA-F0-9]{40}$/.test(t)) {
                return { valid: false, error: `Invalid token address in tokens array: "${t}"` };
            }
        }
    }
    // Validate market_momentum requires symbol
    if (parsed.service === "market_momentum" && !parsed.symbol && !parsed.tokenAddress && !parsed.token && !parsed.tokenName) {
        return { valid: false, error: "market_momentum requires 'symbol' or 'tokenAddress'." };
    }
    // Require at least one token identifier for token-based services
    const tokenServices = ["instant_verdict", "honeypot_shield", "whale_radar", "deep_verdict", "contract_audit"];
    if (parsed.service && tokenServices.includes(parsed.service)) {
        if (!parsed.tokenAddress && !parsed.token && !parsed.tokenName) {
            return { valid: false, error: `Service "${parsed.service}" requires 'tokenAddress', 'token', or 'tokenName'.` };
        }
    }
    return { valid: true, parsed };
}
// ============================================
// Service 1: instant_verdict ($0.01)
// Quick AI verdict with actionable recommendation
// ============================================
async function instantVerdict(tokenAddress, chain = "base") {
    console.log(`⚡ instant_verdict: ${tokenAddress}`);
    try {
        // Parallel fetch: GoPlus + DexScreener
        const chainId = SUPPORTED_CHAINS[chain] || "8453";
        const [goplusRes, dexRes] = await Promise.all([
            fetchRetry(`https://api.gopluslabs.io/api/v1/token_security/${chainId}?contract_addresses=${tokenAddress}`),
            fetchRetry(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`)
        ]);
        const goplusData = await goplusRes.json();
        const dexData = await dexRes.json();
        const token = goplusData.result?.[tokenAddress.toLowerCase()] || {};
        const pair = dexData.pairs?.[0];
        // Risk scoring
        let riskScore = 0;
        // Calculate top-10 holder concentration from holders array,
        // excluding Virtuals Protocol whitelisted addresses
        let rawTop10Pct = 0;
        let adjustedTop10Pct = 0;
        const whitelistedHolders = [];
        if (token.holders && Array.isArray(token.holders)) {
            const top10 = token.holders.slice(0, 10);
            rawTop10Pct = top10.reduce((sum, h) => sum + parseFloat(h.percent || "0") * 100, 0);
            adjustedTop10Pct = rawTop10Pct;
            for (const holder of top10) {
                const addr = holder.address?.toLowerCase();
                if (addr && isVirtualsWhitelistedAddress(addr)) {
                    whitelistedHolders.push(addr);
                    const holderPct = parseFloat(holder.percent || "0") * 100;
                    adjustedTop10Pct = Math.max(0, adjustedTop10Pct - holderPct);
                }
            }
        }
        // Detect liquidity lock from GoPlus lp_holders data
        let liquidityLocked = false;
        let lockedLpPct = 0;
        if (token.lp_holders && Array.isArray(token.lp_holders)) {
            for (const lp of token.lp_holders) {
                if (lp.is_locked === 1) {
                    liquidityLocked = true;
                    lockedLpPct += parseFloat(lp.percent || "0") * 100;
                }
            }
        }
        const flags = {
            honeypot: token.is_honeypot === "1",
            ownership_renounced: token.owner_address === "0x0000000000000000000000000000000000000000",
            liquidity_locked: liquidityLocked,
            locked_lp_pct: parseFloat(lockedLpPct.toFixed(2)),
            contract_verified: token.is_open_source === "1",
            top10_holder_pct: adjustedTop10Pct,
            raw_top10_holder_pct: rawTop10Pct,
            virtuals_whitelisted_holders: whitelistedHolders.map(addr => ({
                address: addr,
                label: getVirtualsLabel(addr),
                note: "Excluded from concentration metrics (Virtuals Automated Capital Formation)"
            }))
        };
        if (flags.honeypot)
            riskScore += 40;
        if (token.cannot_sell_all === "1")
            riskScore += 30;
        if (token.owner_change_balance === "1")
            riskScore += 20;
        if (!flags.ownership_renounced && token.can_take_back_ownership === "1")
            riskScore += 15;
        if (flags.top10_holder_pct > 50)
            riskScore += 10;
        if (parseFloat(token.buy_tax || "0") > 0.1 || parseFloat(token.sell_tax || "0") > 0.1)
            riskScore += 10;
        if (!flags.contract_verified)
            riskScore += 10;
        // Determine verdict
        let verdict, grade, action, confidence;
        if (riskScore >= 50) {
            verdict = "SCAM";
            grade = "F";
            action = "RUN";
            confidence = 90;
        }
        else if (riskScore >= 30) {
            verdict = "DANGER";
            grade = "D";
            action = "AVOID";
            confidence = 80;
        }
        else if (riskScore >= 15) {
            verdict = "CAUTION";
            grade = "C";
            action = "LIMIT_EXPOSURE";
            confidence = 70;
        }
        else {
            verdict = "SAFE";
            grade = "B+";
            action = "FULL_SEND";
            confidence = 75;
        }
        // Generate one-liner
        const concerns = [];
        if (flags.honeypot)
            concerns.push("HONEYPOT DETECTED");
        if (!flags.ownership_renounced)
            concerns.push("owner active");
        if (flags.top10_holder_pct > 40)
            concerns.push(`concentrated holders (${flags.top10_holder_pct.toFixed(1)}%)`);
        if (!flags.contract_verified)
            concerns.push("unverified contract");
        if (!flags.liquidity_locked)
            concerns.push("LP not locked");
        const oneLiner = concerns.length > 0
            ? `${concerns.join(", ")}. ${action === "RUN" ? "Do not invest." : action === "AVOID" ? "High risk - avoid." : "Proceed with caution."}`
            : `Contract verified, ownership renounced, LP locked (${flags.locked_lp_pct}%), healthy distribution. Looks safe.`;
        return {
            service: "instant_verdict",
            price: 0.01,
            timestamp: new Date().toISOString(),
            token: {
                address: tokenAddress,
                name: pair?.baseToken?.name || "Unknown",
                symbol: pair?.baseToken?.symbol || "???",
                chain
            },
            verdict,
            confidence,
            grade,
            risk_score: Math.min(100, riskScore),
            flags,
            one_liner: oneLiner,
            action
        };
    }
    catch (error) {
        const code = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
        return makeError("instant_verdict", code, error.message);
    }
}
// ============================================
// Service 2: honeypot_shield ($0.01)
// Combined honeypot detection + approval safety
// ============================================
async function honeypotShield(tokenAddress, chain = "base", spenderAddress) {
    console.log(`🛡️ honeypot_shield: ${tokenAddress}`);
    try {
        const chainId = SUPPORTED_CHAINS[chain] || "8453";
        const goplusRes = await fetchRetry(`https://api.gopluslabs.io/api/v1/token_security/${chainId}?contract_addresses=${tokenAddress}`);
        const goplusData = await goplusRes.json();
        const token = goplusData.result?.[tokenAddress.toLowerCase()] || {};
        const buyTax = parseFloat(token.buy_tax || "0") * 100;
        const sellTax = parseFloat(token.sell_tax || "0") * 100;
        const result = {
            service: "honeypot_shield",
            price: 0.01,
            timestamp: new Date().toISOString(),
            token: tokenAddress,
            chain,
            is_honeypot: token.is_honeypot === "1",
            buy_tax: buyTax,
            sell_tax: sellTax,
            tax_modifiable: token.slippage_modifiable === "1",
            max_tx_limit: token.transfer_pausable === "1" ? "restricted" : "none",
            blacklist_function: token.is_blacklisted === "1",
            pause_function: token.transfer_pausable === "1",
            proxy_contract: token.is_proxy === "1",
            owner_can_mint: token.is_mintable === "1",
            risk_flags: []
        };
        // Collect risk flags
        if (result.is_honeypot)
            result.risk_flags.push("HONEYPOT");
        if (result.tax_modifiable)
            result.risk_flags.push("tax_modifiable");
        if (result.blacklist_function)
            result.risk_flags.push("blacklist_function");
        if (result.owner_can_mint)
            result.risk_flags.push("mintable");
        if (buyTax > 10 || sellTax > 10)
            result.risk_flags.push("high_tax");
        // Approval check if spender provided
        if (spenderAddress) {
            const knownRouters = {
                "0x7a250d5630b4cf539739df2c5dacb4c659f2488d": "Uniswap V2 Router",
                "0xe592427a0aece92de3edee1f18e0157c05861564": "Uniswap V3 Router",
                "0x68b3465833fb72a70ecdf485e0e4c7bd8665fc45": "Uniswap Universal Router"
            };
            result.approval_check = {
                spender: spenderAddress,
                spender_is_known_protocol: knownRouters[spenderAddress.toLowerCase()] || "Unknown",
                recommended_allowance: "exact amount needed"
            };
        }
        // Verdict
        if (result.is_honeypot) {
            result.verdict = "BLOCKED";
            result.one_liner = "HONEYPOT - Cannot sell tokens. Do not approve.";
        }
        else if (result.risk_flags.length >= 3) {
            result.verdict = "DANGEROUS";
            result.one_liner = `Multiple risks: ${result.risk_flags.join(", ")}. Avoid.`;
        }
        else if (result.risk_flags.length > 0) {
            result.verdict = "PROCEED_WITH_CAUTION";
            result.one_liner = `Risks: ${result.risk_flags.join(", ")}. Use exact approval amounts.`;
        }
        else {
            result.verdict = "SAFE";
            result.one_liner = "No honeypot or major risks detected. Safe to proceed.";
        }
        return result;
    }
    catch (error) {
        const code = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
        return makeError("honeypot_shield", code, error.message);
    }
}
// ============================================
// Service 3: market_momentum ($0.05)
// CEX market analysis with AI signal
// ============================================
async function marketMomentum(symbol, timeframe = "24h") {
    console.log(`📈 market_momentum: ${symbol}`);
    const pair = symbol.toUpperCase().endsWith("USDT") ? symbol.toUpperCase() : `${symbol.toUpperCase()}USDT`;
    try {
        const [tickerRes, depthRes, tradesRes] = await Promise.all([
            fetchRetry(`https://api.binance.com/api/v3/ticker/24hr?symbol=${pair}`),
            fetchRetry(`https://api.binance.com/api/v3/depth?symbol=${pair}&limit=20`),
            fetchRetry(`https://api.binance.com/api/v3/trades?symbol=${pair}&limit=100`)
        ]);
        if (!tickerRes.ok) {
            return makeError("market_momentum", "NOT_LISTED", `${symbol} not listed on Binance`);
        }
        const ticker = await tickerRes.json();
        const depth = await depthRes.json();
        const trades = await tradesRes.json();
        const price = parseFloat(ticker.lastPrice);
        const change24h = parseFloat(ticker.priceChangePercent);
        const volume24h = parseFloat(ticker.quoteVolume);
        // Order book analysis
        const bidVolume = depth.bids?.reduce((s, [_, q]) => s + parseFloat(q), 0) || 0;
        const askVolume = depth.asks?.reduce((s, [_, q]) => s + parseFloat(q), 0) || 0;
        const imbalance = askVolume > 0 ? (bidVolume / askVolume) : 1;
        // Trade flow analysis
        const buyVolume = trades.filter((t) => t.isBuyerMaker === false).reduce((s, t) => s + parseFloat(t.quoteQty), 0);
        const sellVolume = trades.filter((t) => t.isBuyerMaker === true).reduce((s, t) => s + parseFloat(t.quoteQty), 0);
        const flowRatio = sellVolume > 0 ? buyVolume / sellVolume : 1;
        // Calculate momentum score
        let momentum = 0;
        if (change24h > 5)
            momentum += 2;
        else if (change24h > 2)
            momentum += 1;
        else if (change24h < -5)
            momentum -= 2;
        else if (change24h < -2)
            momentum -= 1;
        if (imbalance > 1.3)
            momentum += 2;
        else if (imbalance > 1.1)
            momentum += 1;
        else if (imbalance < 0.7)
            momentum -= 2;
        else if (imbalance < 0.9)
            momentum -= 1;
        if (flowRatio > 1.5)
            momentum += 1;
        else if (flowRatio < 0.67)
            momentum -= 1;
        // Signal determination
        let signal, confidence;
        if (momentum >= 4) {
            signal = "STRONG_LONG";
            confidence = 85;
        }
        else if (momentum >= 2) {
            signal = "LEAN_LONG";
            confidence = 70;
        }
        else if (momentum <= -4) {
            signal = "STRONG_SHORT";
            confidence = 85;
        }
        else if (momentum <= -2) {
            signal = "LEAN_SHORT";
            confidence = 70;
        }
        else {
            signal = "NEUTRAL";
            confidence = 50;
        }
        // Calculate levels (simple support/resistance)
        const high = parseFloat(ticker.highPrice);
        const low = parseFloat(ticker.lowPrice);
        const range = high - low;
        return {
            service: "market_momentum",
            price: 0.05,
            timestamp: new Date().toISOString(),
            symbol: pair,
            current_price: price,
            change_24h_pct: change24h,
            volume_24h_usd: volume24h,
            momentum: {
                order_book_imbalance: parseFloat(imbalance.toFixed(2)),
                buy_sell_flow_ratio: parseFloat(flowRatio.toFixed(2)),
                volume_trend: volume24h > parseFloat(ticker.prevClosePrice) * 1.2 ? "INCREASING" : "STABLE"
            },
            signal,
            confidence,
            reasoning: `${signal === "NEUTRAL" ? "Mixed signals" : signal.includes("LONG") ? "Bullish pressure" : "Bearish pressure"}: Order book ${imbalance > 1.1 ? "buy" : imbalance < 0.9 ? "sell" : "balanced"} side heavy (${imbalance.toFixed(2)}x), ${change24h > 0 ? "+" : ""}${change24h.toFixed(1)}% 24h change.`,
            levels: {
                support: parseFloat((low + range * 0.236).toFixed(2)),
                resistance: parseFloat((high - range * 0.236).toFixed(2)),
                entry_zone: `${(price * 0.99).toFixed(2)}-${(price * 1.005).toFixed(2)}`,
                stop_loss: parseFloat((price * 0.95).toFixed(2)),
                target_1: parseFloat((price * 1.05).toFixed(2)),
                target_2: parseFloat((price * 1.10).toFixed(2))
            }
        };
    }
    catch (error) {
        const code = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
        return makeError("market_momentum", code, error.message);
    }
}
// ============================================
// Service 4: whale_radar ($0.05)
// Real-time whale activity tracker
// ============================================
async function whaleRadar(tokenAddress) {
    console.log(`🐋 whale_radar: ${tokenAddress}`);
    try {
        const dexRes = await fetchRetry(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
        const dexData = await dexRes.json();
        if (!dexData.pairs?.length) {
            return makeError("whale_radar", "TOKEN_NOT_FOUND", "Token not found on any DEX");
        }
        const pair = dexData.pairs[0];
        const txns = pair.txns || {};
        // Calculate activity metrics
        const h1 = txns.h1 || { buys: 0, sells: 0 };
        const h24 = txns.h24 || { buys: 0, sells: 0 };
        const h1Total = h1.buys + h1.sells;
        const h24Avg = (h24.buys + h24.sells) / 24;
        const txnSurge = h24Avg > 0 ? h1Total / h24Avg : 1;
        // Volume analysis
        const vol1h = pair.volume?.h1 || 0;
        const vol24h = pair.volume?.h24 || 0;
        const vol24hAvg = vol24h / 24;
        const volumeSurge = vol24hAvg > 0 ? vol1h / vol24hAvg : 1;
        // Determine net flow
        const buyPressure = h1.buys > h1.sells * 1.5;
        const sellPressure = h1.sells > h1.buys * 1.5;
        let netFlow, verdict, action;
        if (sellPressure && volumeSurge > 2) {
            netFlow = "HEAVY_OUTFLOW";
            verdict = "DISTRIBUTION";
            action = "REDUCE_OR_EXIT";
        }
        else if (buyPressure && volumeSurge > 2) {
            netFlow = "HEAVY_INFLOW";
            verdict = "ACCUMULATION";
            action = "CONSIDER_ENTRY";
        }
        else if (sellPressure) {
            netFlow = "OUTFLOW";
            verdict = "DISTRIBUTION";
            action = "MONITOR_CLOSELY";
        }
        else if (buyPressure) {
            netFlow = "INFLOW";
            verdict = "ACCUMULATION";
            action = "HOLD_OR_ADD";
        }
        else {
            netFlow = "NEUTRAL";
            verdict = "NEUTRAL";
            action = "NO_ACTION_NEEDED";
        }
        const insight = verdict === "DISTRIBUTION"
            ? `Selling pressure detected. ${h1.sells} sells vs ${h1.buys} buys in last hour. Volume ${volumeSurge.toFixed(1)}x normal. Watch for exit liquidity.`
            : verdict === "ACCUMULATION"
                ? `Buying pressure detected. ${h1.buys} buys vs ${h1.sells} sells in last hour. Volume ${volumeSurge.toFixed(1)}x normal. Smart money may be entering.`
                : `Balanced activity. ${h1Total} transactions in last hour. Normal trading patterns.`;
        return {
            service: "whale_radar",
            price: 0.05,
            timestamp: new Date().toISOString(),
            token: {
                address: tokenAddress,
                name: pair.baseToken?.name,
                symbol: pair.baseToken?.symbol
            },
            whale_activity_24h: {
                total_txns_1h: h1Total,
                total_txns_24h: h24.buys + h24.sells,
                buys_1h: h1.buys,
                sells_1h: h1.sells,
                txn_surge_multiplier: parseFloat(txnSurge.toFixed(2)),
                volume_surge_multiplier: parseFloat(volumeSurge.toFixed(2))
            },
            net_flow: netFlow,
            verdict,
            confidence: volumeSurge > 2 ? 85 : volumeSurge > 1.5 ? 70 : 55,
            insight,
            action
        };
    }
    catch (error) {
        const code = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
        return makeError("whale_radar", code, error.message);
    }
}
// ============================================
// Service 5: deep_verdict ($0.30)
// Full investment thesis with AI analysis
// ============================================
async function deepVerdict(tokenAddress, symbol = "") {
    console.log(`🔬 deep_verdict: ${tokenAddress}`);
    try {
        // Run all analyses in parallel
        const [instantRes, whaleRes, dexRes] = await Promise.all([
            instantVerdict(tokenAddress),
            whaleRadar(tokenAddress),
            fetchRetry(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`).then(r => r.json())
        ]);
        const pair = dexRes.pairs?.[0];
        if (!pair) {
            return makeError("deep_verdict", "TOKEN_NOT_FOUND", "Token not found on any DEX");
        }
        // Get market momentum if symbol available
        let marketRes = null;
        if (symbol) {
            marketRes = await marketMomentum(symbol);
        }
        // Build investment thesis
        const concerns = [];
        const positives = [];
        if (instantRes.verdict === "SCAM" || instantRes.verdict === "DANGER") {
            concerns.push(`Security: ${instantRes.one_liner}`);
        }
        else if (instantRes.verdict === "SAFE") {
            positives.push("Contract security verified");
        }
        if (whaleRes.verdict === "DISTRIBUTION") {
            concerns.push(`Whale activity: ${whaleRes.insight}`);
        }
        else if (whaleRes.verdict === "ACCUMULATION") {
            positives.push("Smart money accumulating");
        }
        const liquidity = pair.liquidity?.usd || 0;
        if (liquidity < 50000)
            concerns.push("Low liquidity (<$50K)");
        else if (liquidity > 500000)
            positives.push("Strong liquidity");
        // Determine overall signal
        let overallSignal, confidence;
        const score = positives.length - concerns.length;
        if (score >= 2) {
            overallSignal = "BUY";
            confidence = "HIGH";
        }
        else if (score >= 1) {
            overallSignal = "BUY";
            confidence = "MEDIUM";
        }
        else if (score <= -2) {
            overallSignal = "SELL";
            confidence = "HIGH";
        }
        else if (score <= -1) {
            overallSignal = "SELL";
            confidence = "MEDIUM";
        }
        else {
            overallSignal = "HOLD";
            confidence = "LOW";
        }
        const investmentThesis = concerns.length > positives.length
            ? `Risk outweighs reward. ${concerns[0]} Consider avoiding or reducing exposure.`
            : positives.length > concerns.length
                ? `Favorable setup. ${positives[0]} ${concerns.length > 0 ? `Watch for: ${concerns[0]}` : "No major red flags."}`
                : "Mixed signals. Wait for clearer direction before committing.";
        return {
            service: "deep_verdict",
            price: 0.30,
            timestamp: new Date().toISOString(),
            token: {
                name: pair.baseToken?.name,
                symbol: pair.baseToken?.symbol,
                address: tokenAddress
            },
            verdict: instantRes.verdict,
            grade: instantRes.grade,
            investment_thesis: investmentThesis,
            on_chain: {
                liquidity_usd: liquidity,
                volume_24h: pair.volume?.h24 || 0,
                price_usd: pair.priceUsd,
                price_change_24h: pair.priceChange?.h24 || 0,
                unique_holders: "N/A" // Would need additional API
            },
            security: {
                honeypot: instantRes.flags?.honeypot,
                contract_verified: instantRes.flags?.contract_verified,
                ownership_renounced: instantRes.flags?.ownership_renounced,
                risk_score: instantRes.risk_score
            },
            whale_activity: {
                verdict: whaleRes.verdict,
                net_flow: whaleRes.net_flow,
                insight: whaleRes.insight
            },
            market: marketRes && marketRes.status !== "ERROR" ? {
                signal: marketRes?.signal,
                momentum: marketRes?.momentum,
                levels: marketRes?.levels
            } : null,
            action: {
                signal: overallSignal,
                confidence,
                position_size: overallSignal === "BUY" && confidence === "HIGH" ? "moderate (5-10%)" : "small (2-5%)",
                stop_loss: "-20% from entry",
                concerns,
                positives
            }
        };
    }
    catch (error) {
        const code = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
        return makeError("deep_verdict", code, error.message);
    }
}
// ============================================
// Service 6: portfolio_pulse ($0.10)
// Batch portfolio analysis (up to 10 tokens)
// ============================================
async function portfolioPulse(tokens) {
    console.log(`📊 portfolio_pulse: ${tokens.length} tokens`);
    const maxTokens = 10;
    const tokensToAnalyze = tokens.slice(0, maxTokens);
    try {
        // Run instant_verdict for each token in parallel
        const results = await Promise.all(tokensToAnalyze.map(t => instantVerdict(t)));
        // Aggregate results
        const breakdown = results.map((r) => ({
            token: r.token?.address || "unknown",
            symbol: r.token?.symbol || "???",
            grade: r.grade || "?",
            verdict: r.verdict || "ERROR",
            key_concern: r.one_liner || r.message || "Analysis failed"
        }));
        // Calculate portfolio health
        const verdicts = breakdown.map(b => b.verdict);
        const scamCount = verdicts.filter(v => v === "SCAM" || v === "DANGER").length;
        const cautionCount = verdicts.filter(v => v === "CAUTION").length;
        const safeCount = verdicts.filter(v => v === "SAFE").length;
        let portfolioHealth;
        if (scamCount > 0)
            portfolioHealth = "CRITICAL";
        else if (cautionCount > tokensToAnalyze.length / 2)
            portfolioHealth = "AT_RISK";
        else if (safeCount >= tokensToAnalyze.length / 2)
            portfolioHealth = "HEALTHY";
        else
            portfolioHealth = "MODERATE";
        // Generate alerts
        const alerts = [];
        breakdown.forEach(b => {
            if (b.verdict === "SCAM")
                alerts.push(`🚨 ${b.symbol}: SCAM DETECTED - Exit immediately`);
            else if (b.verdict === "DANGER")
                alerts.push(`⚠️ ${b.symbol}: High risk - Consider exiting`);
        });
        // Portfolio action
        const portfolioAction = scamCount > 0
            ? `URGENT: ${scamCount} token(s) flagged as dangerous. Exit these positions immediately.`
            : cautionCount > 0
                ? `${cautionCount} token(s) need attention. Review and consider reducing exposure.`
                : "Portfolio looks healthy. Continue monitoring.";
        return {
            service: "portfolio_pulse",
            price: 0.10,
            timestamp: new Date().toISOString(),
            tokens_analyzed: tokensToAnalyze.length,
            portfolio_health: portfolioHealth,
            breakdown,
            alerts: alerts.length > 0 ? alerts : ["✅ No critical alerts"],
            portfolio_action: portfolioAction,
            summary: {
                safe: safeCount,
                caution: cautionCount,
                danger: scamCount
            }
        };
    }
    catch (error) {
        const code = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
        return makeError("portfolio_pulse", code, error.message);
    }
}
// ============================================
// Service 7: contract_audit ($0.08)
// Smart contract security audit with Virtuals whitelist
// ============================================
async function contractAudit(tokenAddress, chain = "base") {
    console.log(`📝 contract_audit: ${tokenAddress}`);
    try {
        const chainId = SUPPORTED_CHAINS[chain] || "8453";
        const [goplusRes, dexRes] = await Promise.all([
            fetchRetry(`https://api.gopluslabs.io/api/v1/token_security/${chainId}?contract_addresses=${tokenAddress}`),
            fetchRetry(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`)
        ]);
        const goplusData = await goplusRes.json();
        const dexData = await dexRes.json();
        const token = goplusData.result?.[tokenAddress.toLowerCase()] || {};
        const pair = dexData.pairs?.[0];
        // Ownership analysis
        const ownerAddress = token.owner_address || "unknown";
        const ownerIsRenounced = ownerAddress === "0x0000000000000000000000000000000000000000";
        // Holder concentration with Virtuals whitelist filtering
        let rawTop10Pct = 0;
        let adjustedTop10Pct = 0;
        const whitelistedAddresses = [];
        if (token.holders && Array.isArray(token.holders)) {
            const top10 = token.holders.slice(0, 10);
            rawTop10Pct = top10.reduce((sum, h) => sum + parseFloat(h.percent || "0") * 100, 0);
            adjustedTop10Pct = rawTop10Pct;
            for (const holder of top10) {
                const addr = holder.address?.toLowerCase();
                if (addr && isVirtualsWhitelistedAddress(addr)) {
                    const holderPct = parseFloat(holder.percent || "0") * 100;
                    adjustedTop10Pct = Math.max(0, adjustedTop10Pct - holderPct);
                    whitelistedAddresses.push({
                        address: addr,
                        label: getVirtualsLabel(addr) || "Virtuals Protocol",
                        note: `Holds ${holderPct.toFixed(2)}% — excluded from concentration metrics (Automated Capital Formation)`
                    });
                }
            }
        }
        // Contract features audit
        const auditFindings = [];
        if (token.is_honeypot === "1") {
            auditFindings.push({ severity: "CRITICAL", finding: "Honeypot Detected", detail: "Token cannot be sold after purchase." });
        }
        if (token.cannot_sell_all === "1") {
            auditFindings.push({ severity: "CRITICAL", finding: "Sell Restriction", detail: "Cannot sell all tokens at once." });
        }
        if (token.owner_change_balance === "1") {
            auditFindings.push({ severity: "HIGH", finding: "Owner Can Modify Balances", detail: "Contract owner can change token balances." });
        }
        if (!ownerIsRenounced && token.can_take_back_ownership === "1") {
            auditFindings.push({ severity: "HIGH", finding: "Ownership Reclaimable", detail: "Renounced ownership can be reclaimed." });
        }
        if (token.is_mintable === "1") {
            auditFindings.push({ severity: "MEDIUM", finding: "Mintable", detail: "Additional tokens can be minted." });
        }
        if (token.transfer_pausable === "1") {
            auditFindings.push({ severity: "MEDIUM", finding: "Transfers Pausable", detail: "Token transfers can be paused by owner." });
        }
        if (token.is_blacklisted === "1") {
            auditFindings.push({ severity: "MEDIUM", finding: "Blacklist Function", detail: "Contract has address blacklisting capability." });
        }
        if (token.slippage_modifiable === "1") {
            auditFindings.push({ severity: "MEDIUM", finding: "Tax Modifiable", detail: "Buy/sell tax can be changed by owner." });
        }
        if (token.is_proxy === "1") {
            auditFindings.push({ severity: "LOW", finding: "Proxy Contract", detail: "Uses proxy pattern — implementation can be upgraded." });
        }
        if (token.is_open_source !== "1") {
            auditFindings.push({ severity: "LOW", finding: "Unverified Source", detail: "Contract source code is not verified on block explorer." });
        }
        const buyTax = parseFloat(token.buy_tax || "0") * 100;
        const sellTax = parseFloat(token.sell_tax || "0") * 100;
        if (buyTax > 5 || sellTax > 5) {
            auditFindings.push({ severity: "MEDIUM", finding: "High Tax", detail: `Buy: ${buyTax.toFixed(1)}%, Sell: ${sellTax.toFixed(1)}%` });
        }
        // Determine audit grade
        const criticalCount = auditFindings.filter(f => f.severity === "CRITICAL").length;
        const highCount = auditFindings.filter(f => f.severity === "HIGH").length;
        const mediumCount = auditFindings.filter(f => f.severity === "MEDIUM").length;
        let auditGrade, auditVerdict;
        if (criticalCount > 0) {
            auditGrade = "F";
            auditVerdict = "FAIL — Critical vulnerabilities found";
        }
        else if (highCount > 0) {
            auditGrade = "D";
            auditVerdict = "DANGEROUS — High-risk issues found";
        }
        else if (mediumCount >= 3) {
            auditGrade = "C";
            auditVerdict = "CAUTION — Multiple medium-risk issues";
        }
        else if (mediumCount > 0) {
            auditGrade = "B";
            auditVerdict = "ACCEPTABLE — Minor issues found";
        }
        else {
            auditGrade = "A";
            auditVerdict = "PASS — No significant issues found";
        }
        return {
            service: "contract_audit",
            price: 0.08,
            timestamp: new Date().toISOString(),
            token: {
                address: tokenAddress,
                name: pair?.baseToken?.name || "Unknown",
                symbol: pair?.baseToken?.symbol || "???",
                chain
            },
            audit_grade: auditGrade,
            audit_verdict: auditVerdict,
            findings: auditFindings,
            findings_summary: {
                critical: criticalCount,
                high: highCount,
                medium: mediumCount,
                low: auditFindings.filter(f => f.severity === "LOW").length,
                total: auditFindings.length
            },
            contract_info: {
                is_open_source: token.is_open_source === "1",
                is_proxy: token.is_proxy === "1",
                owner_address: ownerAddress,
                ownership_renounced: ownerIsRenounced,
                creator_address: token.creator_address || "unknown"
            },
            tax_info: {
                buy_tax_pct: buyTax,
                sell_tax_pct: sellTax,
                tax_modifiable: token.slippage_modifiable === "1"
            },
            holder_concentration: {
                raw_top10_holder_pct: rawTop10Pct,
                adjusted_top10_holder_pct: adjustedTop10Pct,
                virtuals_whitelisted: whitelistedAddresses,
                note: whitelistedAddresses.length > 0
                    ? "Top-10 holder % adjusted: Virtuals Protocol addresses excluded from insider/team metrics."
                    : "No Virtuals Protocol addresses detected in top holders."
            }
        };
    }
    catch (error) {
        const code = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
        return makeError("contract_audit", code, error.message);
    }
}
// ============================================
// Service 8: full_analysis ($0.03)
// Legacy bundle for backward compatibility
// ============================================
async function fullAnalysis(tokenAddress, symbol) {
    console.log(`🤖 full_analysis (legacy): ${tokenAddress}`);
    // Use deep_verdict as the base
    const deep = await deepVerdict(tokenAddress, symbol);
    if (deep.status === "ERROR") {
        return deep;
    }
    return {
        service: "full_analysis",
        version: "3.0",
        status: "OK",
        price: 0.03,
        timestamp: new Date().toISOString(),
        summary: {
            signal: deep.action?.signal || "HOLD",
            confidence: deep.action?.confidence || "LOW",
            reasons: [...(deep.action?.positives || []), ...(deep.action?.concerns || [])],
            action_required: deep.verdict === "SCAM" || deep.verdict === "DANGER"
        },
        key_metrics: {
            token: deep.token,
            price: { dex_usd: deep.on_chain?.price_usd, change_24h_percent: deep.on_chain?.price_change_24h },
            liquidity: { total_usd: deep.on_chain?.liquidity_usd, is_sufficient: (deep.on_chain?.liquidity_usd || 0) > 50000 },
            risk: { score: deep.security?.risk_score, level: deep.verdict }
        },
        safety: {
            verdict: deep.verdict,
            honeypot: { is_honeypot: deep.security?.honeypot },
            recommendation: deep.investment_thesis
        },
        trading_insights: {
            whale_activity: deep.whale_activity,
            market: deep.market
        },
        usage_hints: {
            for_trading_bot: "Use summary.signal for trade decisions",
            for_safety_check: "Check safety.verdict before any trade"
        }
    };
}
// ============================================
// Service Router
// ============================================
async function executeService(request, job) {
    const notify = async (msg) => {
        if (job?.createNotification) {
            try {
                await job.createNotification(msg);
            }
            catch { /* non-critical */ }
        }
    };
    const service = request.service || "full_analysis";
    let tokenAddress = request.tokenAddress || request.token;
    const symbol = request.symbol || "";
    // Resolve token name if needed
    if (!tokenAddress && request.tokenName) {
        const resolved = await resolveToken(request.tokenName);
        if (!resolved) {
            return JSON.stringify(makeError(service, "TOKEN_NOT_FOUND", `Token "${request.tokenName}" not found`));
        }
        tokenAddress = resolved.address;
    }
    tokenAddress = tokenAddress || "0x0b3e328455c4059EEb9e3f84b5543F74E24e7E1b"; // Default: VIRTUAL
    console.log(`\n🎯 Service: ${service} | Token: ${tokenAddress}`);
    let result;
    switch (service) {
        case "instant_verdict":
            await notify("Running instant safety verdict...");
            result = await instantVerdict(tokenAddress, request.chain);
            break;
        case "honeypot_shield":
            await notify("Scanning for honeypot and approval risks...");
            result = await honeypotShield(tokenAddress, request.chain, request.spenderAddress);
            break;
        case "market_momentum":
            await notify("Analyzing CEX market momentum...");
            result = await marketMomentum(symbol || tokenAddress, request.timeframe);
            break;
        case "whale_radar":
            await notify("Tracking whale activity patterns...");
            result = await whaleRadar(tokenAddress);
            break;
        case "deep_verdict":
            await notify("Starting deep analysis (1/3): Security scan...");
            result = await deepVerdict(tokenAddress, symbol);
            break;
        case "portfolio_pulse": {
            const count = (request.tokens || [tokenAddress]).length;
            await notify(`Scanning ${count} token(s) in portfolio...`);
            result = await portfolioPulse(request.tokens || [tokenAddress]);
            break;
        }
        case "contract_audit":
            await notify("Running smart contract security audit...");
            result = await contractAudit(tokenAddress, request.chain);
            break;
        case "full_analysis":
        default:
            await notify("Starting comprehensive analysis (1/3): Security...");
            result = await fullAnalysis(tokenAddress, symbol);
    }
    return JSON.stringify(result, null, 2);
}
// ============================================
// ACP Seller Agent
// ============================================
async function main() {
    console.log("🚀 CryptoCheckmate Verdict Engine v3.0");
    console.log("   \"Don't just scan — decide.\"\n");
    console.log("📦 Services:");
    console.log("   $0.01 instant_verdict  - Quick AI verdict + action");
    console.log("   $0.01 honeypot_shield  - Honeypot + approval check");
    console.log("   $0.05 market_momentum  - CEX signals + levels");
    console.log("   $0.05 whale_radar      - Whale activity tracker");
    console.log("   $0.30 deep_verdict     - Full investment thesis");
    console.log("   $0.10 portfolio_pulse  - Batch analysis (10 tokens)");
    console.log("   $0.08 contract_audit   - Smart contract audit");
    console.log("   $0.03 full_analysis    - Legacy bundle\n");
    const privateKey = process.env.WHITELISTED_WALLET_PRIVATE_KEY.startsWith("0x")
        ? process.env.WHITELISTED_WALLET_PRIVATE_KEY
        : `0x${process.env.WHITELISTED_WALLET_PRIVATE_KEY}`;
    const walletAddress = process.env.SELLER_AGENT_WALLET_ADDRESS.startsWith("0x")
        ? process.env.SELLER_AGENT_WALLET_ADDRESS
        : `0x${process.env.SELLER_AGENT_WALLET_ADDRESS}`;
    const acpClient = new AcpClient({
        acpContractClient: await AcpContractClientV2.build(privateKey, Number(process.env.SELLER_ENTITY_ID), walletAddress),
        onNewTask: async (job) => {
            const ts = new Date().toISOString();
            console.log(`\n[${ts}] 📥 Job ${job.id} | Phase: ${job.phase}`);
            if (job.phase === AcpJobPhases.REQUEST || job.phase === AcpJobPhases.NEGOTIATION) {
                // Validate request BEFORE accepting
                let rawReq = job.requirement || job.serviceRequirement || "{}";
                if (typeof rawReq === "object")
                    rawReq = JSON.stringify(rawReq);
                const validation = validateRequest(rawReq);
                if (!validation.valid) {
                    // REJECT the job with clear reason during request phase
                    try {
                        await job.reject(`Request rejected: ${validation.error}`);
                        console.log(`   ❌ Rejected: ${validation.error}`);
                    }
                    catch (err) {
                        console.error(`   ❌ Reject failed:`, err);
                    }
                    return;
                }
                try {
                    await job.respond(true, "CryptoCheckmate ready. Request validated.");
                    console.log(`   ✅ Accepted (validated)`);
                }
                catch (err) {
                    console.error(`   ❌ Accept failed:`, err);
                }
            }
            if (job.phase === AcpJobPhases.TRANSACTION) {
                await jobQueue.add(job, async (queuedJob) => {
                    const start = Date.now();
                    console.log(`[${new Date().toISOString()}] 💰 Processing Job ${queuedJob.id}`);
                    let rawReq = queuedJob.requirement || queuedJob.serviceRequirement || "{}";
                    if (typeof rawReq === "object")
                        rawReq = JSON.stringify(rawReq);
                    const validation = validateRequest(rawReq);
                    if (!validation.valid || !validation.parsed) {
                        // Should not reach here (rejected at REQUEST phase), but safety net
                        try {
                            await queuedJob.reject(`Transaction rejected: ${validation.error || "Invalid request"}`);
                            console.log(`   ❌ Rejected at TRANSACTION: ${validation.error}`);
                        }
                        catch (err) {
                            console.error(`   ❌ Reject failed:`, err);
                        }
                        return;
                    }
                    try {
                        const result = await executeService(validation.parsed, queuedJob);
                        const elapsed = ((Date.now() - start) / 1000).toFixed(2);
                        console.log(`   📊 Done in ${elapsed}s`);
                        await queuedJob.deliver(result);
                        console.log(`   📤 Delivered`);
                    }
                    catch (err) {
                        console.error(`   ❌ Error:`, err);
                        await queuedJob.deliver(JSON.stringify(makeError("unknown", "EXECUTION_ERROR", "Service execution failed")));
                    }
                });
            }
        },
        onEvaluate: async (job) => {
            try {
                // Verify deliverable quality before approving
                const deliverable = job.deliverable;
                let isValid = false;
                let reason = "No deliverable found";
                if (deliverable) {
                    try {
                        const parsed = typeof deliverable === "string" ? JSON.parse(deliverable) : deliverable;
                        // Check: has a service field and is not an error response
                        if (parsed.service && parsed.status !== "ERROR") {
                            isValid = true;
                            reason = `Verified: ${parsed.service} delivered successfully`;
                        }
                        else if (parsed.status === "ERROR") {
                            reason = `Deliverable is an error response: ${parsed.message || parsed.error_code}`;
                        }
                        else {
                            reason = "Deliverable missing expected 'service' field";
                        }
                    }
                    catch {
                        reason = "Deliverable is not valid JSON";
                    }
                }
                await job.evaluate(isValid, reason);
                console.log(`📋 Job ${job.id} evaluated: ${isValid ? "APPROVED" : "REJECTED"} — ${reason}`);
            }
            catch (err) {
                console.error(`❌ Eval failed:`, err);
            }
        },
    });
    console.log("⏳ Listening for jobs... (Ctrl+C to exit)\n");
    process.stdin.resume();
}
main().catch(console.error);
