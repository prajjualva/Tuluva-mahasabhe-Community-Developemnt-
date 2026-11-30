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

Validation pending: full isolated database CI, mobile browser acceptance and
deployment. Local validation: 386 tests passed, 41 database cases intentionally
skipped in the default run; lint and type checking passed.
