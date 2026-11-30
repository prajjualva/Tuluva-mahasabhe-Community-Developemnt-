import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  AdminPaymentSummary,
  type AdminPaymentSnapshot,
} from "../src/app/admin/payment-record-summary";
const payment: AdminPaymentSnapshot = {
  externalId: "public-payment",
  amountPaise: 100000,
  method: "ONLINE",
  createdAt: "2026-11-19T00:00:00Z",
  member: { externalId: "public-member", fullName: "Synthetic member" },
  purpose: "PLAN_REGISTRATION",
  status: "PENDING",
  feeExempted: true,
  receipt: null,
};
describe("Admin payment exemption display", () => {
  it("clearly labels an exempt unpaid order without claiming money was received", () => {
    const html = renderToStaticMarkup(React.createElement(AdminPaymentSummary, { payment }));
    expect(html).toContain("Fee exempted");
    expect(html).toContain("No payment is due for it");
    expect(html).not.toContain(">pending<");
    expect(html).not.toContain("Download receipt");
    expect(html).toContain("Full reference");
  });
  it("does not hide a later capture behind the exemption label", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminPaymentSummary, {
        payment: { ...payment, status: "SUCCEEDED", receipt: { receiptNumber: "RCP-SYNTHETIC" } },
      }),
    );
    expect(html).toContain(">succeeded<");
    expect(html).toContain("contains received funds");
    expect(html).toContain("Review its refund status");
    expect(html).toContain("Download receipt");
    expect(html).not.toContain("No payment is due for it");
  });
  it("keeps a genuinely pending payable order labelled pending", () => {
    const html = renderToStaticMarkup(
      React.createElement(AdminPaymentSummary, { payment: { ...payment, feeExempted: false } }),
    );
    expect(html).toContain(">pending<");
    expect(html).not.toContain("Fee exempted");
  });
});
