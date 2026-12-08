import { assertSafeTarget } from "../config.js";
import { SMOKE_THRESHOLDS } from "../helpers/thresholds.js";
import { runCustomerJourney, setupJourneyContext } from "../helpers/journey.js";
import { buildPerformanceSummary } from "../helpers/report.js";

assertSafeTarget();

export const options = {
  vus: Number(__ENV.SMOKE_VUS || 3),
  duration: __ENV.SMOKE_DURATION || "30s",
  thresholds: SMOKE_THRESHOLDS,
};

export function setup() {
  return setupJourneyContext();
}

export default function (ctx) {
  runCustomerJourney(ctx, { includeAuth: true });
}

export function handleSummary(data) {
  return buildPerformanceSummary("smoke", data);
}
