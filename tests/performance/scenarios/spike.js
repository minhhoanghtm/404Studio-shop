import { assertSafeTarget } from "../config.js";
import { SPIKE_THRESHOLDS } from "../helpers/thresholds.js";
import { runCustomerJourney, setupJourneyContext } from "../helpers/journey.js";
import { buildPerformanceSummary } from "../helpers/report.js";

assertSafeTarget();

const peakVus = Number(__ENV.SPIKE_PEAK_VUS || 350);
const holdDur = __ENV.SPIKE_HOLD_DURATION || "1m";

export const options = {
  stages: [
    { duration: "10s", target: 10 },
    { duration: "5s", target: peakVus },
    { duration: holdDur, target: peakVus },
    { duration: "10s", target: 10 },
    { duration: "10s", target: 10 },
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
