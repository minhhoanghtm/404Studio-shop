import { assertSafeTarget } from "../config.js";
import { SOAK_THRESHOLDS } from "../helpers/thresholds.js";
import { runCustomerJourney, setupJourneyContext } from "../helpers/journey.js";
import { buildPerformanceSummary } from "../helpers/report.js";

assertSafeTarget();

export const options = {
  stages: [
    { duration: __ENV.SOAK_RAMP_DURATION || "2m", target: Number(__ENV.SOAK_VUS || 50) },
    { duration: __ENV.SOAK_DURATION || "30m", target: Number(__ENV.SOAK_VUS || 50) },
    { duration: __ENV.SOAK_COOLDOWN_DURATION || "1m", target: 0 },
  ],
  thresholds: SOAK_THRESHOLDS,
};

export function setup() {
  return setupJourneyContext();
}

export default function (ctx) {
  runCustomerJourney(ctx, { includeAuth: true });
}

export function handleSummary(data) {
  return buildPerformanceSummary("soak", data);
}
