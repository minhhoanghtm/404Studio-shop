import { assertSafeTarget } from "../config.js";
import { LOAD_THRESHOLDS } from "../helpers/thresholds.js";
import { runCustomerJourney, setupJourneyContext } from "../helpers/journey.js";
import { buildPerformanceSummary } from "../helpers/report.js";

assertSafeTarget();

const d = __ENV.LOAD_STAGE_DURATION || "2m";
const dRamp = __ENV.LOAD_RAMP_DURATION || "1m";

export const options = {
  stages: [
    { duration: dRamp, target: 50 },
    { duration: d, target: 100 },
    { duration: d, target: 200 },
    ...(__ENV.LOAD_SKIP_HIGH === "true"
      ? []
      : [
          { duration: d, target: 300 },
          { duration: d, target: 500 },
        ]),
    { duration: dRamp, target: 0 },
  ],
  thresholds: LOAD_THRESHOLDS,
};

export function setup() {
  return setupJourneyContext();
}

export default function (ctx) {
  runCustomerJourney(ctx, { includeAuth: true });
}

export function handleSummary(data) {
  return buildPerformanceSummary("load", data);
}
