<h1 align="center">CloudPulse</h1>

<hr>

<h3 align="center">Service Monitoring and Incident Recovery Platform — Full-Stack Project</h3>

<p align="center">
  <img src="https://img.shields.io/badge/TYPESCRIPT-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
  <img src="https://img.shields.io/badge/NODE.JS-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
  <img src="https://img.shields.io/badge/EXPRESS-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express" />
  <img src="https://img.shields.io/badge/REACT-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
  <img src="https://img.shields.io/badge/VITE-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
  <img src="https://img.shields.io/badge/POSTGRESQL-4169E1?style=for-the-badge&logo=postgresql&logoColor=white" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/DOCKER-2496ED?style=for-the-badge&logo=docker&logoColor=white" alt="Docker" />
  <img src="https://img.shields.io/badge/GITHUB%20ACTIONS-2088FF?style=for-the-badge&logo=githubactions&logoColor=white" alt="GitHub Actions" />
  <img src="https://img.shields.io/badge/RENDER-46E3B7?style=for-the-badge&logo=render&logoColor=black" alt="Render" />
</p>

<blockquote align="center">
  <p align="center">Know when it breaks. Know how to fix it. See proof that it recovered.</p>
</blockquote>

<hr>

<p align="center">
  <a href="#screenshots"><b>Screenshots</b></a> &nbsp;•&nbsp;
  <a href="#run-locally"><b>Run Locally</b></a> &nbsp;•&nbsp;
  <a href="#how-it-works"><b>How It Works</b></a>
</p>

## Screenshots

<p align="center">
  <img src="docs/screenshots/landing.png" alt="Landing page" width="85%" />
</p>
<p align="center"><i>Landing page</i></p>

<p align="center">
  <img src="docs/screenshots/Overview.png" alt="Dashboard overview" width="85%" />
</p>
<p align="center"><i>Dashboard overview with uptime and P95 latency</i></p>

<p align="center">
  <img src="docs/screenshots/Incidents.png" alt="Incident with evidence and recovery checklist" width="85%" />
</p>
<p align="center"><i>Incident with evidence and a recovery checklist</i></p>

<p align="center">
  <img src="docs/screenshots/status-page.png" alt="Public status page" width="85%" />
</p>
<p align="center"><i>Public status page</i></p>

## The Problem

A basic uptime alert says a service failed, but not what the likely cause is, what evidence supports it, or whether it has really recovered. Teams end up searching several tools to work this out. CloudPulse puts real health checks, incident evidence, a recovery checklist and alerts in one place.

## Features

- **Health monitoring:** real HTTP/HTTPS checks with timeouts, uptime and P95 latency over 24 hours, and seven-day check retention
- **Incident detection:** three bad checks in a row open an incident, and three good checks resolve it, which reduces false alarms
- **Evidence and cause hints:** each incident shows the measured error, the usual response time and whether it happened before
- **Verified recovery:** two checklist steps are ticked only by real health checks, never by a person
- **Postmortem export:** download a Markdown report with timeline, impact and evidence
- **Public status page:** share service status and 24-hour uptime at `/status/<id>` (service URLs are never shown)
- **Alerts:** webhook (Slack, Discord or any URL), email (SMTP) and Telegram bot
- **Security:** bcrypt password hashing, HttpOnly session cookies, rate limiting, input validation and SSRF protection for user-supplied URLs
- **Built-in demo service** with `/break` and `/fix` controls to show failure and recovery
- **Quality:** integration tests, GitHub Actions CI and Docker Compose

## Tech Stack

| Area | Technology |
|---|---|
| Frontend | React, TypeScript, Vite, CSS animations |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL |
| Security | bcryptjs, helmet, express-rate-limit, zod |
| Alerts | Webhooks, Nodemailer (SMTP), Telegram Bot API |
| DevOps | Docker, Docker Compose, GitHub Actions, Render |

## How It Works

1. A user registers a service URL.
2. The monitor checks every due service each second. A failed check, or one slower than 1500 ms, counts as bad.
3. After three bad checks in a row, an incident opens with evidence, a likely cause and a recovery checklist, and alerts are sent.
4. Recovery steps tick automatically from real checks. After three good checks the incident resolves.
5. A postmortem can be downloaded, and the status page updates for anyone who has the link.

## Run Locally

**Requirements:** Node.js 22.18 or newer, and Docker Desktop running.

```bash
npm install
docker compose up --build
```

Open `http://localhost:4000` and create an account. Then try the demo:

1. Add a service with the URL `http://demo:4101/health`.
2. Open `http://localhost:4101/break` and wait about 30 seconds for an incident.
3. Open `http://localhost:4101/fix` and wait for it to resolve.

**Development with hot reload:**

```bash
cp .env.example .env
npm install
docker compose up -d db demo
npm run dev
```

The UI runs at `http://localhost:5173` and the API at `http://localhost:4000`.

**Tests and type check:**

```bash
docker compose up -d db
npm run typecheck
```

Then run the tests with the database URL set.

macOS / Linux:

```bash
TEST_DATABASE_URL=postgresql://cloudpulse:cloudpulse@localhost:5433/cloudpulse npm test
```

Windows PowerShell:

```powershell
$env:TEST_DATABASE_URL="postgresql://cloudpulse:cloudpulse@localhost:5433/cloudpulse"; npm test
```

> The integration test is skipped when `TEST_DATABASE_URL` is not set.

## Environment Variables

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL connection string |
| `PORT` | API port, default `4000` |
| `ALLOW_PRIVATE_URLS` | Allow local addresses for demos. Keep `false` in production |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Optional email alerts |
| `TELEGRAM_BOT_TOKEN` | Optional Telegram alerts |

## API Overview

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/:mode` | Register or log in |
| GET | `/api/dashboard` | Services, incidents and settings |
| POST | `/api/services` | Add a service |
| PATCH / DELETE | `/api/services/:id` | Pause, resume or delete a service |
| PATCH | `/api/steps/:id` | Tick a manual recovery step |
| GET | `/api/incidents/:id/postmortem` | Download an incident report |
| PUT | `/api/webhook`, `/api/alerts` | Configure alert channels |
| PUT | `/api/status-page` | Turn the public status page on or off |
| GET | `/status/:slug` | Public status page |
| GET | `/health` | Health check |

## Project Structure

```
backend/     Express API, monitor, health checks, PostgreSQL schema, tests
frontend/    React + TypeScript dashboard and landing page
services/    Demo service with /break and /fix
docs/        Screenshots
render.yaml  Render deployment blueprint
```

## Deployment

Deploy on Render with a Blueprint from `render.yaml`, and set `DATABASE_URL` to your PostgreSQL connection string. Keep `ALLOW_PRIVATE_URLS` disabled in production. Free Render services sleep when idle, so use an uptime pinger or an always-on plan for continuous monitoring.

## Limitations and Future Work

- The monitor runs inside the API process, so run a single instance.
- Move health checks to separate workers with a Redis queue to scale across multiple instances.
- Cause hints are rule-based, not AI.
- Add more check types, such as TCP and keyword checks.