# Deploy Trio of Rules to Render.com (Free Tier)

This standalone folder contains **only** the playable game (`game/`), the zero-dependency Node.js HTTP + WebSocket multiplayer server (`server/`), and Render/Docker configuration — with **zero** personal paths, `.env` files, or secrets.

## 1. Protect Your Email Privacy on GitHub (Recommended)
Before pushing to GitHub, use GitHub's privacy noreply email so your personal email never appears in commit history:
1. On GitHub: **Settings → Emails** → check **Keep my email addresses private** and copy your `<ID>+<username>@users.noreply.github.com` address.
2. Initialize git inside this folder with your noreply email:
```powershell
git init
git config user.name "YourGitHubUsername"
git config user.email "<ID>+<username>@users.noreply.github.com"
git add .
git commit -m "Initial deploy: Trio of Rules"
```
3. Create a new GitHub repository (Public or Private — Render supports both!) and push:
```powershell
git branch -M main
git remote add origin https://github.com/<YourGitHubUsername>/trio-of-rules.git
git push -u origin main
```

## 2. Deploy on Render.com (3 Clicks)
1. Sign in to [Render.com](https://render.com) with GitHub.
2. Click **New + → Blueprint**, select your `trio-of-rules` repository, and click **Apply**.
   - *(Alternatively: **New + → Web Service** → select repo → Runtime: **Node**, Build Command: leave blank, Start Command: `node server/index.mjs`, Instance Type: **Free**, Health Check Path: `/health`.)*
3. Wait ~1 minute until status shows **Live**, then open your `https://trio-of-rules.onrender.com` URL!

## 3. Verify Live Multiplayer
- Open the live HTTPS URL in **two browser tabs or two devices**.
- Click **Multiplayer** → **Create Co-op Room** or **Create Party vs Boss** → share the 4-character Room Code.
- The client automatically connects over encrypted **`wss://`** with a **25-second WebSocket heartbeat** so active matches stay connected.

> **Free Tier Note:** Render Free services spin down after ~15 minutes with no visitors. The first visitor after sleep waits ~30–50 seconds for the server to wake up, and any abandoned in-memory rooms are cleared on spin-down.
