# Branch Protection Readiness Guide

- **Target Branches:** `main`, `master`
- **Stable Required Status Check:** `Quality Gate` (defined by job `quality-gate` in `.github/workflows/ci.yml`)
- **Status:** `READY_FOR_CONFIGURATION — NOT APPLIED AUTOMATICALLY`

## Recommended GitHub Repository Settings

1. **Require a pull request before merging:**
   - Enable `Require approvals` (minimum 1 reviewer for `main` / `master`).
   - Enable `Dismiss stale pull request approvals when new commits are pushed`.
2. **Require status checks to pass before merging:**
   - Enable `Require branches to be up to date before merging`.
   - Add required status check: **`Quality Gate`** (this single central gate aggregates `security`, `frontend`, `backend`, `backend-qa-offline`, `backend-atomicity`, `docker`, `ai-service`, `e2e`, and `dev-startup-smoke`, and fails if any required job fails, is skipped, or is blocked).
3. **Prevent destructive Git operations:**
   - Disable `Allow force pushes`.
   - Disable `Allow deletions`.
4. **No silent bypass:**
   - Enable `Do not allow bypassing the above settings` (enforce for administrators or require documented emergency override).

> Note: GitHub branch protection settings are not altered by this repository commit and must be applied by a repository administrator with appropriate permissions.
