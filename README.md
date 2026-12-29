# CloudPulse

CloudPulse detects a failing service, explains it with measured evidence, and gives a recovery checklist that the monitor verifies itself.

## What problem it solves

Engineering teams often know that a service is failing but still need to search several systems to understand the cause and decide what to do. CloudPulse combines real HTTP health checks, latency and uptime history, incident detection, evidence-based explanations, alerts, and recovery verification in one small reliability control plane.

## Run the complete stack

Requirements: Node.js 22.18+ and Docker Desktop with the Linux engine running.

```bash
npm install
docker compose up --build
```

Open `http://localhost:4000`. The API container serves the built React frontend. The same stack includes PostgreSQL and the demo service at `http://localhost:4101`.

Create an account, add `http://demo:4101/health` when using the Compose API, then open `http://localhost:4101/break`. After about three bad checks an incident opens. Open `http://localhost:4101/fix`; after three good checks the incident resolves.

For local hot reload instead of the production-like container:

```bash
cp .env.example .env
npm install
docker compose up -d db demo
npm run dev
```

The Vite UI is at `http://localhost:5173` and the API is at `http://localhost:4000`.

## How it works

The monitor checks due services every second. A failed or slower-than-1500ms check is bad. Three bad checks open an incident and three good checks resolve it. Two recovery steps are intentionally completed only by real measurements so a responder cannot mark the system healthy without observing recovery.

## Features

- Postmortem export: download a Markdown report with timeline, impact and evidence for any incident
- Public status page at `/status/<id>` showing service status and 24h uptime (service URLs are never shown)
- Alerts by webhook (Slack, Discord, any URL), email (SMTP) or Telegram bot

- PostgreSQL-backed users, sessions, services, checks, incidents, and recovery steps
- Real HTTP and HTTPS checks with timeout handling and private-address protection
- Availability, P95 latency, uptime history, and seven-day check retention
- Deterministic root-cause hints with measured evidence
- Automatic incident opening and recovery
- Slack/Discord webhook testing and notifications
- Built-in demo service and failure controls
- Responsive React dashboard and landing page
- Docker Compose one-command local stack
- Render Docker deployment manifest

## Deploy

Push the repository to GitHub and create a Render Blueprint from `render.yaml`. The current deployment intentionally keeps the monitor in the API process to stay simple and easy to explain. For a higher-scale deployment, split `startMonitor` into a background worker and add Redis-based distributed locks before running multiple monitor instances.

Keep `ALLOW_PRIVATE_URLS` disabled in production. Free web services can sleep, so use an always-on plan if continuous monitoring is required.


## Push to GitHub

```bash
git init
git add .
git commit -m "CloudPulse reliability platform"
git branch -M main
git remote add origin <your-repo-url>
git push -u origin main
```
