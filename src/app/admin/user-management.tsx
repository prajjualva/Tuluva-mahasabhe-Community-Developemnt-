"use client";
import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { RecordReference } from "../components/record-reference";
type User = {
  externalId: string;
  email: string | null;
  mobile: string | null;
  status: string;
  member: { fullName: string; status: string } | null;
  roles: { active: boolean; role: { code: string; name: string } }[];
};
export function AdminUserManagement() {
  const [users, setUsers] = useState<User[]>([]),
    [search, setSearch] = useState(""),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const requestSequence = useRef(0);
  const commandLock = useRef(false);
  const load = useCallback(async () => {
    const sequence = ++requestSequence.current;
    setLoading(true);
    setUnavailable(false);
    setUsers([]);
    setTotal(0);
    try {
      const response = await fetch(
        `/api/admin/users?${new URLSearchParams({ search, page: String(page) })}`,
      );
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      if (sequence !== requestSequence.current) return;
      setUsers(result.users);
      setTotal(result.total);
    } catch {
      if (sequence === requestSequence.current) setUnavailable(true);
    } finally {
      if (sequence === requestSequence.current) setLoading(false);
    }
  }, [search, page]);
  useEffect(() => {
    void load();
    return () => {
      requestSequence.current += 1;
    };
  }, [load]);
  async function change(event: FormEvent<HTMLFormElement>, user: User) {
    event.preventDefault();
    if (commandLock.current || loading || unavailable) return;
    commandLock.current = true;
    const form = new FormData(event.currentTarget);
    setBusy(true);
    try {
      const response = await fetch(`/api/admin/users/${user.externalId}/roles`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          roleCode: form.get("role"),
          active: form.get("active") === "true",
          reason: form.get("reason"),
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Role decision denied");
      setMessage("Role decision recorded. Access changes apply immediately.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Role update could not be completed");
    } finally {
      commandLock.current = false;
      setBusy(false);
    }
  }
  return (
    <article>
      <h2>Account roles & access</h2>
      <p>
        Includes administrative identities without a Member profile. Granting Admin access permits
        sensitive Foundation operations. Every change requires a written reason; you cannot remove
        your own Admin role or the last active Admin.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          setSearch(String(new FormData(event.currentTarget).get("search") ?? ""));
          setPage(1);
        }}
      >
        <label>
          Find an account
          <input name="search" placeholder="Name, email, mobile or ACC-… reference" />
        </label>
        <button disabled={busy}>Search accounts</button>
      </form>
      {message && <p role="status">{message}</p>}
      {loading && <p role="status">Loading accounts…</p>}
      {unavailable && (
        <p role="status">
          Account records are unavailable. Check your session and retry.{" "}
          <button disabled={busy || loading} onClick={() => void load()}>
            Retry loading accounts
          </button>
        </p>
      )}
      {users.map((user) => (
        <details key={user.externalId}>
          <summary>
            {user.member?.fullName ?? user.email ?? "Foundation identity"} · {user.status}
          </summary>
          <p>
            {user.email} · {user.mobile}
          </p>
          <RecordReference kind="ACC" externalId={user.externalId} label="Account" />
          <p>
            {user.roles
              .map((row) => `${row.role.code}: ${row.active ? "enabled" : "disabled"}`)
              .join(" · ") || "No assigned roles"}
          </p>
          <form onSubmit={(event) => void change(event, user)}>
            <label>
              Role
              <select name="role">
                <option>MEMBER</option>
                <option>ADMIN</option>
              </select>
            </label>
            <label>
              Decision
              <select name="active">
                <option value="true">Enable role</option>
                <option value="false">Revoke role</option>
              </select>
            </label>
            <label>
              Mandatory decision reason
              <textarea name="reason" required minLength={3} maxLength={1000} />
            </label>
            <button disabled={busy}>Record role decision</button>
          </form>
          <p>
            Coordinator access is granted with appointment.{" "}
            <a href="#coordinators">Manage Coordinators →</a>
          </p>
        </details>
      ))}
      {!loading && !unavailable && !users.length && <p>No matching accounts.</p>}
      {!loading && !unavailable && (
        <p>
          {total} accounts · Page {page}
        </p>
      )}
      <button
        disabled={busy || loading || unavailable || page === 1}
        onClick={() => setPage((value) => value - 1)}
      >
        Previous accounts
      </button>
      <button
        disabled={busy || loading || unavailable || page * 30 >= total}
        onClick={() => setPage((value) => value + 1)}
      >
        Next accounts
      </button>
    </article>
  );
}
