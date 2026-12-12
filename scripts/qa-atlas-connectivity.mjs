// QA Atlas connectivity probe. Never prints the URI, username, password or raw driver messages.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const EXPECTED_HOST = "cluster0.i4catzj.mongodb.net";
const EXPECTED_USER = "atelier_verite_qa";
const EXPECTED_DB = "atelier_verite_qa";
const results = {};
const report = (k, v) => {
  results[k] = v;
  console.log(`${k} = ${v}`);
};
const fail = (k, why) => {
  report(k, "FAIL");
  console.error(`FAILED: ${why}`);
  console.log("QA_ATLAS_CONNECTIVITY = FAIL");
  process.exit(1);
};

const uri = process.env.QA_SHARED_MONGO_URI || "";
if (!uri.trim()) fail("QA_SECRET_VALIDATION", "secret missing or empty");

let u;
try {
  u = new URL(uri.trim());
} catch {
  fail("QA_SECRET_VALIDATION", "URI is not parseable");
}
if (u.protocol !== "mongodb+srv:") fail("QA_SECRET_VALIDATION", `scheme must be mongodb+srv (got ${u.protocol})`);
if (u.hostname.toLowerCase() !== EXPECTED_HOST) fail("QA_SECRET_VALIDATION", "host is not the configured QA cluster");
if (decodeURIComponent(u.username) !== EXPECTED_USER) fail("QA_SECRET_VALIDATION", "username is not the QA user");
if (!u.password) fail("QA_SECRET_VALIDATION", "password missing");
const dbName = decodeURIComponent(u.pathname.replace(/^\//, ""));
if (dbName !== EXPECTED_DB) fail("QA_DATABASE_ISOLATION", "database in URI is not the QA database");
report("QA_SECRET_VALIDATION", "PASS");

const here = path.dirname(fileURLToPath(import.meta.url));
const req = createRequire(path.join(here, "..", "backend", "package.json"));
const mongoose = req("mongoose");
const { MongoClient } = mongoose.mongo;

const classify = (e) => {
  const m = `${e?.name || ""} ${e?.code || ""} ${e?.codeName || ""} ${e?.message || ""}`.toLowerCase();
  if (/enotfound|querysrv|econnrefused.*dns|getaddrinfo/.test(m)) return "DNS";
  if (/ssl|tls|certificate|handshake/.test(m)) return "TLS";
  if (/authentication failed|bad auth|auth.*fail|code 18|scram/.test(m)) return "CREDENTIALS";
  if (/not authorized|not allowed to do action|unauthorized|code 13|code 8000|atlaserror|requires authentication/.test(m)) return "DATABASE_PERMISSIONS";
  if (/server selection|timed out|timeout|etimedout|whitelist|ip.*access/.test(m)) return "IP_ACCESS_LIST_OR_NETWORK";
  return "UNKNOWN";
};

const client = new MongoClient(uri.trim(), { tls: true, serverSelectionTimeoutMS: 20000, appName: "qa-atlas-connectivity" });
const probeId = `ci_probe_${process.env.GITHUB_RUN_ID || Date.now()}`;
let coll;
try {
  try {
    await client.connect();
    await client.db(EXPECTED_DB).command({ ping: 1 });
    report("QA_TLS_CONNECTION", "PASS");
    report("QA_AUTHENTICATION", "PASS");
  } catch (e) {
    fail("QA_ATLAS_CONNECTIVITY", `connect/auth error category=${classify(e)}`);
  }
  coll = client.db(EXPECTED_DB).collection("__qa_connectivity_probe");
  try {
    await coll.insertOne({ _id: probeId, createdAt: new Date(), purpose: "connectivity-probe" });
    const found = await coll.findOne({ _id: probeId });
    if (!found) throw new Error("read-after-write returned nothing");
    report("QA_WRITE_PERMISSION", "VERIFIED");
  } catch (e) {
    fail("QA_WRITE_PERMISSION", `read/write error category=${classify(e)}`);
  } finally {
    try {
      await coll.deleteOne({ _id: probeId });
      console.log("cleanup = done");
    } catch {
      console.error("cleanup = FAILED (probe doc left in QA db only)");
    }
  }
  // Isolation: the QA user must NOT be able to read another database.
  try {
    await client.db("admin").command({ listCollections: 1 }).catch(() => {});
    const other = client.db("test").collection("__qa_isolation_probe");
    await other.findOne({});
    fail("QA_DATABASE_ISOLATION", "QA user could read a non-QA database (over-privileged)");
  } catch (e) {
    if (classify(e) === "DATABASE_PERMISSIONS" || /not authorized|unauthorized|code 13/i.test(`${e?.message} ${e?.code}`)) {
      report("QA_DATABASE_ISOLATION", "VERIFIED");
    } else if (e?.__isFail) {
      throw e;
    } else {
      fail("QA_DATABASE_ISOLATION", `unexpected category=${classify(e)} name=${e?.name} code=${e?.code} codeName=${e?.codeName}`);
    }
  }
  report("QA_ATLAS_CONNECTIVITY", "PASS");
} finally {
  await client.close().catch(() => {});
}
