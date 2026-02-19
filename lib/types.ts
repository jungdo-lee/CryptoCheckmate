export type ServiceType =
  | "instant_verdict"
  | "honeypot_shield"
  | "market_momentum"
  | "whale_radar"
  | "deep_verdict"
  | "portfolio_pulse"
  | "contract_audit"
  | "full_analysis"
  | "narrative_scanner"
  | "trade_blueprint";

export interface ServiceRequest {
  service?: ServiceType;
  tokenAddress?: string;
  token?: string;
  tokenName?: string;
  symbol?: string;
  tokens?: string[];
  spenderAddress?: string;
  chain?: string;
  timeframe?: string;
  interval?: string;
  portfolioRiskPct?: number;
}

export type ErrorCode = "TOKEN_NOT_FOUND" | "API_TIMEOUT" | "API_ERROR" | "INVALID_INPUT" | "EXECUTION_ERROR" | "NOT_LISTED";

export const VALID_SERVICES: ServiceType[] = [
  "instant_verdict", "honeypot_shield", "market_momentum",
  "whale_radar", "deep_verdict", "portfolio_pulse",
  "contract_audit", "full_analysis",
  "narrative_scanner", "trade_blueprint"
];

export const SUPPORTED_CHAINS: Record<string, string> = {
  ethereum: "1", bsc: "56", base: "8453", arbitrum: "42161", polygon: "137"
};
