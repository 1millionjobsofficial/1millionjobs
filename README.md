# 2 Million Jobs backend
Needs Node 22.13+.

    npm install
    cp .env.example .env    # set ADMIN_EMAIL and a long ADMIN_PASSWORD
    npm start               # http://localhost:3000

Live site: set PAYSTACK_SECRET_KEY, BASE_URL (https), NODE_ENV=production, remove DEV_FAKE_PAY,
and in Paystack set the webhook to BASE_URL/api/paystack/webhook.
Back up backend/data.db and backend/uploads/ (they hold personal data).

Folders: frontend/ (website), backend/ (API, database, CVs), admin/ (dashboard at /admin).
Admin login uses ADMIN_EMAIL and ADMIN_PASSWORD from .env.

Not included: password reset, agent commissions, CV builder/terms/privacy/refund pages.

## Railway (three services, all from this repo, Root Directory left as the repo root)
Build command for all three: `npm install`

| Service | Start command |
|---|---|
| Backend | `npm start` |
| Frontend | `node web/serve.js frontend` |
| Admin | `node web/serve.js admin` |

Backend variables: NODE_ENV=production, FRONTEND_URL, ADMIN_URL, ADMIN_EMAIL, ADMIN_PASSWORD,
PAYSTACK_SECRET_KEY, PROXY_SECRET. Volume mounted at /data. BASE_URL only for a custom Backend domain.
Do not set PORT or DEV_FAKE_PAY.

Frontend and Admin variables: API_URL (Backend address), API_PROXY=1, PROXY_SECRET (same as Backend).

API_PROXY=1 makes each site forward /api to the Backend, so the login cookie belongs to the site itself
and works in Safari and on iPhones. Remove it only if the sites and the API share one custom domain
(e.g. example.com and api.example.com).

Paystack webhook: <Backend address>/api/paystack/webhook
