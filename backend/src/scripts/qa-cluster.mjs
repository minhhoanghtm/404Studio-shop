import cluster from "node:cluster";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import { validateQaTargetConfig } from "../common/qa/qaIsolationGuard.js";

export function parseQaClusterConfig(env = process.env) {
  if (env.APP_ENV !== "qa" || env.QA_E2E_ENABLED !== "true") {
    throw new Error("QA cluster requires APP_ENV=qa and QA_E2E_ENABLED=true");
  }
  const workers = Number(env.QA_CLUSTER_WORKERS || 2);
  if (!Number.isInteger(workers) || workers < 2 || workers > 4) {
    throw new Error("QA_CLUSTER_WORKERS must be an integer from 2 to 4");
  }
  return { workers };
}

export async function startQaCluster() {
  const { workers } = parseQaClusterConfig();
  validateQaTargetConfig();
  if (!cluster.isPrimary) {
    await import("../server.js");
    return;
  }

  cluster.schedulingPolicy = cluster.SCHED_RR;
  cluster.setupPrimary({ exec: fileURLToPath(new URL("../server.js", import.meta.url)) });
  let stopping = false;
  const recentRestarts = [];
  const fork = () => cluster.fork({ QA_CLUSTER_API_ONLY: "1", NODE_ENV: "qa" });

  cluster.on("exit", (worker, code, signal) => {
    if (stopping) return;
    const now = Date.now();
    while (recentRestarts.length && now - recentRestarts[0] > 60_000) recentRestarts.shift();
    recentRestarts.push(now);
    if (recentRestarts.length > 5) {
      console.error("QA cluster restart limit exceeded; stopping all workers");
      stop("restart-limit");
      return;
    }
    console.warn(`QA worker ${worker.process.pid} exited (${code ?? signal}); restarting`);
    fork();
  });
  cluster.on("message", (_worker, message) => {
    if (message?.type === "qa-worker-metrics") {
      console.log(JSON.stringify(message));
      return;
    }
    if (message?.type === "cache:invalidate") {
      for (const w of Object.values(cluster.workers)) {
        w?.send?.(message);
      }
    }
  });

  const stop = (signal) => {
    if (stopping) return;
    stopping = true;
    console.log(`QA cluster stopping (${signal})`);
    for (const worker of Object.values(cluster.workers)) worker?.process.kill("SIGTERM");
    const timeout = setTimeout(() => process.exit(1), 10_000);
    timeout.unref();
    cluster.disconnect(() => {
      clearTimeout(timeout);
      process.exit(signal === "restart-limit" ? 1 : 0);
    });
  };
  process.once("SIGINT", () => stop("SIGINT"));
  process.once("SIGTERM", () => stop("SIGTERM"));

  console.log(`QA API-only cluster starting ${workers} workers on ${os.availableParallelism()} logical CPUs`);
  for (let i = 0; i < workers; i += 1) fork();
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  startQaCluster().catch((error) => {
    console.error(`QA cluster refused startup: ${error.message}`);
    process.exitCode = 1;
  });
}
