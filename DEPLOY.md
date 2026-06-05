# 🚀 Deploy Consistency Forge — Step-by-Step Guide

Your habit tracker with auth will be hosted for **free** on [Railway](https://railway.app).  
Once live, you can open it on your phone, laptop, or anywhere — and your data syncs.

---

## What You Need
- A [GitHub](https://github.com) account (free)
- A [Railway](https://railway.app) account (free, sign in with GitHub)

---

## Step 1 — Push Your Code to GitHub

1. Go to [github.com/new](https://github.com/new) and create a new **private** repository (e.g. `consistency-forge`).
2. On your local machine, open a terminal in this project folder:

```bash
git init
git add .
git commit -m "Initial commit — Consistency Forge with auth"
git remote add origin https://github.com/YOUR_USERNAME/consistency-forge.git
git push -u origin main
```

---

## Step 2 — Deploy on Railway

1. Go to [railway.app](https://railway.app) → click **New Project**
2. Select **Deploy from GitHub repo** → choose `consistency-forge`
3. Railway will auto-detect it's a Node.js app and deploy it.
4. Click on your service → **Variables** tab → add:

```
JWT_SECRET = some-long-random-string-change-this-123!
```

   (Generate a strong secret: open terminal and run `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`)

5. Railway will restart automatically. Go to **Settings → Domains** and click **Generate Domain**.
6. Your app is live at something like: `https://consistency-forge-production.up.railway.app` 🎉

---

## Step 3 — Persistent Storage (Important!)

Railway's file system is **ephemeral** — it resets on redeploy. To keep your database across deploys:

1. In your Railway project, click **New** → **Add a Volume**
2. Mount it at path: `/app/data`
3. In `server.js`, change `DB_PATH` to:
   ```js
   const DB_PATH = path.join('/app/data', 'data.db');
   ```
4. Commit and push this change — Railway will redeploy automatically.

> **Alternative (even simpler):** Use Railway's free PostgreSQL plugin instead of SQLite. But SQLite with a volume works great for personal use.

---

## Accessing From Your Phone

Once deployed, just open the Railway URL in your phone's browser:
- **Android**: Open Chrome → open the URL → tap `⋮ → Add to Home Screen` for an app-like icon.
- **iPhone**: Open Safari → open the URL → tap `Share → Add to Home Screen`.

Now Consistency Forge works like a native app on your phone! 📱

---

## Updating the App Later

Whenever you make changes:
```bash
git add .
git commit -m "Update: <describe your change>"
git push
```
Railway redeploys automatically within ~30 seconds.

---

## Security Notes

- Change `JWT_SECRET` in Railway's environment variables (never leave it as the default).
- Your passwords are hashed with PBKDF2 (100,000 iterations) — secure and no library dependency.
- The server uses path traversal protection for all static file requests.
