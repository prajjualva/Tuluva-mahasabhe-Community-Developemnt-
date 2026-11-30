import { paymentPurposeLabel } from "../member/payment-feedback";
import { recordStatusLabel } from "./member-financial-records";
import { RecordReference } from "../components/record-reference";

export type AdminPaymentSnapshot = {
  externalId: string;
  amountPaise: number;
  method: string;
  createdAt: string;
  member: { externalId: string; fullName: string } | null;
  purpose: string;
  status: string;
  feeExempted?: boolean;
  receipt: { receiptNumber: string } | null;
};

export function AdminPaymentSummary({ payment }: { payment: AdminPaymentSnapshot }) {
  const exemptedUnpaidOrder = payment.status === "PENDING" && payment.feeExempted;
  return (
    <>
      <div className="member-record-heading">
        <strong>{payment.member?.fullName ?? "Member"}</strong>
        <strong className="member-record-amount">
          {new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" }).format(
            payment.amountPaise / 100,
          )}
        </strong>
      </div>
      <p className="payment-record-purpose">{paymentPurposeLabel(payment.purpose)}</p>
      <div className="member-record-meta">
        <span
          className="member-record-status"
          data-status={exemptedUnpaidOrder ? "FEE_EXEMPTED" : payment.status}
        >
          {exemptedUnpaidOrder ? "Fee exempted" : recordStatusLabel(payment.status)}
        </span>
        <span>{recordStatusLabel(payment.method)}</span>
        <span>
          {new Date(payment.createdAt).toLocaleDateString("en-IN", { dateStyle: "medium" })}
        </span>
      </div>
      {exemptedUnpaidOrder && (
        <p className="payment-record-exemption">
          The Foundation waived this fee. No payment is due for it. The previous online order is
          retained for reconciliation.
        </p>
      )}
      {payment.feeExempted && payment.status === "SUCCEEDED" && (
        <p className="payment-record-exemption">
          The fee obligation was waived, but this record contains received funds. Review its refund
          status.
        </p>
      )}
      {payment.receipt && (
        <a
          className="member-receipt-link"
          href={`/api/admin/receipts/${encodeURIComponent(payment.receipt.receiptNumber)}/download`}
        >
          Download receipt <span aria-hidden="true">↗</span>
        </a>
      )}
      <div className="compact-reference-row">
        {payment.member && (
          <RecordReference kind="MEM" externalId={payment.member.externalId} label="Member" />
        )}
        <RecordReference kind="PAY" externalId={payment.externalId} label="Payment" />
      </div>
      {payment.receipt && (
        <details className="member-record-reference">
          <summary>Receipt details</summary>
          {payment.receipt && (
            <p>
              Receipt<code>{payment.receipt.receiptNumber}</code>
            </p>
          )}
        </details>
      )}
    </>
  );
}
