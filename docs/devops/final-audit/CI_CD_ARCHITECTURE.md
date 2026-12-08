# CI/CD ARCHITECTURE — 404STUDIO

## Các Workflow hiện có (`.github/workflows/`)
1. **`ci.yml` (`CI Quality Gates & Security`):**
   - **Triggers:** `push` và `pull_request` tới `main`, `master`, `develop`, `ci/**`, plus `workflow_dispatch`.
   - **Concurrency:** `group: ${{ github.workflow }}-${{ github.ref }}`, `cancel-in-progress: true`.
   - **Permissions:** `contents: read` (least privilege).
   - **Pipeline DAG:**
     - Nhánh song song 1: `security` (Gitleaks + Hardcoded ports + Frontend `npm audit`), `ai-service`, `backend` (isolated Redis + lint + Jest + Node tests), `frontend` (Oxlint + `tsc -b` + Vitest + Vite build + bundle secret check).
     - Nhánh phụ thuộc: `backend-atomicity` (`needs: [backend]`), `dev-startup-smoke` (`needs: [frontend, backend]`), `playwright-e2e` (`needs: [frontend, backend]`), `docker-build` (`needs: [frontend, backend, ai-service]`).
2. **`performance-k6.yml` (`Performance Testing (Grafana k6)`):**
   - **Trigger:** Chỉ `workflow_dispatch` (thủ công, không bao giờ tự chạy tải lên Production).
3. **`release.yml`:** Quy trình phát hành theo tag/release.
