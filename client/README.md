# @dheergayush/web

Next.js 15 (App Router) — public site, patient portal, doctor dashboard, and admin UI.

## Run locally

```bash
cd client
pnpm dev
```

→ http://localhost:3000

From the repo root: `pnpm dev` starts both client and server.

## Route layout

Routes live under `src/app/`. Parentheses are **route groups** — they do not appear in URLs;
they only choose which layout wraps a page.

| Folder | URL examples | Who sees it |
|--------|--------------|-------------|
| `(public)/` | `/`, `/doctors`, `/store` | Signed-out visitors |
| `(auth)/` | `/login` | Sign-in flow |
| `(app)/` | `/profile`, `/cart`, `/doctor` | Signed-in patients and doctors |
| `admin/` | `/admin`, `/admin/orders` | Admins |

## Where code lives

| Kind | Location |
|------|----------|
| Pages and layouts | `src/app/**/page.tsx`, `layout.tsx` |
| Client interactivity (`'use client'`) | Co-located `*-form.tsx`, `*-client.tsx`, or `src/components/` |
| Server actions | Co-located `actions.ts` next to the route |
| Shared UI | `src/components/` |
| API client, session, hooks | `src/lib/` |
| User-facing strings | `messages/en.json` (next-intl) |

Environment variables are loaded from the **repo root** `.env` via `next.config.mjs`.

The web app calls **`server/`** over REST. It never writes to MongoDB directly.
