# AMF for Business — Free Hosting Setup Guide (GitHub + Neon DB + Render)

Your API keys and passwords stay private in `.env` (locally) and **Render Environment Variables** (in production). Because `.gitignore` blocks `.env` and `.local-data/`, no secrets will be uploaded to GitHub.

---

## 1. Accounts to Register First (All Free)

1. **GitHub** (`https://github.com`) — hosts your source code repository.
2. **Neon** (`https://neon.tech`) — **free forever PostgreSQL database** (0.5 GB storage, SSL included, does **not** expire after 30 days unlike Render's free Postgres).
   - After signing in, create a project (e.g. `amf-for-business`).
   - Copy your **Connection String** (starts with `postgresql://...`). This is your `DATABASE_URL`.
3. **Render** (`https://render.com`) — hosts the Node backend + built React frontend together on a free Web Service.
   - Sign up using **Continue with GitHub** so Render can read your repository automatically.

*(You already have Brevo, Flutterwave, and WhoGoHost API keys inside your local `.env` file.)*

---

## 2. Push Your Code to GitHub (Safely)

From inside `c:\xampp\htdocs\mile\source` (or your copied folder):

```bash
git init
git add .
git status   # Confirm .env and .local-data are NOT listed!
git commit -m "Initial AMF for Business production setup"
git branch -M main
git remote add origin https://github.com/<YOUR-USERNAME>/<YOUR-REPO>.git
git push -u origin main
```

---

## 3. Deploy on Render

1. In Render, click **New +** → **Web Service** (or **Blueprint** to auto-read `render.yaml`).
2. Connect your GitHub repository.
   - If you pushed the `source` folder itself as the repo root: leave **Root Directory** blank.
   - If you pushed the parent `mile` folder: set **Root Directory** to `source`.
3. Verify settings:
   - **Runtime**: `Node`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
4. Open **Environment** (Environment Variables) in Render and add the keys from your local `.env`:
   - `DATABASE_URL` = *(your Neon `postgresql://...` connection string)*
   - `AMF_ADMIN_KEY` = *(from `.env` — change anytime in Render)*
   - `SITE_URL` = `https://<your-service-name>.onrender.com`
   - `FLUTTERWAVE_PUBLIC_KEY` = *(from `.env`)*
   - `FLUTTERWAVE_SECRET_KEY` = *(from `.env`)*
   - `FLUTTERWAVE_ENCRYPTION_KEY` = *(from `.env`)*
   - `EMAIL_PROVIDER` = `brevo`
   - `EMAIL_API_KEY` = *(from `.env`)*
   - `EMAIL_FROM` = *(from `.env`)*
   - `WHOGOHOST_API_URL` = `https://www.whogohost.com/host/modules/addons/DomainsReseller/api/index.php`
   - `WHOGOHOST_EMAIL` = *(from `.env`)*
   - `WHOGOHOST_API_KEY` = *(from `.env`)*
   - `WHOGOHOST_NS1` = `ns1.whogohost.com`
   - `WHOGOHOST_NS2` = `ns2.whogohost.com`
   - `WHOGOHOST_SANDBOX` = `false`
   - `AMF_BANK_NAME`, `AMF_BANK_ACCOUNT_NAME`, `AMF_BANK_ACCOUNT_NUMBER`
   - `AMF_CUSTOM_DOMAIN_CNAME` = *(your Render hostname once deployed, e.g. `your-app.onrender.com`, or your primary domain)*
5. Click **Create Web Service**. Once live, open `https://<your-service>.onrender.com/api/health` and confirm it returns `{"ok":true,"db":"postgres"}`.

---

## Note on Scheduled Emails (Cron)
On Render's free tier, external free cron services like **cron-job.org** (`https://cron-job.org`) can optionally ping your app if needed, and Render automatically keeps your PostgreSQL records and uploaded product/banner images persisted in Neon (`kv_records` and `kv_storage`).
