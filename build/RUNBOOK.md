# Dheergayush v2 — Build Runbook

This folder turns the whole rebuild into ten gated phases that Claude Code executes in
order, verifying each one in a real browser before moving on.

## How it works

```
build/
├─ RUNBOOK.md          ← you are here
├─ PROGRESS.md         ← the state file. Claude Code reads and writes this every session
└─ phases/
   ├─ phase-01-foundation.md
   ├─ phase-02-contracts.md
   ├─ ... through ...
   └─ phase-10-admin-launch.md
```

`PROGRESS.md` is the important piece. Claude Code cannot hold ten phases of work in one
session — context runs out. So every phase ends by writing its outcome to `PROGRESS.md`.
When the session dies, you open a fresh one, paste the same prompt, and it resumes from
the state file rather than from memory.

**You will run the prompt below many times, not once.** That is by design.

---

## The prompt

Paste this into Claude Code. Paste it again in a new session whenever the old one runs
out of context, and again after you answer any question it stops on.

> Read `build/PROGRESS.md` first to find the current phase. Then read `CLAUDE.md` and
> everything in `docs/`.
>
> Work through `build/phases/` in numerical order. For each phase:
>
> 1. Read the phase file completely before writing any code.
> 2. Check that every item in its **Prerequisites** section is satisfied. If not, stop and
>    tell me what's missing.
> 3. Implement the **Tasks**, following the hard rules in `CLAUDE.md`. Those rules override
>    anything that seems more convenient.
> 4. Run the **Verification** commands. Every phase has a Playwright check that drives a
>    real browser — run it and read the output. Do not claim a phase works because the code
>    looks right; it works when the verification passes.
> 5. If verification fails, fix it and re-run. If it fails three times on the same root
>    cause, stop and explain the blocker to me rather than working around it.
> 6. When it passes, update `build/PROGRESS.md`: mark the phase complete, record the date,
>    note anything you changed from the phase spec and why, and list any follow-up debt.
> 7. Commit with `phase-NN: <summary>`.
> 8. If the phase has a **Human checkpoint**, stop there and ask me. Do not proceed past it
>    by guessing or by using placeholder credentials.
> 9. Otherwise continue to the next phase.
>
> Two standing rules. Never skip a phase or reorder them — later phases assume earlier
> schema and contracts exist. And if you're running low on context, finish the current
> task, update `PROGRESS.md` thoroughly enough that a fresh session could resume, commit,
> and tell me to start a new session.
>
> Start now.

---

## Where it will stop and need you

These are deliberate. Each is either a credential Claude Code cannot obtain or a business
decision it should not make.

| Phase | What it needs from you |
|---|---|
| 1 | Nothing — it can run start to finish |
| 3 | Firebase project + phone auth enabled, service account JSON |
| 5 | Razorpay test key/secret, webhook secret |
| 6 | Agora App ID + certificate; FCM server key; the v1 Flutter UID function to port |
| 8 | Real product data, or approval to ship with seed data |
| 9 | Delivery partner decision — Shiprocket, Delhivery, or manual dispatch |
| 10 | Production credentials, domain DNS, Atlas production cluster |

Have Firebase, Razorpay test, and Agora ready before you start and you'll get through
phase 6 without interruption.

## Reviewing the work

Do not let ten phases land unreviewed. After phases **3, 5, 6, and 8** — the auth, money,
video, and store gates — read the diff yourself before continuing. Those four are where a
subtle mistake costs the most later.

Verification passing means the feature works. It does not mean the code is good. That part
is still your job.
