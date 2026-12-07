import { assertSafeTarget } from "../config.js";
import { STRESS_THRESHOLDS } from "../helpers/thresholds.js";
import { runCustomerJourney, setupJourneyContext } from "../helpers/journey.js";
import { buildPerformanceSummary } from "../helpers/report.js";

assertSafeTarget();

export const options = {
  stages: [
    { duration: "1m", target: 100 },
    { duration: "2m", target: 250 },
    { duration: "2m", target: 400 },
    { duration: "2m", target: 600 },
    { duration: "2m", target: 800 },
    { duration: "1m", target: 0 },
  ],
  thresholds: STRESS_THRESHOLDS,
};

export function setup() {
  return setupJourneyContext();
}

export default function (ctx) {
  runCustomerJourney(ctx, { includeAuth: false });
}

export function handleSummary(data) {
  return buildPerformanceSummary("stress", data);
}
