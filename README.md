# GHK Bingo Event Display

A premium, real-time Public Event Display Page for a corporate Bingo event — designed for projection on the main stage screen.

**Aesthetic:** Deep navy + refined gold, elegant Playfair Display typography, glassmorphism cards, stage-ready large numbers.

## Features

- **Public Display** (read-only, full-screen ready)
  - Large QR code for player registration
  - Massive gold current number with subtle glow
  - Called-number history
  - Separate Grand Prize (Top 3) and Medium Prize (next 15) lists
  - Real-time updates via Server-Sent Events

- **Player Registration**
  - Enter full name → receive a unique 5×5 e-Bingo card
  - Live number marking
  - Claim Bingo (server-validated)

- **MC Dashboard** (password protected)
  - Default password: `GHKBingo2026`
  - Enter & confirm physical numbers (duplicate prevention)
  - Correct the latest number with audit trail
  - Close registration
  - Approve / reject claims
  - Remove winners (ranking adjusts automatically)

## Ranking Rules
- Maximum 18 winners
- Top 3 = Grand Prize, next 15 = Medium Prize
- Ranked by **server timestamp** of the first valid claim
- Only MC-confirmed numbers count
- One prize per player

---

## Run Locally

```bash
node server.js
```

- Public Display: http://localhost:3000/
- Registration: http://localhost:3000/register.html
- MC Dashboard: http://localhost:3000/mc.html

### Test with 500 players
```bash
node simulate.js
```

---

## Deploy as a Real Website

The app is ready to deploy to any Node.js host. Recommended free/easy options:

### Option 1: Render (easiest free tier)
1. Go to [render.com](https://render.com) → New → Web Service.
2. Connect this GitHub repo.
3. Settings:
   - **Build Command:** leave blank (or `npm install`)
   - **Start Command:** `node server.js`
   - **Environment:** Node
4. Deploy. Render gives you a public URL like `https://your-app.onrender.com`.
5. Note: Free tier sleeps after ~15 minutes of inactivity (wakes in ~1 minute).

### Option 2: Railway
1. Go to [railway.app](https://railway.app) → New Project → Deploy from GitHub.
2. It auto-detects Node and runs `node server.js`.
3. You get a public URL immediately.

---

## Files
- `server.js` — Pure Node.js server (no external dependencies)
- `public/index.html` — Public stage display
- `public/register.html` — Player registration + card
- `public/mc.html` — MC control panel
- `public/css/style.css` — Premium aesthetic styles
- `simulate.js` — 500-player uniqueness test

State is in-memory (resets on restart) — perfect for a single evening event.
