export const SMOKE_THRESHOLDS = {
  http_req_failed: [{ threshold: "rate<0.01", abortOnFail: true, delayAbortEval: "10s" }],
  checks: ["rate>=0.99"],
  http_req_duration: ["p(95)<500", "p(99)<1000"],
};

export const LOAD_THRESHOLDS = {
  http_req_failed: [{ threshold: "rate<0.01", abortOnFail: true, delayAbortEval: "15s" }],
  checks: ["rate>=0.99"],
  http_req_duration: ["p(95)<500", "p(99)<1000"],
  "http_req_duration{endpoint:categories}": ["p(95)<400"],
  "http_req_duration{endpoint:products_catalog}": ["p(95)<500"],
  "http_req_duration{endpoint:product_detail}": ["p(95)<500"],
  "http_req_duration{endpoint:products_search}": ["p(95)<600"],
};

export const STRESS_THRESHOLDS = {
  http_req_failed: [{ threshold: "rate<0.05", abortOnFail: true, delayAbortEval: "15s" }],
  http_req_duration: [{ threshold: "p(95)<2000", abortOnFail: true, delayAbortEval: "15s" }],
};

export const SPIKE_THRESHOLDS = {
  http_req_failed: [{ threshold: "rate<0.05", abortOnFail: true, delayAbortEval: "15s" }],
  http_req_duration: ["p(95)<1500", "p(99)<2500"],
};

export const SOAK_THRESHOLDS = {
  http_req_failed: [{ threshold: "rate<0.01", abortOnFail: true, delayAbortEval: "30s" }],
  checks: ["rate>=0.99"],
  http_req_duration: ["p(95)<500", "p(99)<1000"],
};
