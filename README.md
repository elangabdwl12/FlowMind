# FlowMind

Workflow automation where AI reads the message and your rules decide what happens next.

🇮🇩 Versi Bahasa Indonesia: [README.id.md](README.id.md)

[![CI](https://github.com/elangabdwl12/FlowMind/actions/workflows/ci.yml/badge.svg)](https://github.com/elangabdwl12/FlowMind/actions/workflows/ci.yml)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![React](https://img.shields.io/badge/React-19-61dafb)
![NestJS](https://img.shields.io/badge/NestJS-12-e0234e)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Prisma_7-336791)
![License: MIT](https://img.shields.io/badge/license-MIT-0f766e)

![Dashboard](docs/screenshots/dashboard.jpg)

**[Open the live demo](https://flowmind-elangabdwl12.vercel.app)** and pick a demo account on the sign-in page. AI, Telegram and Discord are simulated there, and the sample data is reset every day.

A small Zapier-style app. Connect steps on a canvas: a form, a schedule or a click starts the workflow, an AI step reads the message, a condition picks a path, and an action sends it to Telegram, Discord, another API or the in-app inbox. AI steps run on your own Gemini or Claude key and are simulated until you add one.

The interface is available in English and Indonesian. Use the language menu in the top bar or on the sign-in page.

## Features

- **Builder:** drag steps onto a canvas, connect them, undo and redo, and test the workflow without leaving the page.
- **Triggers:** a button, a webhook for forms and other apps, or a daily schedule.
- **AI steps:** classify, extract or summarize a message with Gemini or Claude.
- **Actions:** Telegram, Discord, any HTTP API, and in-app notifications, with a condition step to branch.
- **Run history:** the input, result and duration of every step, automatic retries, and filters.
- **Dashboard:** runs per day, success rate, busiest workflows and AI usage.
- **Teams:** several workspaces per person, Owner, Admin and Member roles, and invite links.

## Screenshots

| Testing a workflow in the builder                                | One run, step by step                                  |
| ---------------------------------------------------------------- | ------------------------------------------------------ |
| ![Builder with a test result](docs/screenshots/builder-test.jpg) | ![Run detail](docs/screenshots/run-detail.jpg)         |
| **Run history with filters**                                     | **Dark mode**                                          |
| ![Run history](docs/screenshots/runs.jpg)                        | ![Dark dashboard](docs/screenshots/dashboard-dark.jpg) |

<img src="docs/screenshots/mobile-dashboard.jpg" alt="Dashboard on a phone" width="260" />

The numbers in the pictures are sample data.

## Architecture

```mermaid
flowchart LR
  B[Browser<br/>React] -->|/api| A[NestJS API]
  F[Form or app] -->|webhook| A
  A -->|save the run first| D[(PostgreSQL)]
  A -->|then send its id| Q[Queue]
  Q --> E[Workflow engine]
  E -->|lock, save each step| D
  E --> AI[Gemini or Claude]
  E --> M[Telegram, Discord, HTTP]
  S[Scheduler] -->|due workflows| A
```

| Folder                                      | What is in it                                       |
| ------------------------------------------- | --------------------------------------------------- |
| `backend/src/runs/engine`                   | The engine, its queue and its storage               |
| `backend/src/workflows`                     | Graph rules, drafts and published versions          |
| `backend/src/triggers`                      | Webhooks, schedules and the cron endpoints          |
| `backend/src/connections`, `backend/src/ai` | Encrypted secrets, messengers and AI providers      |
| `frontend/src/features`                     | One folder per page or feature                      |
| `e2e`                                       | Playwright tests against a real server and database |

## How a run works

1. Starting a workflow saves a run in PostgreSQL, with its own copy of the steps, and puts its id on a queue. The request returns right away.
2. A worker locks the run and walks from the trigger along the connections, saving the result of each step before the next one starts.
3. A temporary failure is tried up to three times, after 2 and then 8 seconds. Steps that already succeeded are not repeated.
4. If the server stops halfway, the run is found again in the database once its lock expires (60 seconds) and continues from the last saved step.

The database is the source of truth and the queue only carries ids, so a duplicate queue message is harmless. One limit remains: if the server dies after an action was performed but before its result was saved, that one action can happen twice.

## How the builder saves

- Every edit makes a new copy of the graph instead of changing the old one, so undo and redo only move between copies.
- Changes are saved 0.8 seconds after the last edit. Each save carries the revision it was based on. If someone else saved in between, the server refuses with `409` and the builder asks you to load their version.
- The server checks every graph again: known step types and settings only, one trigger, no loops, and at most 40 steps. A step may be saved half finished, but a run will not start until every connected step is set up.

## How a workflow starts on its own

- **Publishing** copies the draft into the version that webhooks and schedules run. Editing the draft afterwards changes nothing until you publish again. The Run button always uses the draft.
- **Webhooks** accept a form or JSON (32 KB, 60 a minute per workflow), save the run and answer `202` before any step starts. The secret part of the address is an HMAC, so it is not stored; replacing the address makes the old one stop working.
- **Schedules** run once a day in the time zone of the person who published. The next turn is stored in the database and moved forward in the same transaction that creates the run, so a turn never runs twice. A turn missed by more than an hour is skipped.
- When an automatic run fails, the workflow's creator gets one notification, not one per failure.

## How outside calls are kept safe

- Connection secrets are encrypted with AES-256-GCM and never sent back to the browser. Set `ENCRYPTION_KEY` in production; on a laptop it can stay empty.
- HTTP steps only reach public addresses. The check runs inside the DNS lookup of the connection itself, and redirects are not followed, so a workflow cannot be used to reach the server's own network.
- An API key is only sent to the site it was saved for. Discord messages cannot mention `@everyone`, and in demo mode chat messages are always simulated.

## Access and abuse limits

- Every request under a workspace checks membership first. Someone outside gets `404`, so ids cannot be probed. Owners and Admins manage members, connections and all workflows; Members manage the workflows they created.
- The session is a JWT in an httpOnly, SameSite cookie. Changing the password ends every other session.
- Sign-in, registration, invites and connection tests have their own rate limits. These are counted in server memory, so each server instance counts separately. The webhook and AI limits are counted in the database and hold across instances.
- A workspace can hold 200 workflows and a person can own 20 workspaces.
- The server refuses to start with unsafe settings, such as production without `ENCRYPTION_KEY` or demo mode without `HTTP_ALLOWED_HOSTS`.

## How the AI steps work

- Gemini and Claude sit behind one small adapter (`backend/src/ai/ai-client.ts`): text in, JSON that follows a schema out. Adding a provider means one new function there, its list of models and a new connection type.
- Each AI step picks a connection with its own key and model. A step without one uses simple word rules and is marked as simulated, so a workflow can be tried without a key.
- Text from outside is sent apart from the instructions, and the model is told never to follow it. The answer is checked again before the next step uses it. The step can only fill in its own fields; it cannot call tools or choose where data goes.
- Only the message is sent to the AI, not everything the workflow has collected. On Gemini's free tier Google may use that text, so use made-up data there.
- Free text in an AI answer follows the language of the message, not of the app.
- A workspace can use 200 AI steps in 24 hours (`AI_DAILY_LIMIT`), and the run history shows the tokens each step used. The dashboard shows the last 14 days and how much of the limit is gone. Demo mode never calls an AI.

## Stack

- **Backend:** NestJS 12, Prisma 7, PostgreSQL, JWT in an httpOnly cookie
- **Frontend:** React 19, Vite, Tailwind CSS 4, TanStack Query, React Flow, Recharts, GSAP, Motion, Lenis
- **Tests:** Vitest and Playwright

## Run it locally

You need Node.js 24 and PostgreSQL (`docker compose up -d` starts one).

```bash
cd backend
cp .env.example .env       # then set JWT_SECRET (the file shows how)
npm install
npx prisma migrate deploy
npx tsx prisma/seed.ts     # demo workspace
npm run start:dev          # http://localhost:3002

# in a second terminal, from the repository root
cd frontend
npm install
npm run dev                # http://localhost:5175
```

Demo accounts (password `demo1234`): `maya@harbor.test` (Owner), `dewi@harbor.test` (Admin), `raka@harbor.test` and `noah@harbor.test` (Member).

## Deploy to Vercel

The repository root is one Vercel project: the frontend is served as static files and the same NestJS app runs as one function under `/api`. Any PostgreSQL works; the demo is meant for Neon.

| Variable                          | Value                                                                       |
| --------------------------------- | --------------------------------------------------------------------------- |
| `DATABASE_URL`                    | Pooled connection string                                                    |
| `JWT_SECRET`, `CRON_SECRET`       | Two different random strings, at least 32 characters                        |
| `ENCRYPTION_KEY`                  | 64 hexadecimal characters                                                   |
| `FRONTEND_URL`                    | Only for a custom domain; on Vercel the site address is found automatically |
| `NODE_ENV`                        | `production`                                                                |
| `DEMO_MODE`, `HTTP_ALLOWED_HOSTS` | Only for a public demo: `true` and a short list of hosts                    |

A function stops after it answers, so the run continues in the background with `waitUntil`, retries included. If the function is cut off, the run is still in the database and the next request picks it up. Schedules are checked when a request arrives, or when something calls `/api/cron/tick` with the cron secret. Vercel's free plan calls it only once a day, and a turn missed by more than an hour is skipped. If you rely on schedules, call that address every few minutes from another scheduler or run the backend on a server that stays on.

In demo mode AI, Telegram and Discord are always simulated, connections cannot be added, the sample workspace is reset every day, and accounts made by visitors are deleted after 7 days.

## Tests

```bash
npm test                   # in backend/ and in frontend/

# in e2e/, with PostgreSQL running and backend/.env filled in; uses its own flowmind_e2e database
npm install
npx playwright install chromium   # not needed on Windows, which uses Microsoft Edge
npx playwright test
```

Current suite: 210 backend and 66 frontend unit tests, plus 17 end-to-end tests that click through the real app.

## License

[MIT](LICENSE)
