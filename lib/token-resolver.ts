import { fetchRetry } from "./api-client.js";

export async function resolveToken(query: string): Promise<{ address: string; symbol: string; name: string; chain: string } | null> {
  console.log(`🔎 Resolving: "${query}"`);
  try {
    const res = await fetchRetry(`https://api.dexscreener.com/latest/dex/search?q=${encodeURIComponent(query)}`);
    const data: any = await res.json();
    if (!data.pairs?.length) return null;
    const best = data.pairs.sort((a: any, b: any) => (b.liquidity?.usd || 0) - (a.liquidity?.usd || 0))[0];
    console.log(`✅ Resolved → ${best.baseToken?.address} (${best.baseToken?.symbol})`);
    return {
      address: best.baseToken?.address,
      symbol: best.baseToken?.symbol,
      name: best.baseToken?.name,
      chain: best.chainId
    };
  } catch { return null; }
}
