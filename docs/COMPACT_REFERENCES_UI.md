# Compact references and workspace cleanup

Member, payment and account references use readable display aliases such as
`MEM-22F80D5135F0`, `PAY-26AA1363C133` and `ACC-…`. Profile screens, the generated
on-screen ID card, staff queues and receipt previews use the same formatter.
Full UUIDs remain available in expandable reference details. Official stored
receipt numbers, document URLs, API identities and financial commands retain
their complete original identifiers.

Admin member/account/payment searches accept the applicable compact alias.
Searches use bounded PostgreSQL UUID ranges and return every matching record;
a prefix collision never silently chooses a financial target. Commands still
require a selected complete UUID. The test suite checks strict alias parsing,
collision ranges, route filters and real database member/account searches.

The Admin payments list now separates amount, purpose, method, date and status.
Receipt downloads have a short action label. A pending checkout whose membership
or plan fee was subsequently waived displays **Fee exempted**, with an explanation
that the historical order is retained. It does not claim payment was received.
The Pending payment filter excludes these exempt unpaid fee orders; a dedicated
Fee exempted filter finds them. A later successful capture remains received money
and retains its refund-review context. Contribution obligations are unaffected.

Account and Coordinator directories distinguish loading, failed reads and empty
results, and offer retries. Account reads discard obsolete responses, block
decisions while loading, and no longer expose a duplicate Coordinator role
assignment control: appointment grants that role through the existing audited
server command. No membership, role or financial record is changed for UI testing.

At phone widths, Admin and Coordinator workspaces have a compact logo, Menu and
Sign out header. Secondary links and privacy controls stay inside the expanded
menu; the duplicate brand/access bar is hidden. Desktop navigation remains expanded.

## Validated release — 30 November 2026

Runtime source `e29291a` passed [CI 46423241020](https://github.com/prajjualva/Tuluva-mahasabhe-Community-Developemnt-/actions/runs/46423241020):
**427 tests across 100 files, zero skips**. PostgreSQL migrations/seed, dependency
audit, formatting, type checking, lint and the production build all passed.
The default local run passed 386 tests and intentionally skipped the 41 database
cases; the full CI run executed those cases. Local lint, type checking, formatting
and the final production build passed separately.

Isolated browser acceptance confirmed expandable full Member references, a
working compact PAY search, account-directory loading/results, and existing
Coordinator access without a duplicate role-assignment option. The compact staff
header opens/closes its navigation correctly. At 390px, the Member profile and
Admin payment list had no horizontal overflow; desktop layout was restored.
Temporary review servers and their private access files were removed afterward.

Vercel deployment `dpl_6LfuZnJYcHSS26rR2Nq4J1uoSq8a` was built from the clean Git
archive with production preflight, then promoted to
`https://tuluva-mahasabhe.vercel.app`. Live read-only Admin acceptance found the
existing exempted plan order as **Fee exempted**, the captured membership payment
with its original receipt download, and both compact MEM/PAY references. Searching
the compact member reference returned both records. The Pending payment filter
returned no payable pending records for that member. No payment, refund, fee waiver,
membership or role was created or modified for acceptance. The original complete
UUIDs and issued receipt number remain unchanged.
