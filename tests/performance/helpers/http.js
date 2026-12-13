import http from "k6/http";
import { check } from "k6";

export function buildHeaders(token = "") {
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

let loggedFailures = 0;

export function getJson(url, { tag = "request", token = "", expectedStatuses = [200] } = {}) {
  const res = http.get(url, {
    headers: buildHeaders(token),
    tags: { endpoint: tag },
    timeout: "15s",
  });

  const statusOk = expectedStatuses.includes(res.status);
  if (!statusOk && loggedFailures < 10) {
    loggedFailures += 1;
    console.error(`[k6-fail] tag=${tag} status=${res.status} url=${url} error=${res.error || ""}`);
  }

  const ok = check(res, {
    [`${tag}: status ok`]: () => statusOk,
    [`${tag}: valid json`]: (r) => {
      if (r.status === 204) return true;
      try {
        JSON.parse(r.body);
        return true;
      } catch {
        return false;
      }
    },
  });

  return { res, ok };
}
