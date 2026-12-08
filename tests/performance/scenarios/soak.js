import { assertSafeTarget } from "../config.js";
import { SOAK_THRESHOLDS } from "../helpers/thresholds.js";
import { runCustomerJourney, setupJourneyContext } from "../helpers/journey.js";
import { buildPerformanceSummary } from "../helpers/report.js";

assertSafeTarget();

export const options = {
  stages: [
    { duration: "2m", target: 50 },
    { duration: __ENV.SOAK_DURATION || "30m", target: 50 },
    { duration: "1m", target: 0 },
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
