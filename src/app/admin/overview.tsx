"use client";
import { useRecordQuery } from "../components/use-record-query";
import { RecordQueryFeedback } from "../components/record-query-feedback";
type Overview = {
  totalMembers: number;
  members: Record<string, number>;
  coordinators: Record<string, number>;
  generatedAt: string;
  tasks: Record<string, number>;
};
const tasks: [string, string, string][] = [
  ["pendingAdminTasks", "Pending queue items", "overview"],
  ["temporarilyManagedMembers", "Admin-managed members", "members"],
  ["planApprovals", "Plan approvals", "plans"],
  ["nomineeVerification", "Nominee verification", "nominees"],
  ["deathReports", "Death reports", "death-reports"],
  ["deathSupportEvents", "Death Support Events", "death-reports"],
  ["pendingContributions", "Pending contributions", "members"],
  ["failedPayments", "Failed payments", "payments"],
  ["cashVerification", "Cash verification", "cash"],
  ["discrepancies", "Unresolved cash discrepancies", "cash"],
  ["supportPayments", "Support payment reviews", "support"],
  ["walletActivity", "Wallet movements", "wallet"],
  ["ledgerEntries", "Ledger entries", "ledger"],
  ["auditActivity", "Audit records", "audit"],
  ["newsApprovals", "News approvals", "news"],
  ["contentReports", "Reported comments", "content-reports"],
  ["waiverApprovals", "Waiver approvals", "waivers"],
  ["operationalAdjustments", "Operational adjustments", "ledger"],
];
export function AdminOverview() {
  const query = useRecordQuery<Overview>("/api/admin/dashboard");
  const data = query.data;
  return (
    <section aria-label="Foundation operations summary">
      <RecordQueryFeedback {...query} label="Foundation activity" retry={query.refresh} />
      {data && <p role="status">Updated {new Date(data.generatedAt).toLocaleString("en-IN")}</p>}
      <button disabled={query.loading} onClick={() => void query.refresh()}>
        Refresh dashboard
      </button>
      {data && (
        <>
          <div className="grid">
            <article>
              <p>Total members</p>
              <strong>{data.totalMembers}</strong>
            </article>
            {["ACTIVE", "GRACE", "INACTIVE", "CLOSED", "DECEASED"].map((status) => (
              <article key={status}>
                <p>{status} members</p>
                <strong>{data.members[status] ?? 0}</strong>
              </article>
            ))}
            <article>
              <p>Active Coordinators</p>
              <strong>{data.coordinators.ACTIVE ?? 0}</strong>
            </article>
            <article>
              <p>Suspended Coordinators</p>
              <strong>{data.coordinators.SUSPENDED ?? 0}</strong>
            </article>
          </div>
          <h2>Admin tasks and activity</h2>
          <div className="grid">
            {tasks.map(([key, label, target]) => (
              <article key={key}>
                <a href={`#${target}`}>{label}</a>
                <p>
                  <strong>{data.tasks[key] ?? 0}</strong>
                </p>
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
