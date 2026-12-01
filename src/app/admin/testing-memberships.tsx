"use client";
import { useRef, useState, type FormEvent } from "react";
import { useRecordQuery } from "../components/use-record-query";
import { RecordQueryFeedback } from "../components/record-query-feedback";
type Invitations = {
  limit: number;
  invitations: { externalId: string; email: string; status: string }[];
};
export function AdminTestingMemberships() {
  const [expanded, setExpanded] = useState(false);
  const query = useRecordQuery<Invitations>(expanded ? "/api/admin/testing-memberships" : null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const lock = useRef(false);
  const command = useRef<{ payload: string; id: string } | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || !query.ready) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    const form = event.currentTarget;
    const fields = new FormData(form);
    const emails = String(fields.get("emails") ?? "")
      .split(/[\s,;]+/)
      .filter(Boolean);
    const reason = String(fields.get("reason") ?? "").trim();
    const payload = JSON.stringify({ emails, reason });
    if (command.current?.payload !== payload)
      command.current = { payload, id: crypto.randomUUID() };
    try {
      const response = await fetch("/api/admin/testing-memberships", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ emails, reason, idempotencyKey: command.current.id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Invitations are unavailable.");
      setMessage(
        `${result.approved} email addresses approved for initial testing-team membership. Members must verify their email and activate it. Google Play tester access is managed separately in Play Console.`,
      );
      form.reset();
      command.current = null;
      await query.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Invitations are unavailable.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <article>
      <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
        <summary>Testing-team memberships</summary>
        <p>
          Approve email addresses for a free initial membership. This does not create a payment,
          refund an existing payment, or waive plan fees and event contributions.
        </p>
        <RecordQueryFeedback {...query} label="testing-team invitations" retry={query.refresh} />
        {query.ready && query.data && (
          <>
            <p>
              {query.data.invitations.length} of {query.data.limit} invitation slots reserved.
            </p>
            {query.data.invitations.length > 0 && (
              <ul>
                {query.data.invitations.map((row) => (
                  <li key={row.externalId}>
                    {row.email} ·{" "}
                    {row.status === "ACTIVATED"
                      ? "Membership activated"
                      : row.status === "REVOKED"
                        ? "Revoked"
                        : "Awaiting member activation"}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
        <form onSubmit={submit}>
          <label>
            Tester email addresses
            <textarea
              name="emails"
              required
              maxLength={4000}
              placeholder="One email address per line"
              disabled={busy}
            />
          </label>
          <label>
            Approval reason
            <textarea name="reason" required minLength={8} maxLength={1000} disabled={busy} />
          </label>
          <button disabled={busy || !query.ready}>
            {busy ? "Approving…" : "Approve testing memberships"}
          </button>
        </form>
        <p role="status">{message}</p>
      </details>
    </article>
  );
}
