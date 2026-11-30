"use client";

import { useState, useEffect, useRef } from "react";
import { useRecordQuery } from "../components/use-record-query";
import { RecordQueryFeedback } from "../components/record-query-feedback";
import { RecordReference } from "../components/record-reference";
import { shortRecordReference } from "../../domain/record-reference";

type MemberChoice = { externalId: string; fullName: string; user: { email: string | null } };

export function AdminWalletCredit() {
  const [memberExternalId, setMemberExternalId] = useState("");
  const [search, setSearch] = useState<string | null>(null);
  const query = useRecordQuery<{ members: MemberChoice[]; total: number }>(
    search === null ? null : `/api/admin/members?search=${encodeURIComponent(search)}&page=1`,
  );
  const selectedMember = query.data?.members.find(
    (member) => member.externalId === memberExternalId,
  );
  const [amountRupees, setAmountRupees] = useState("");
  const [reason, setReason] = useState("");
  const [message, setMessage] = useState("");
  const [idempotencyKey, setIdempotencyKey] = useState("");
  const [busy, setBusy] = useState(false);
  const commandLock = useRef(false);
  useEffect(() => {
    setIdempotencyKey(crypto.randomUUID());
  }, []);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (commandLock.current || !idempotencyKey || !query.ready || !selectedMember) return;
    commandLock.current = true;
    setBusy(true);
    try {
      const response = await fetch(
        `/api/admin/wallets/${encodeURIComponent(memberExternalId)}/credit`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ amountRupees, reason, idempotencyKey }),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        setMessage(data.error ?? "Wallet credit was denied.");
        return;
      }
      setMessage(`Wallet credited. New balance: ₹${(data.balanceAfterPaise / 100).toFixed(2)}.`);
      setAmountRupees("");
      setReason("");
      setIdempotencyKey(crypto.randomUUID());
    } catch {
      setMessage(
        "Confirmation could not be loaded. Review the member’s wallet history before retrying with the same details.",
      );
    } finally {
      commandLock.current = false;
      setBusy(false);
    }
  };

  return (
    <article>
      <h2>Approved wallet credit</h2>
      <p>
        Use only for an approved adjustment or refund. Your reason is recorded in the audit log.
      </p>
      <p role="status">{message}</p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const term = String(new FormData(event.currentTarget).get("search") ?? "").trim();
          setMemberExternalId("");
          if (term === search) void query.refresh();
          else setSearch(term);
        }}
      >
        <label>
          Find the member
          <input
            name="search"
            placeholder="Name, email, mobile or MEM-… reference"
            required
            maxLength={160}
          />
        </label>
        <button disabled={busy || query.loading}>Find member</button>
      </form>
      <RecordQueryFeedback {...query} label="members" retry={query.refresh} />
      {query.ready && query.data?.members.length === 0 && <p>No members match this search.</p>}
      <form onSubmit={submit}>
        <fieldset
          disabled={busy || !query.ready}
          onChange={() => setIdempotencyKey(crypto.randomUUID())}
        >
          <label>
            Member receiving this credit
            <select
              required
              value={memberExternalId}
              onChange={(event) => setMemberExternalId(event.target.value)}
            >
              <option value="">Choose a member</option>
              {query.data?.members.map((member) => (
                <option key={member.externalId} value={member.externalId}>
                  {member.fullName} · {member.user.email ?? "No email"} ·{" "}
                  {shortRecordReference("MEM", member.externalId)}
                </option>
              ))}
            </select>
          </label>
          {selectedMember && (
            <RecordReference
              kind="MEM"
              externalId={selectedMember.externalId}
              label="Selected member"
            />
          )}
          {query.data && query.data.total > query.data.members.length && (
            <p>Showing the first page. Refine the search to find the intended member.</p>
          )}
          <label>
            Amount (₹)
            <input
              required
              inputMode="decimal"
              value={amountRupees}
              onChange={(event) => setAmountRupees(event.target.value)}
            />
          </label>
          <label>
            Reason
            <input required value={reason} onChange={(event) => setReason(event.target.value)} />
          </label>
          <button disabled={busy || !idempotencyKey || !selectedMember} type="submit">
            Record wallet credit
          </button>
        </fieldset>
      </form>
    </article>
  );
}
