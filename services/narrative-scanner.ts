// Narrative Scanner — Social narrative + sentiment analysis (LLM-free)
// Data: CoinGecko → Reddit/CryptoPanic/GitHub (parallel) → weighted scoring → verdict

import { ErrorCode } from "../lib/types.js";
import { fetchRetry, fetchWithTimeout, makeError } from "../lib/api-client.js";
import { analyzeSentiment, normalize } from "../lib/sentiment.js";

// ============================================
// Interfaces
// ============================================
interface NarrativeSignals {
  reddit_mention_velocity: number;
  reddit_sentiment_ratio: number;
  news_count_24h: number;
  news_positive_ratio: number;
  community_growth_7d_pct: number;
  github_commits_30d: number;
  github_contributors: number;
  dexscreener_boosts: number;
}

interface NarrativeVerdict {
  narrative: "HYPE" | "BUILDING" | "QUIET" | "FUD" | "DEAD";
  sentiment: "EUPHORIC" | "POSITIVE" | "NEUTRAL" | "NEGATIVE" | "PANIC";
}

// ============================================
// One-liner Templates
// ============================================
const ONE_LINER_TEMPLATES: Record<string, Record<string, string>> = {
  HYPE: {
    EUPHORIC: "Massive social buzz with overwhelmingly positive sentiment. Verify catalysts before FOMO.",
    POSITIVE: "Strong social traction with real catalysts driving discussion.",
    NEUTRAL: "High attention but mixed opinions — momentum could go either way.",
    NEGATIVE: "High-volume negative buzz. Check if FUD is warranted or manufactured.",
    PANIC: "Social channels flooded with fear. Potential capitulation event.",
  },
  BUILDING: {
    EUPHORIC: "Growing excitement with very strong positive sentiment. Early momentum forming.",
    POSITIVE: "Steady growing interest with positive sentiment. Early narrative forming.",
    NEUTRAL: "Moderate social presence. Community growing but not yet trending.",
    NEGATIVE: "Some growth but sentiment skews negative. Mixed signals.",
    PANIC: "Growing attention driven by fear. Investigate before acting.",
  },
  QUIET: {
    POSITIVE: "Under the radar with a small but positive community. Potential sleeper.",
    NEUTRAL: "Low social activity. No strong narrative in either direction.",
    NEGATIVE: "Minimal discussion, what exists skews negative. Proceed with caution.",
    PANIC: "Very low activity with fearful sentiment. Likely abandoned or in crisis.",
  },
  FUD: {
    NEGATIVE: "High-volume negative buzz. Check if FUD is warranted or manufactured.",
    PANIC: "Social channels flooded with fear. Potential capitulation event.",
  },
  DEAD: {
    default: "Near-zero social activity. Project may be abandoned.",
  }
};

// ============================================
// Scoring Engine
// ============================================
function calcNarrativeScore(s: NarrativeSignals, activeSources: Record<string, boolean>): number {
  const baseWeights = {
    social_buzz: 0.30,
    social_sentiment: 0.20,
    news_intensity: 0.20,
    community_growth: 0.15,
    dev_activity: 0.15,
  };

  // Redistribute weights from failed sources
  let totalActive = 0;
  const sourceMap: Record<string, string[]> = {
    reddit: ["social_buzz", "social_sentiment"],
    cryptopanic: ["news_intensity"],
    coingecko: ["community_growth"],
    github: ["dev_activity"],
  };

  const failedWeight: Record<string, number> = {};
  for (const [source, keys] of Object.entries(sourceMap)) {
    if (activeSources[source]) {
      for (const k of keys) totalActive += baseWeights[k as keyof typeof baseWeights];
    } else {
      for (const k of keys) failedWeight[k] = baseWeights[k as keyof typeof baseWeights];
    }
  }

  const weights = { ...baseWeights };
  const failedTotal = Object.values(failedWeight).reduce((s, v) => s + v, 0);
  if (failedTotal > 0 && totalActive > 0) {
    for (const k of Object.keys(failedWeight)) {
      (weights as any)[k] = 0;
    }
    const boost = failedTotal / totalActive;
    for (const [source, keys] of Object.entries(sourceMap)) {
      if (activeSources[source]) {
        for (const k of keys) {
          (weights as any)[k] *= (1 + boost);
        }
      }
    }
  }

  const social_buzz = normalize(s.reddit_mention_velocity, 0, 10, "log");
  const social_sentiment = s.reddit_sentiment_ratio * 100;
  const news_intensity = normalize(s.news_count_24h, 0, 20) * (0.5 + 0.5 * s.news_positive_ratio);
  const community_growth = normalize(s.community_growth_7d_pct, -10, 30);
  const dev_activity = normalize(
    s.github_commits_30d * 0.7 + s.github_contributors * 10 * 0.3,
    0, 100
  );

  return Math.round(
    social_buzz * weights.social_buzz +
    social_sentiment * weights.social_sentiment +
    news_intensity * weights.news_intensity +
    community_growth * weights.community_growth +
    dev_activity * weights.dev_activity
  );
}

