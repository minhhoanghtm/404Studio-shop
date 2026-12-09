# Cloudflare Workers Deployment Report — 404Studio

**Worker Name:** `404studio-shop`  
**Frontend Production URL:** https://404studio-shop.minhhoanghtm-2004.workers.dev  
**Git Integration:** `minhhoanghtm/404Studio-shop` (branch `main`)

---

## 1. Cấu hình Workers Static Assets

- **Root directory:** `/`
- **Build command:** `npm --prefix frontend ci && npm --prefix frontend run build`
- **Deploy command:** `npx wrangler deploy`
- **Build output directory:** `frontend/dist` (khai báo trong [wrangler.jsonc](file:///d:/Project/404Studio/wrangler.jsonc))
- **SPA fallback:** `not_found_handling: "single-page-application"` trong [wrangler.jsonc](file:///d:/Project/404Studio/wrangler.jsonc)
- **Wrangler dependency:** Đã cài `wrangler@^4.171.1` vào `devDependencies` của [package.json](file:///d:/Project/404Studio/package.json)
- **Source maps:** Đã tắt (`build.sourcemap: false`) trong [frontend/vite.config.ts](file:///d:/Project/404Studio/frontend/vite.config.ts)

---

## 2. Lỗi đã khắc phục

1. **Lỗi `Code: 100324` (`Invalid _redirects configuration: Line 1: Infinite loop detected in this rule`):**
   - **Nguyên nhân:** File `frontend/public/_redirects` chứa `/* /index.html 200` (dành cho Cloudflare Pages) bị copy vào `frontend/dist/_redirects`, xung đột với Workers Static Assets và `wrangler.jsonc`.
   - **Khắc phục:** Đã xóa `frontend/public/_redirects` trong commit `6456b5a`, giữ SPA fallback qua `not_found_handling: "single-page-application"`.
2. **Thiếu biến môi trường lúc build (`Missing VITE_API_URL`):**
   - **Nguyên nhân:** Ban đầu Cloudflare Builds chưa cấu hình `VITE_API_URL` và `VITE_WS_URL`, khiến `client-*.js` ném lỗi `Missing VITE_API_URL or VITE_API_BASE_URL environment variable.`.
   - **Khắc phục:** Đã thêm vào `404studio-shop -> Settings -> Builds -> Variables and secrets`:
     - `VITE_API_URL = https://four04studio-shop.onrender.com`
     - `VITE_WS_URL = https://four04studio-shop.onrender.com`
   - **Triển khai:** Build `#9e7c2002` (Version `566d39fe`, 100% traffic) thành công, sau đó tự động cập nhật theo commit `807977f` (bundle mới `/assets/index-DMCOn-zy.js`).

---

## 3. Xác minh thực tế

- `GET https://404studio-shop.minhhoanghtm-2004.workers.dev/` → `200 OK`
- `GET https://404studio-shop.minhhoanghtm-2004.workers.dev/products` (refresh trực tiếp) → `200 OK` (`text/html`)
- `frontend/dist/_redirects` → Không tồn tại (`False`)
- File `.map` trong assets → Không tồn tại
