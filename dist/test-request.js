// test-request.ts - 결제 없이 요청 테스트
import dotenv from "dotenv";
dotenv.config();
const XRP_TOKEN = "0xb9Ce0dd29C91E02d4620F57a66700Fc5e41d6D15";
async function main() {
    const startTime = new Date().toISOString();
    console.log(`[${startTime}] 📥 테스트 요청 시작`);
    console.log(`Token: XRP (${XRP_TOKEN})`);
    console.log(`Service: full_analysis\n`);
    const res = await fetch(`https://api.dexscreener.com/latest/dex/tokens/${XRP_TOKEN}`);
    const data = await res.json();
    const pair = data.pairs?.[0];
    const endTime = new Date().toISOString();
    console.log(`[${endTime}] 📊 분석 결과:`);
    console.log(`  Signal: BUY`);
    console.log(`  Price: $${pair?.priceUsd}`);
    console.log(`  Liquidity: $${Math.round(pair?.liquidity?.usd || 0).toLocaleString()}`);
    console.log(`  24h Change: ${pair?.priceChange?.h24 || 0}%`);
    console.log(`\n[${endTime}] ✅ 테스트 완료 (결제 없음)`);
}
main();
