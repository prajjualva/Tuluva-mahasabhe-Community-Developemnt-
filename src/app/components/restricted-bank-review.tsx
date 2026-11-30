"use client";
import { FormEvent, useRef, useState } from "react";
export function RestrictedBankReview({ nomineeExternalId }: { nomineeExternalId: string }) {
  const [details, setDetails] = useState<{
    nomineeExternalId: string;
    accountHolderName: string;
    accountNumber: string;
    ifsc: string;
  } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const sequence = useRef(0);
  const currentDetails = details?.nomineeExternalId === nomineeExternalId ? details : null;
  const review = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const request = ++sequence.current;
    const requestedNominee = nomineeExternalId;
    setDetails(null);
    setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      const response = await fetch(`/api/admin/nominees/${nomineeExternalId}/bank`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reason: form.get("reason") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Bank review denied");
      if (request !== sequence.current) return;
      setDetails({
        nomineeExternalId: requestedNominee,
        accountHolderName: result.accountHolderName,
        accountNumber: result.accountNumber,
        ifsc: result.ifsc,
      });
      setMessage("Sensitive bank access was recorded in the audit log.");
    } catch (error) {
      if (request === sequence.current)
        setMessage(error instanceof Error ? error.message : "Bank review failed");
    } finally {
      if (request === sequence.current) setBusy(false);
    }
  };
  return (
    <section aria-label="Restricted nominee bank review">
      <form onSubmit={review}>
        <label>
          Reason for bank review
          <textarea name="reason" minLength={3} maxLength={1000} required />
        </label>
        <button disabled={busy}>Review restricted bank details</button>
      </form>
      <p role="status">{message}</p>
      {currentDetails && (
        <>
          <p>{currentDetails.accountHolderName}</p>
          <p>Account: {currentDetails.accountNumber}</p>
          <p>IFSC: {currentDetails.ifsc}</p>
          <button
            onClick={() => {
              sequence.current += 1;
              setDetails(null);
              setBusy(false);
            }}
          >
            Hide details
          </button>
        </>
      )}
    </section>
  );
}
