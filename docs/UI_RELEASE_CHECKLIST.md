# Workspace UI acceptance

Use this checklist when changing or releasing workspace screens. Passing the
build alone does not establish production readiness.

## Checks before publishing

- Exercise Member, Coordinator and Admin navigation at phone and desktop widths.
  Confirm the active workspace is clear, public pages offer a route back, staff
  guides match access, and menus collapse without hiding Sign out.
- Check successful, genuinely empty, initial loading, failed/expired-session and
  retry states. A failed read must not become an empty queue, zero balance or an
  assertion that no payment is owed. Clear stale actionable records on refresh.
- Delay two reads and finish the earlier one last. The newest search, page or
  selected person must retain its result. Closing a detail view must cancel its
  outstanding display request.
- Confirm each financial action selects the intended person, shows the server
  amount/status and blocks duplicate submissions. Retain full UUID identities
  for commands while showing compact, expandable references. No UI check replaces
  server permission, relationship, financial or transition checks.
- Check uploads, status feedback, receipts and document navigation using isolated
  records. Distinguish a saved record from a later failed upload/read. Do not use
  real payments, refunds, grants, approvals or production fixtures for UI testing.
- Inspect wrapping, readable status names, touch targets, disabled controls and
  empty pagination. Run the complete isolated database suite, lint, formatting,
  type checks and build before promotion. Verify the published screens afterward.

## Audit on 30 November 2026

The audit covered source paths for membership/plan/dues, payments and receipts,
profile/photo/ID documents, nominees, assignments, cash collections/remittances,
news and moderation, death/support reviews, membership activation, wallet credit,
ledger, audit search, account access and deletion requests.

Concrete repairs:

- Shared query lifecycle distinguishes loading, successful empty and failed reads;
  clears stale records, ignores out-of-order results and invalidated completions,
  and offers explicit retries. Applied to nominee/death/support/news/moderation
  queues, cash reconciliation, waivers, membership activation, ledger, audit,
  privacy requests, Foundation overview and profile/Coordinator choices.
- Wallet credits use name/email/mobile/compact-reference search and explicit
  member selection. The command still uses the selected full UUID. Activation
  search also accepts the compact member reference and clears the old selection.
- Added immediate submission locks to affected financial/review forms and
  blocked actions while their prerequisite records are unavailable.
- Coordinator history clears before opening another person; only the newest
  response displays. Refresh/close invalidate outstanding history reads.
- Restricted bank review clears earlier material before another request and
  never displays cached details against a different nominee.
- Member plan/payment/wallet labels and Coordinator due labels use readable
  copy. Fee-exempt historical checkout labels remain distinct from received money.

Automated regression coverage includes authorization/network/invalid-response
failures, successful retry, real zero balances, delayed response ordering,
invalidated requests, inactive queries, honest initial states across workspaces,
wallet selection prerequisites and compact activation lookup filters.

## Acceptance and deployment — 1 December 2026

Runtime source `86362fc` passed [CI 46448642616](https://github.com/prajjualva/Tuluva-mahasabhe-Community-Developemnt-/actions/runs/46448642616):
**454 tests across 103 files, zero skips**. The run includes isolated PostgreSQL
migration/seed, dependency audit, type checks, formatting, lint and production
build. Local validation passed 413 tests with 41 database cases intentionally
skipped; formatting, lint and the production build passed separately.

Isolated browser acceptance verified:

- Wallet credit is disabled before member lookup/selection. Searching returns the
  named member with a compact reference; starting another search removes the old
  selection and disables the credit form while loading. No credit was submitted.
- An expired session produced an explicit Foundation-activity load error and
  retry control, without false zero/empty dashboard figures. After signing in in
  another test tab, retry on the original screen recovered the correct figures.
- Member assignment loaded the active Coordinator choices; the Community Support
  Plan displayed **Payment pending**, rather than a raw database code.
- At 390px the reviewed wallet, dashboard and Member plan views had no horizontal
  overflow. Temporary tabs/server/private access files were removed, persistent
  review history retained, and the browser viewport restored.

Deployment `dpl_81DhYJUgNmDxhhry9WZ9ZdhcfShh` was built from a clean archive with
production preflight and promoted to `https://tuluva-mahasabhe.vercel.app` after
CI and browser acceptance. Live read-only acceptance confirmed the new member
lookup and disabled wallet controls before selection. The signed-in Admin
dashboard was left open. No live payment, refund, grant, approval, credit or role
change was made for this audit. The source changes do not alter financial rules
or server authorization.

The audit does not claim that every possible defect or every external provider
delivery has been exercised. Continue using the release checklist and regression
suite for subsequent changes.
