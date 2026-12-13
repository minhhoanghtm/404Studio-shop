import { assertSafeTarget } from "../config.js";
import { STRESS_THRESHOLDS } from "../helpers/thresholds.js";
import { runCustomerJourney, setupJourneyContext } from "../helpers/journey.js";
import { buildPerformanceSummary } from "../helpers/report.js";

assertSafeTarget();

const dRamp = __ENV.STRESS_RAMP_DURATION || "1m";
const dStage = __ENV.STRESS_STAGE_DURATION || "2m";
const skipExtreme = __ENV.STRESS_SKIP_EXTREME === "true";

export const options = {
  stages: [
    { duration: dRamp, target: 100 },
    { duration: dStage, target: 250 },
    { duration: dStage, target: 400 },
    ...(skipExtreme
      ? []
      : [
          { duration: dStage, target: 600 },
          { duration: dStage, target: 800 },
        ]),
    { duration: dRamp, target: 0 },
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
