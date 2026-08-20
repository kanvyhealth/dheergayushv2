# Phase 10 — Admin dashboard, hardening & launch

**Goal:** the team can run the business without a database client, and the platform is safe
to put real patient data into.

## Prerequisites
Phase 9 complete. **Production credentials, domain DNS, and an Atlas production cluster in
`ap-south-1`.** Ask before touching production.

## Tasks

### Admin
1. `auditLogs` viewer with filters by actor, action, entity, and date. Append-only — confirm
   no update or delete path exists anywhere in the codebase.
2. Doctor management: create, verify, suspend, approve or reject fee changes.
3. Live consultation monitor with stuck-call detection (`in_call` with no heartbeat > 2min)
   and force-end.
4. Product and inventory management with low-stock alerts.
5. Order fulfilment queue, status updates, manual refunds.
6. Review moderation: `reviews` collection, one review per completed consultation,
   `pending → approved | rejected`, recomputing `doctorProfiles.rating` on approval.
7. Analytics via MongoDB aggregation — revenue by period, consultation funnel
   (booked → ringing → accepted → completed), top products, doctor performance and earnings.
   This is the capability Firestore could not give you; use it.
8. `settings` editor: delivery fee, free-delivery threshold, support contacts, follow-up
   plan defaults, consultation timeout. Nothing in this list stays hardcoded.
9. Admin actions are all audited with before/after state.

### Hardening
10. Rate limiting on all public and auth endpoints.
11. Helmet, CORS allowlist, request size caps, NoSQL injection guards on every query built
    from user input.
12. **PII log audit** — grep the codebase for logging of phone, address, symptoms, and
    diagnosis. Confirm the phase 1 redactor catches every one.
13. DPDP compliance: data export endpoint, deletion request handling with a documented
    retention policy, consent records queryable.
14. Sentry or equivalent, with PII scrubbing enabled before it ships.
15. Load test the ring path — 50 concurrent consultations — and confirm the Socket.io Redis
    adapter holds across more than one API instance. Run it against **at least two
    instances**; a single instance proves nothing about the adapter.
16. Backup and restore: run a real restore into a scratch cluster. An untested backup is
    not a backup.
17. Lighthouse on public pages: performance, accessibility, SEO all ≥ 90.
18. `sitemap.xml`, `robots.txt`, structured data for doctors and products.

### Launch
19. Production environments, secrets in a manager rather than env files, DNS cutover plan.
20. Staging soak: run every flow end to end on staging with production-like data.
21. Runbook: how to force-end a stuck call, issue a manual refund, restore a backup, roll
    back a deploy.
22. Post-launch monitoring: uptime, error rate, payment success rate, ring→accept rate.
    Ring→accept is the health metric for the thing that broke in v1 — alert on it.

## Verification

```bash
pnpm test && pnpm test:e2e   # every phase's suite, all green
pnpm lighthouse
```

Playwright `e2e/phase-10.spec.ts`:
- admin analytics figures match a direct aggregation query against seeded data
- force-end a stuck call; assert status and audit entry
- approve a review; assert the doctor's rating recomputes correctly
- edit the free-delivery threshold in settings; assert checkout honours the new value
- assert a non-admin gets 403 on every `/admin` route
- assert the audit log has no edit or delete affordance
- run axe on all admin pages with zero violations

Manual: restore a backup into a scratch cluster and confirm data integrity. Run the load
test across two API instances and confirm no ring is dropped.

## Human checkpoint
**Full review before the DNS cutover.** Read the security hardening diff, confirm the
backup restore actually worked, and check the DPDP deletion flow end to end.

## Done when
Every phase's tests are green, Lighthouse clears 90 on public pages, a backup restore has
been proven, the ring path survives load across two instances, and the runbook is written.
