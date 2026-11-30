"use client";

import { useState } from "react";
import { useRecordQuery } from "../components/use-record-query";
import { RecordQueryFeedback } from "../components/record-query-feedback";

type DeletionRequest = {
  externalId: string;
  status: string;
  requestedAt: string;
  memberMessage: string | null;
  user: { externalId: string; email: string | null; member: { fullName: string } | null };
};

export function AccountDeletionQueue() {
  const [page, setPage] = useState(1);
  const query = useRecordQuery<DeletionRequest[]>(`/api/admin/account-deletion?page=${page}`);
  const requests = query.data ?? [];
  const loaded = query.ready;
  const load = query.refresh;
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  return (
    <section aria-label="Account deletion requests">
      <p>
        Verify identity, document any retention requirements and arrange deletion through the
        Foundation’s privacy process. Messages saved below are visible to the account owner.
      </p>
      {message && <p role="status">{message}</p>}
      <RecordQueryFeedback {...query} label="deletion requests" retry={load} />
      {!loaded ? null : requests.length ? (
        requests.map((request) => (
          <article key={request.externalId}>
            <h2>{request.user.member?.fullName ?? "Account holder"}</h2>
            <p>{request.user.email ?? request.user.externalId}</p>
            <p>
              {request.status === "PENDING" ? "Pending" : "In review"} ·{" "}
              {new Date(request.requestedAt).toLocaleDateString("en-IN")}
            </p>
            <form
              onSubmit={async (event) => {
                event.preventDefault();
                if (busy) return;
                const form = new FormData(event.currentTarget);
                setBusy(true);
                setMessage("");
                try {
                  const response = await fetch("/api/admin/account-deletion", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                      requestId: request.externalId,
                      memberMessage: form.get("memberMessage"),
                    }),
                  });
                  if (!response.ok)
                    throw new Error("Review could not be saved. Reload the queue and retry.");
                  setMessage(
                    "Review saved. The account owner can read your message on their deletion page.",
                  );
                  await load();
                } catch (error) {
                  setMessage(error instanceof Error ? error.message : "Review unavailable.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Message to account owner
                <textarea
                  name="memberMessage"
                  required
                  minLength={10}
                  maxLength={1000}
                  defaultValue={request.memberMessage ?? ""}
                />
              </label>
              <button disabled={busy}>Save review</button>
            </form>
          </article>
        ))
      ) : (
        <p>No pending deletion requests.</p>
      )}
      <div className="due-actions">
        <button
          disabled={busy || !loaded || page === 1}
          onClick={() => setPage((value) => value - 1)}
        >
          Previous
        </button>
        <span>Page {page}</span>
        <button
          disabled={busy || !loaded || requests.length < 20}
          onClick={() => setPage((value) => value + 1)}
        >
          Next
        </button>
      </div>
    </section>
  );
}
