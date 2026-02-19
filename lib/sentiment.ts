// Crypto-specific sentiment dictionary and text analysis (LLM-free)

const SENTIMENT_DICT: Record<string, string[]> = {
  strong_bull: ["100x", "moonshot", "generational", "undervalued gem", "accumulating heavy", "moon", "lambo", "next bitcoin"],
  bull: ["bullish", "breakout", "partnership", "adoption", "upgrade", "launch", "listing", "pump", "rally", "ath", "new high", "buy the dip"],
  neutral: ["hold", "watching", "interesting", "thoughts?", "what do you think", "hodl", "sideways", "consolidation"],
  bear: ["overvalued", "dump", "selling", "worried", "red flag", "delay", "concern", "bearish", "correction", "pullback", "overbought"],
  strong_bear: ["scam", "rugpull", "ponzi", "exit liquidity", "dead project", "rug", "hack", "exploit", "fraud", "bankrupt", "insolvent"]
};

const WEIGHT_MAP: Record<string, number> = {
  strong_bull: 2,
  bull: 1,
  neutral: 0,
  bear: -1,
  strong_bear: -2
};

export function analyzeSentiment(texts: string[]): {
  ratio: number;
  sample_size: number;
  top_keywords: string[];
} {
  let score = 0;
  let total = 0;
  const keywordCounts: Record<string, number> = {};

  for (const text of texts) {
    const lower = text.toLowerCase();
    for (const [category, keywords] of Object.entries(SENTIMENT_DICT)) {
      for (const kw of keywords) {
        if (lower.includes(kw)) {
          score += WEIGHT_MAP[category];
          total++;
          keywordCounts[kw] = (keywordCounts[kw] || 0) + 1;
        }
      }
    }
  }

  const avgScore = total > 0 ? score / total : 0;
  const ratio = (avgScore + 2) / 4; // maps [-2, 2] → [0, 1]

  const top_keywords = Object.entries(keywordCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([kw]) => kw);

  return {
    ratio: Math.max(0, Math.min(1, ratio)),
    sample_size: total,
    top_keywords
  };
}

export function normalize(value: number, min: number, max: number, curve: "linear" | "log" = "linear"): number {
  let v = value;
  if (curve === "log") {
    v = Math.log1p(Math.max(0, v));
    const logMax = Math.log1p(Math.max(0, max));
    const logMin = Math.log1p(Math.max(0, min));
    return Math.max(0, Math.min(100, ((v - logMin) / (logMax - logMin || 1)) * 100));
  }
  return Math.max(0, Math.min(100, ((v - min) / (max - min || 1)) * 100));
}
