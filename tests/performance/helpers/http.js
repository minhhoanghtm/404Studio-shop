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

export function getJson(url, { tag = "request", token = "", expectedStatuses = [200] } = {}) {
  const res = http.get(url, {
    headers: buildHeaders(token),
    tags: { endpoint: tag },
    timeout: "15s",
  });

  const ok = check(res, {
    [`${tag}: status ok`]: (r) => expectedStatuses.includes(r.status),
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