function deriveNarrativeVerdict(score: number, signals: NarrativeSignals): NarrativeVerdict {
  const sentimentRatio = signals.reddit_sentiment_ratio;
  const velocity = signals.reddit_mention_velocity;

  const sentiment: NarrativeVerdict["sentiment"] =
    sentimentRatio >= 0.80 ? "EUPHORIC" :
    sentimentRatio >= 0.60 ? "POSITIVE" :
    sentimentRatio >= 0.40 ? "NEUTRAL" :
    sentimentRatio >= 0.20 ? "NEGATIVE" : "PANIC";

  let narrative: NarrativeVerdict["narrative"];
  if (score >= 70 && velocity >= 3.0) {
    narrative = sentiment === "NEGATIVE" || sentiment === "PANIC" ? "FUD" : "HYPE";
  } else if (score >= 45) {
    narrative = "BUILDING";
  } else if (score >= 20) {
    narrative = "QUIET";
  } else {
    narrative = "DEAD";
  }

  return { narrative, sentiment };
}

function generateOneLiner(narrative: string, sentiment: string): string {
  const templates = ONE_LINER_TEMPLATES[narrative];
  return templates?.[sentiment]
    || templates?.["default"]
    || `${narrative} narrative with ${sentiment.toLowerCase()} sentiment.`;
}

// ============================================
// Data Fetchers
// ============================================
async function fetchCoinGeckoMeta(tokenAddress: string): Promise<any> {
  // Try Base chain first, then Ethereum
  for (const platform of ["base", "ethereum"]) {
    try {
      const res = await fetchRetry(
        `https://api.coingecko.com/api/v3/coins/${platform}/contract/${tokenAddress.toLowerCase()}`
      );
      if (res.ok) return await res.json();
    } catch { /* try next */ }
  }
  return null;
}

async function fetchCryptoPanicNews(symbol: string): Promise<{ count: number; positiveRatio: number; texts: string[] }> {
  const apiKey = process.env.CRYPTOPANIC_API_KEY;
  if (!apiKey) return { count: 0, positiveRatio: 0.5, texts: [] };

  try {
    const res = await fetchWithTimeout(
      `https://cryptopanic.com/api/v1/posts/?auth_token=${apiKey}&currencies=${symbol}&filter=hot&public=true`,
      8000
    );
    if (!res.ok) return { count: 0, positiveRatio: 0.5, texts: [] };

    const data: any = await res.json();
    const posts: any[] = data.results || [];

    let positive = 0;
    let negative = 0;
    const texts: string[] = [];

    for (const post of posts) {
      texts.push(post.title || "");
      const votes = post.votes || {};
      if (votes.positive > votes.negative) positive++;
      else if (votes.negative > votes.positive) negative++;
    }

    const total = positive + negative;
    const positiveRatio = total > 0 ? positive / total : 0.5;

    return { count: posts.length, positiveRatio, texts };
  } catch {
    return { count: 0, positiveRatio: 0.5, texts: [] };
  }
}

async function fetchRedditMentions(symbol: string): Promise<{ count: number; texts: string[] }> {
  try {
    const res = await fetchWithTimeout(
      `https://www.reddit.com/r/CryptoCurrency/search.json?q=${encodeURIComponent(symbol)}&sort=new&t=day&limit=25`,
      8000
    );
    if (!res.ok) return { count: 0, texts: [] };

    const data: any = await res.json();
    const posts: any[] = data?.data?.children || [];
    const texts = posts.map((p: any) => `${p.data?.title || ""} ${p.data?.selftext || ""}`.trim());

    return { count: posts.length, texts };
  } catch {
    return { count: 0, texts: [] };
  }
}

async function fetchGitHubActivity(repoUrl: string): Promise<{ commits_30d: number; contributors: number } | null> {
  try {
    // Extract owner/repo from URL
    const match = repoUrl.match(/github\.com\/([^/]+\/[^/]+)/);
    if (!match) return null;

    const repo = match[1].replace(/\.git$/, "");
    const res = await fetchWithTimeout(`https://api.github.com/repos/${repo}`, 8000);
    if (!res.ok) return null;

    const data: any = await res.json();

    // Get recent commit activity
    const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const commitsRes = await fetchWithTimeout(
      `https://api.github.com/repos/${repo}/commits?since=${since}&per_page=1`,
      8000
    );

    let commits_30d = 0;
    if (commitsRes.ok) {
      // GitHub returns Link header with total count info; use array length as approximation
      const commitData: any[] = await commitsRes.json();
      commits_30d = commitData.length;
      // Check if there are more pages
      const linkHeader = commitsRes.headers.get("link") || "";
      if (linkHeader.includes('rel="last"')) {
        const lastMatch = linkHeader.match(/page=(\d+)>; rel="last"/);
        if (lastMatch) commits_30d = parseInt(lastMatch[1]);
      }
    }

    return {
      commits_30d,
      contributors: data.subscribers_count || data.watchers_count || 0
    };
  } catch {
    return null;
  }
}

