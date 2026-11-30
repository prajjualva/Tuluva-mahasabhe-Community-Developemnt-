"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Coordinator = {
  externalId: string;
  referralCode: string;
  status: "ACTIVE" | "SUSPENDED";
  isSuspended: boolean;
  suspendedAt: string | null;
  member: { externalId: string; fullName: string };
  _count: { assignedMembers: number };
};
type CoordinatorDetail = Coordinator & {
  assignedMembers: { externalId: string; fullName: string; status: string }[];
  lifecycleEvents: { action: string; reason: string; createdAt: string }[];
  transfers: {
    effectiveAt: string;
    reason: string;
    member: { fullName: string; externalId: string };
  }[];
  cashCollections: {
    externalId: string;
    receiptNumber: string;
    amountPaise: number;
    status: string;
  }[];
};

export function AdminCoordinatorManagement() {
  const [coordinators, setCoordinators] = useState<Coordinator[]>([]);
  const [reasons, setReasons] = useState<Record<string, string>>({});
  const [modes, setModes] = useState<Record<string, "FOUNDATION_ADMIN" | "TRANSFER">>({});
  const [replacements, setReplacements] = useState<Record<string, string>>({});
  const [returnMembers, setReturnMembers] = useState<Record<string, boolean>>({});
  const [message, setMessage] = useState("");
  const [working, setWorking] = useState("");
  const [detail, setDetail] = useState<CoordinatorDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [unavailable, setUnavailable] = useState(false);
  const detailSequence = useRef(0);
  const commandLock = useRef(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const openDetail = async (externalId: string) => {
    const sequence = ++detailSequence.current;
    setDetail(null);
    setDetailLoading(true);
    try {
      const response = await fetch(`/api/admin/coordinators/${externalId}`);
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "History unavailable");
      if (sequence === detailSequence.current) setDetail(result);
    } catch (error) {
      if (sequence === detailSequence.current)
        setMessage(error instanceof Error ? error.message : "History unavailable");
    } finally {
      if (sequence === detailSequence.current) setDetailLoading(false);
    }
  };

  const load = useCallback(async () => {
    detailSequence.current += 1;
    setDetail(null);
    setDetailLoading(false);
    setLoading(true);
    setUnavailable(false);
    setCoordinators([]);
    try {
      const response = await fetch("/api/admin/coordinators", { cache: "no-store" });
      if (!response.ok) throw new Error("Coordinator records unavailable");
      const data = (await response.json()) as { coordinators: Coordinator[] };
      setCoordinators(data.coordinators);
    } catch {
      setUnavailable(true);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load();
    return () => {
      detailSequence.current += 1;
    };
  }, [load]);

  const suspend = async (coordinator: Coordinator) => {
    if (commandLock.current || loading || unavailable) return;
    const reason = (reasons[coordinator.externalId] ?? "").trim();
    const mode = modes[coordinator.externalId] ?? "FOUNDATION_ADMIN";
    const replacementCoordinatorId = replacements[coordinator.externalId];
    if (reason.length < 3) {
      setMessage("A suspension reason of at least three characters is required.");
      return;
    }
    if (mode === "TRANSFER" && !replacementCoordinatorId) {
      setMessage("Choose an active replacement Coordinator before transferring members.");
      return;
    }
    commandLock.current = true;
    setWorking(`suspend:${coordinator.externalId}`);
    try {
      const response = await fetch(
        `/api/admin/coordinators/${encodeURIComponent(coordinator.externalId)}/suspend`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            reason,
            mode,
            ...(replacementCoordinatorId ? { replacementCoordinatorId } : {}),
          }),
        },
      );
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Coordinator could not be suspended");
      setMessage("Coordinator suspension and member reassignment were audit-recorded.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Coordinator could not be suspended");
    } finally {
      commandLock.current = false;
      setWorking("");
    }
  };

  const restore = async (coordinator: Coordinator) => {
    if (commandLock.current || loading || unavailable) return;
    const reason = (reasons[coordinator.externalId] ?? "").trim();
    if (reason.length < 3) {
      setMessage("A restoration reason of at least three characters is required.");
      return;
    }
    commandLock.current = true;
    setWorking(`restore:${coordinator.externalId}`);
    try {
      const response = await fetch(
        `/api/admin/coordinators/${encodeURIComponent(coordinator.externalId)}/restore`,
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            reason,
            returnTemporarilyManagedMembers: Boolean(returnMembers[coordinator.externalId]),
          }),
        },
      );
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error ?? "Coordinator could not be restored");
      setMessage("Coordinator restoration was audit-recorded.");
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Coordinator could not be restored");
    } finally {
      commandLock.current = false;
      setWorking("");
    }
  };

  return (
    <section>
      <h2>Coordinator management</h2>
      <p>
        Suspension immediately removes Coordinator permissions and records member reassignment
        history.
      </p>
      {message && <p role="status">{message}</p>}
      {loading && <p role="status">Loading Coordinators…</p>}
      {detailLoading && <p role="status">Loading Coordinator history…</p>}
      {unavailable && (
        <p role="status">
          Coordinator records are unavailable. Check your session or connection.{" "}
          <button disabled={Boolean(working) || loading} onClick={() => void load()}>
            Retry loading Coordinators
          </button>
        </p>
      )}
      {!loading && !unavailable && !coordinators.length && (
        <p>No Coordinators have been appointed.</p>
      )}
      {detail && (
        <article>
          <h3>{detail.member.fullName}: activity and history</h3>
          <button
            onClick={() => {
              detailSequence.current += 1;
              setDetail(null);
              setDetailLoading(false);
            }}
          >
            Close history
          </button>
          <h4>Assigned members</h4>
          {detail.assignedMembers.map((member) => (
            <p key={member.externalId}>
              {member.fullName} · {member.status}
            </p>
          ))}
          <h4>Role history</h4>
          {detail.lifecycleEvents.map((event, index) => (
            <p key={index}>
              {new Date(event.createdAt).toLocaleString("en-IN")} · {event.action} · {event.reason}
            </p>
          ))}
          <h4>Transfer history</h4>
          {detail.transfers.map((transfer, index) => (
            <p key={index}>
              {transfer.member.fullName} · {new Date(transfer.effectiveAt).toLocaleString("en-IN")}{" "}
              · {transfer.reason}
            </p>
          ))}
          <h4>Cash collections</h4>
          {detail.cashCollections.map((collection) => (
            <p key={collection.externalId}>
              {collection.receiptNumber} ·{" "}
              {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
                collection.amountPaise / 100,
              )}{" "}
              · {collection.status}
            </p>
          ))}
          <a href="#cash">Open cash reconciliation</a>
          <p>
            Permanent referral code: <code>{detail.referralCode}</code>. It is usable while this
            Coordinator is active; suspension deactivates it immediately.
          </p>
        </article>
      )}
      {coordinators.map((coordinator) => {
        const mode = modes[coordinator.externalId] ?? "FOUNDATION_ADMIN";
        return (
          <article key={coordinator.externalId}>
            <h3>{coordinator.member.fullName}</h3>
            <button onClick={() => void openDetail(coordinator.externalId)}>
              View history and cash activity
            </button>
            <p>
              Referral code: <code>{coordinator.referralCode}</code> · Status:{" "}
              <strong>{coordinator.status}</strong> · Assigned members:{" "}
              {coordinator._count.assignedMembers}
            </p>
            <label htmlFor={`coordinator-reason-${coordinator.externalId}`}>Admin reason</label>
            <textarea
              id={`coordinator-reason-${coordinator.externalId}`}
              maxLength={1000}
              value={reasons[coordinator.externalId] ?? ""}
              onChange={(event) =>
                setReasons((current) => ({
                  ...current,
                  [coordinator.externalId]: event.target.value,
                }))
              }
            />
            {coordinator.status === "ACTIVE" ? (
              <>
                <label htmlFor={`coordinator-mode-${coordinator.externalId}`}>
                  Member coverage while suspended
                </label>
                <select
                  id={`coordinator-mode-${coordinator.externalId}`}
                  value={mode}
                  onChange={(event) =>
                    setModes((current) => ({
                      ...current,
                      [coordinator.externalId]: event.target.value as
                        "FOUNDATION_ADMIN" | "TRANSFER",
                    }))
                  }
                >
                  <option value="FOUNDATION_ADMIN">
                    Foundation Admin temporarily manages members
                  </option>
                  <option value="TRANSFER">Transfer members to another Coordinator</option>
                </select>
                {mode === "TRANSFER" && (
                  <select
                    aria-label={`Replacement Coordinator for ${coordinator.member.fullName}`}
                    value={replacements[coordinator.externalId] ?? ""}
                    onChange={(event) =>
                      setReplacements((current) => ({
                        ...current,
                        [coordinator.externalId]: event.target.value,
                      }))
                    }
                  >
                    <option value="">Choose active replacement</option>
                    {coordinators
                      .filter(
                        (candidate) =>
                          candidate.status === "ACTIVE" &&
                          candidate.externalId !== coordinator.externalId,
                      )
                      .map((candidate) => (
                        <option key={candidate.externalId} value={candidate.externalId}>
                          {candidate.member.fullName} ({candidate.referralCode})
                        </option>
                      ))}
                  </select>
                )}
                <p>
                  <button disabled={Boolean(working)} onClick={() => void suspend(coordinator)}>
                    Suspend Coordinator
                  </button>
                </p>
              </>
            ) : (
              <>
                <label>
                  <input
                    checked={Boolean(returnMembers[coordinator.externalId])}
                    type="checkbox"
                    onChange={(event) =>
                      setReturnMembers((current) => ({
                        ...current,
                        [coordinator.externalId]: event.target.checked,
                      }))
                    }
                  />{" "}
                  Return members who are still under temporary Foundation Admin management
                </label>
                <p>
                  <button disabled={Boolean(working)} onClick={() => void restore(coordinator)}>
                    Restore Coordinator
                  </button>
                </p>
              </>
            )}
          </article>
        );
      })}
    </section>
  );
}
