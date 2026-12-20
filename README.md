---
title: Bank of America Digital Banking Demo
emoji: 🏦
colorFrom: blue
colorTo: red
sdk: docker
app_port: 7860
pinned: false
short_description: Next.js + Prisma mock digital banking demo
---

# Bank of America — Digital Banking (Demo)

A responsive, full-stack digital banking demo built with **Next.js (App Router) + TypeScript + Prisma + SQLite + Tailwind CSS**, with mocked core-banking, identity/KYC, OTP and notification services.

> This is a demonstration app with mock banking services. It is not a real bank and must not be used with real financial data.

## Demo accounts

| Role | Email | Password |
| --- | --- | --- |
| Customer (Ali Khan) | `ali@dbs.pk` | `Ali@12345` |
| Customer (Sara Ahmed) | `sara@dbs.pk` | `Sara@12345` |
| Operations | `ops@dbs.pk` | `Ops@12345` |
| Admin | `admin@dbs.pk` | `Admin@123` |

Ali's bank account ID: `PKDBS1000000001` (Savings, PKR 150,000)  
Sara's bank account ID: `PKDBS2000000001` (Current, PKR 250,000)

Use Ali and Sara in two browser sessions/tabs to try same-bank transfers end-to-end (including OTP confirmation, debit/credit in the mock CBS, notifications, and audit logs).

## Features

- Registration with profile photo, login, role-based access (Customer / Operations / Admin)
- Account opening application, document upload (CNIC front/back), mock KYC verification, operations review and approval
- Mock CBS account creation and activation on approval
- Beneficiaries, bank-ID based transfers with idempotency and OTP confirmation
- Transfer history, in-app notifications, audit logs
- Admin account management (add balance, freeze/unfreeze, close, delete)
- Mobile-optimized UI

## Run locally

```bash
npm install
npx prisma db push
npm run dev
```

Open <http://localhost:3001>. Demo data is seeded automatically on first dashboard load (or via `GET /api/admin/seed`).

## Run with Docker

```bash
docker build -t dbs-demo .
docker run -p 7860:7860 -v dbs_data:/data dbs-demo
```

Open <http://localhost:7860>.

Environment variables:

| Variable | Default | Notes |
| --- | --- | --- |
| `DATABASE_URL` | `file:/data/demo.db` | SQLite database location; `/data` is the persistent storage mount on Hugging Face Spaces |
| `AUTH_SECRET` | random per container | Set a fixed value in Space secrets to keep sessions valid across restarts |
| `PORT` | `7860` | Must match the Space `app_port` |

The container applies the Prisma schema, seeds the demo data, and starts Next.js on port `7860`.

## Deploy on Render (free Docker web service)

The repository includes a Render Blueprint (`render.yaml`) that creates a free Docker web service on port `$PORT` (Render injects `PORT`). The container applies the Prisma schema, seeds the demo data and starts Next.js.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Haris-Ahmed83/bank-of-america-dbs-demo)

Or via the Render API / dashboard:

1. Create a new **Web Service** from the public repository `https://github.com/Haris-Ahmed83/bank-of-america-dbs-demo`.
2. Runtime: **Docker**; Dockerfile path: `./Dockerfile`; plan: **Free**.
3. Set `AUTH_SECRET` to any long random string (the Blueprint generates one automatically).
4. Deploy. Render sets `PORT`; SQLite lives at `/data/demo.db` inside the container (ephemeral on the free plan) and demo data is seeded automatically.

On the free plan the service sleeps after 15 minutes without traffic and wakes on the next request (~1 minute). The database resets to the seeded demo data whenever the service restarts or redeploys.

## Deploy on Hugging Face Spaces

1. Create a new **Docker** Space (blank template) under your account.
2. Push this repository to the Space remote (`main` branch).
3. The Space builds from `Dockerfile`, exposes port `7860`, and runs the app.
4. Optional: add `AUTH_SECRET` as a Space secret and enable persistent storage so the SQLite database and uploaded files survive restarts.

Note: without persistent storage, the demo database resets to the seeded demo state whenever the Space restarts or rebuilds. Profile photos and uploaded documents are stored on local disk (`.data/uploads`) and are also reset on restart.
