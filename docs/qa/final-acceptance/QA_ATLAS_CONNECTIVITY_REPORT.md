# QA Atlas connectivity report — 2026-12-12

- Workflow: `.github/workflows/qa-atlas-connectivity.yml` (final form: `workflow_dispatch` only, `contents: read`, 5-minute timeout, Node 22). Probe: `scripts/qa-atlas-connectivity.mjs` (never prints the URI, username, password or raw driver messages).
- Branch: `qa/atlas-connectivity` (not merged; PR #8 untouched). A temporary branch/path-limited `push` trigger was used only to run it, then removed. The `main`-only `workflow_dispatch` limitation (404 on non-default branch) is why.
- First run [48989567615](https://github.com/minhhoanghtm/404Studio-shop/actions/runs/48989567615): FAIL only at the isolation step, because the probe did not recognise Atlas's "not allowed to do action" error as a permission denial. Secret, TLS, auth and write checks passed. Fixed in the probe (`03d4684`).
- Passing run [48989622830](https://github.com/minhhoanghtm/404Studio-shop/actions/runs/48989622830) at `03d4684`:

| Criterion | Result |
|---|---|
| `QA_SECRET_VALIDATION` | PASS (non-empty, `mongodb+srv`, host `cluster0.i4catzj.mongodb.net`, user `atelier_verite_qa`, database `atelier_verite_qa`) |
| TLS connection / authentication | PASS |
| `QA_WRITE_PERMISSION` | VERIFIED (temporary doc in `__qa_connectivity_probe` inserted, read back, deleted; `cleanup = done`) |
| `QA_DATABASE_ISOLATION` | VERIFIED (read on database `test` denied) |
| `QA_ATLAS_CONNECTIVITY` | PASS |

No Production database and no business data were accessed or changed. CI, k6 and release workflows were not run.

Limits: isolation was shown by one denied read on `test`, not an exhaustive permission audit. The Atlas IP access list was sufficient for GitHub-hosted runners in this run.
