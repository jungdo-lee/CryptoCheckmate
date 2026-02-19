import { ErrorCode } from "./types.js";

const API_TIMEOUT_MS = 10_000;
const MAX_RETRIES = 1;

export async function fetchWithTimeout(url: string, timeoutMs: number = API_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    return res;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchRetry(url: string, retries: number = MAX_RETRIES): Promise<Response> {
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fetchWithTimeout(url);
    } catch (err: any) {
      if (attempt === retries) throw err;
      const delay = 2000 * (attempt + 1);
      console.log(`   ⏳ Retry ${attempt + 1}/${retries} for ${url.split("?")[0]} in ${delay}ms`);
      await new Promise(r => setTimeout(r, delay));
    }
  }
  throw new Error("fetchRetry: unreachable");
}

export function makeError(service: string, code: ErrorCode, message: string): object {
  return {
    service,
    status: "ERROR",
    error_code: code,
    message,
    timestamp: new Date().toISOString()
  };
}
