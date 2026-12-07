import { assertSafeTarget } from "../config.js";
import { SPIKE_THRESHOLDS } from "../helpers/thresholds.js";
import { runCustomerJourney, setupJourneyContext } from "../helpers/journey.js";
import { buildPerformanceSummary } from "../helpers/report.js";

assertSafeTarget();

export const options = {
  stages: [
    { duration: "30s", target: 10 },
    { duration: "15s", target: 350 },
    { duration: "1m", target: 350 },
    { duration: "20s", target: 10 },
    { duration: "30s", target: 10 },
  ],
  thresholds: SPIKE_THRESHOLDS,
};

export function setup() {
  return setupJourneyContext();
}

export default function (ctx) {
  runCustomerJourney(ctx, { includeAuth: false });
}

export function handleSummary(data) {
  return buildPerformanceSummary("spike", data);
}
