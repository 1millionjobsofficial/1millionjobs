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

## Railway
1. Push this folder's contents to a private GitHub repo (package.json at the top).
2. Railway: New Project > Deploy from GitHub repo.
3. Add a volume to the service, mount path /data.
4. Variables: ADMIN_EMAIL, ADMIN_PASSWORD, PAYSTACK_SECRET_KEY, NODE_ENV=production. Do not set DEV_FAKE_PAY or PORT.
5. Settings > Networking > Generate Domain, then redeploy.
6. Custom domain: also set BASE_URL=https://yourdomain.
7. Paystack webhook: https://yourdomain/api/paystack/webhook
