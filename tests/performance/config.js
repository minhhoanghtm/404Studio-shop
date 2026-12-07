export const ENV = {
  BASE_URL: (__ENV.BASE_URL || "http://127.0.0.1:5173").replace(/\/+$/, ""),
  API_URL: (__ENV.API_URL || "http://127.0.0.1:5000/api").replace(/\/+$/, ""),
  TEST_EMAIL: __ENV.TEST_EMAIL || "",
  TEST_PASSWORD: __ENV.TEST_PASSWORD || "",
  TEST_TOKEN: __ENV.TEST_TOKEN || "",
  ALLOW_PRODUCTION: __ENV.ALLOW_PRODUCTION === "true",
  REPORT_DIR: __ENV.REPORT_DIR || "tests/performance/reports",
};

export function assertSafeTarget() {
  const target = `${ENV.BASE_URL} ${ENV.API_URL}`.toLowerCase();
  const isProdLike = /vercel\.app|onrender\.com|atelierverite|404studio/.test(target);
  const scenario = (__ENV.K6_SCENARIO_NAME || "").toLowerCase();

  if (isProdLike && !ENV.ALLOW_PRODUCTION && ["stress", "spike", "soak"].includes(scenario)) {
    throw new Error(
      `[k6 Safety Guard] Refusing to run ${scenario} against production-like target without ALLOW_PRODUCTION=true.`
    );
  }
}