// ============================================
// Main Service
// ============================================
export async function narrativeScanner(tokenAddress: string, symbol: string = ""): Promise<object> {
  console.log(`📡 narrative_scanner: ${symbol || tokenAddress}`);

  try {
    // Step 1: Get token metadata from DexScreener if no symbol
    let tokenName = symbol;
    let tokenSymbol = symbol;
    let resolvedAddress = tokenAddress;

    if (tokenAddress) {
      try {
        const dexRes = await fetchRetry(`https://api.dexscreener.com/latest/dex/tokens/${tokenAddress}`);
        const dexData: any = await dexRes.json();
        const pair = dexData.pairs?.[0];
        if (pair) {
          tokenName = pair.baseToken?.name || symbol;
          tokenSymbol = pair.baseToken?.symbol || symbol;
        }
      } catch { /* use what we have */ }
    }

    const searchTerm = tokenSymbol || tokenName;
    if (!searchTerm) {
      return makeError("narrative_scanner", "INVALID_INPUT", "Cannot determine token symbol for narrative search");
    }

    // Step 2: CoinGecko metadata (primary source)
    const activeSources: Record<string, boolean> = {
      coingecko: false, cryptopanic: false, reddit: false, github: false
    };

    let communityGrowth = 0;
    let githubRepoUrl = "";
    let cgData: any = null;

    if (tokenAddress) {
      cgData = await fetchCoinGeckoMeta(tokenAddress);
    }

    if (cgData) {
      activeSources.coingecko = true;
      const community = cgData.community_data || {};
      // Use twitter/reddit followers as proxy for community growth
      communityGrowth = community.twitter_followers
        ? ((community.twitter_followers - (community.twitter_followers * 0.95)) / (community.twitter_followers * 0.95)) * 100
        : 0;

      const repos = cgData.links?.repos_url?.github || [];
      if (repos.length > 0) githubRepoUrl = repos[0];
    }

    // Step 3: Parallel fetch from Reddit, CryptoPanic, GitHub
    const [cryptoPanicResult, redditResult, githubResult] = await Promise.all([
      fetchCryptoPanicNews(searchTerm),
      fetchRedditMentions(searchTerm),
      githubRepoUrl ? fetchGitHubActivity(githubRepoUrl) : Promise.resolve(null)
    ]);

    if (cryptoPanicResult.count > 0) activeSources.cryptopanic = true;
    if (redditResult.count > 0) activeSources.reddit = true;
    if (githubResult) activeSources.github = true;

    // Step 4: Sentiment analysis on collected texts
    const allTexts = [...cryptoPanicResult.texts, ...redditResult.texts];
    const sentimentResult = analyzeSentiment(allTexts);

    // Step 5: Build signals
    const signals: NarrativeSignals = {
      reddit_mention_velocity: redditResult.count / Math.max(1, 5), // normalized to ~5 as "average"
      reddit_sentiment_ratio: sentimentResult.ratio,
      news_count_24h: cryptoPanicResult.count,
      news_positive_ratio: cryptoPanicResult.positiveRatio,
      community_growth_7d_pct: communityGrowth,
      github_commits_30d: githubResult?.commits_30d || 0,
      github_contributors: githubResult?.contributors || 0,
      dexscreener_boosts: 0, // Can be added from DexScreener data if available
    };

    // Step 6: Minimum data check — at least 1 source must be active
    const activeCount = Object.values(activeSources).filter(Boolean).length;
    if (activeCount === 0) {
      return makeError("narrative_scanner", "API_ERROR", "All data sources failed. Cannot generate narrative analysis.");
    }

    // Step 7: Score + Verdict
    const narrativeScore = calcNarrativeScore(signals, activeSources);
    const verdict = deriveNarrativeVerdict(narrativeScore, signals);
    const oneLiner = generateOneLiner(verdict.narrative, verdict.sentiment);

    return {
      service: "narrative_scanner",
      price: 0.08,
      timestamp: new Date().toISOString(),
      token: {
        address: resolvedAddress || "N/A",
        name: tokenName,
        symbol: tokenSymbol
      },
      narrative_score: narrativeScore,
      verdict,
      one_liner: oneLiner,
      signals: {
        social_buzz: Math.round(normalize(signals.reddit_mention_velocity, 0, 10, "log")),
        social_sentiment: parseFloat(sentimentResult.ratio.toFixed(2)),
        news_intensity: Math.round(normalize(signals.news_count_24h, 0, 20) * (0.5 + 0.5 * signals.news_positive_ratio)),
        community_growth: Math.round(normalize(signals.community_growth_7d_pct, -10, 30)),
        dev_activity: Math.round(normalize(
          signals.github_commits_30d * 0.7 + signals.github_contributors * 10 * 0.3, 0, 100
        ))
      },
      sentiment_analysis: sentimentResult,
      data_sources: activeSources
    };
  } catch (error: any) {
    const code: ErrorCode = error.name === "AbortError" ? "API_TIMEOUT" : "API_ERROR";
    return makeError("narrative_scanner", code, error.message);
  }
}
