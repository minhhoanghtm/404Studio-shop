import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "../..");

test("Production guard: /api/auth/dev/reset-rate-limits and /dev/latest-otp are NOT mounted when NODE_ENV=production", () => {
  const script = `
    import express from 'express';
    import request from 'supertest';
    import authRouter from './src/modules/auth/auth.route.js';
    const app = express();
    app.use('/api/auth', authRouter);
    const r1 = await request(app).post('/api/auth/dev/reset-rate-limits');
    const r2 = await request(app).get('/api/auth/dev/latest-otp');
    if (r1.status !== 404 || r2.status !== 404) {
      console.error('UNEXPECTED_STATUS', r1.status, r2.status);
      process.exit(1);
    }
    console.log('PROD_DEV_ROUTES_404_OK');
    process.exit(0);
  `;
  const res = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
    cwd: backendRoot,
    env: {
      ...process.env,
      NODE_ENV: "production",
      ACCESS_TOKEN_SECRET: "prod-check-access-secret-32chars-12345",
      REFRESH_TOKEN_SECRET: "prod-check-refresh-secret-32chars-12345",
      ACTION_SECRET: "prod-check-action-secret-32chars-12345",
      OTP_SECRET: "prod-check-otp-secret-32chars-12345",
    },
    encoding: "utf8",
  });
  assert.equal(res.status, 0, `stderr: ${res.stderr} stdout: ${res.stdout}`);
  assert.match(res.stdout, /PROD_DEV_ROUTES_404_OK/);
});
