import http from "k6/http";
import { ENV } from "../config.js";

/**
 * Resolves a customer test JWT either from TEST_TOKEN env var
 * or by logging in once during setup() with TEST_EMAIL + TEST_PASSWORD.
 * Never hardcodes credentials and never uses admin accounts for high-load tests.
 */
export function resolveTestToken() {
  if (ENV.TEST_TOKEN) {
    return ENV.TEST_TOKEN;
  }
  if (!ENV.TEST_EMAIL || !ENV.TEST_PASSWORD) {
    return "";
  }

  const res = http.post(
    `${ENV.API_URL}/auth/login`,
    JSON.stringify({
      email: ENV.TEST_EMAIL,
      passWord: ENV.TEST_PASSWORD,
    }),
    {
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      tags: { endpoint: "auth_login" },
      timeout: "15s",
    }
  );

  if (res.status >= 200 && res.status < 300) {
    try {
      const body = JSON.parse(res.body);
      return body?.accessToken || body?.data?.accessToken || "";
    } catch {
      return "";
    }
  }
  return "";
}
