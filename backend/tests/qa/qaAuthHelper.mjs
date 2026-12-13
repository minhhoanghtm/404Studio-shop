import fs from "node:fs";
import path from "node:path";

const tokenCache = new Map();

/**
 * Shared QA login helper with in-memory token caching to avoid hitting auth rate limiters
 * across multiple sequential test cases from 127.0.0.1.
 */
export async function getCachedQaToken(apiOrigin, email, password) {
  const key = `${apiOrigin}|${email}`;
  if (tokenCache.has(key)) {
    return tokenCache.get(key);
  }
  const res = await fetch(`${apiOrigin}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, passWord: password }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body?.data?.accessToken) {
    throw new Error(`QA login failed for ${email}: ${res.status} ${JSON.stringify(body)}`);
  }
  const token = body.data.accessToken;
  tokenCache.set(key, token);
  return token;
}

export function clearQaTokenCache() {
  tokenCache.clear();
}
