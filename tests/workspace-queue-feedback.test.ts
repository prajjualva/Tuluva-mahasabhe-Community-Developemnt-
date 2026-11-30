import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RecordQueryFeedback } from "../src/app/components/record-query-feedback";
import { NomineeVerificationQueue } from "../src/app/components/nominee-verification";
import { CashReconciliation } from "../src/app/components/cash-reconciliation";
import { DueWaivers } from "../src/app/components/due-waivers";
import { CoordinatorDeathReportQueue } from "../src/app/coordinator/death-report-queue";
import { CoordinatorCommentModeration } from "../src/app/coordinator/comment-moderation";
import { CoordinatorNewsManagement } from "../src/app/coordinator/news-management";
import { AdminNewsQueue } from "../src/app/admin/news-queue";
import { AdminDeathSupportQueue } from "../src/app/admin/death-support-queue";
import { AdminSupportPaymentQueue } from "../src/app/admin/support-payment-queue";
import { AdminAuditFeed } from "../src/app/admin/audit-feed";
import { AdminFoundationLedger } from "../src/app/admin/foundation-ledger";
import { AdminWalletCredit } from "../src/app/admin/wallet-credit";
import { MemberProfile } from "../src/app/member/member-profile";
import { AdminMembershipAccess } from "../src/app/admin/membership-access";
import { AccountDeletionQueue } from "../src/app/admin/account-deletion-queue";
import { ContentReportQueue } from "../src/app/admin/content-report-queue";
import { AdminOverview } from "../src/app/admin/overview";

describe("workspace initial states are honest", () => {
  it.each<[string, React.ComponentType, string]>([
    ["nominees", NomineeVerificationQueue, "No nominee submissions"],
    ["remittances", CashReconciliation, "No outstanding collections"],
    ["waivers", DueWaivers, "No waiver requests"],
    ["Coordinator reports", CoordinatorDeathReportQueue, "No death reports await"],
    ["moderation", CoordinatorCommentModeration, "No assigned published"],
    ["Coordinator news", CoordinatorNewsManagement, "No Coordinator news"],
    ["Admin news", AdminNewsQueue, "No Foundation-wide news"],
    ["Admin death reviews", AdminDeathSupportQueue, "No death reports await"],
    ["support payments", AdminSupportPaymentQueue, "No Community Support cases"],
    ["ledger", AdminFoundationLedger, "No ledger entries"],
    ["audit", AdminAuditFeed, "0 audit records found"],
    ["profile", MemberProfile, "Complete membership payment"],
    ["membership activation", AdminMembershipAccess, "No pending registrations"],
    ["deletion requests", AccountDeletionQueue, "No pending deletion requests"],
    ["reported comments", ContentReportQueue, "No reports awaiting review"],
    ["Foundation dashboard", AdminOverview, "0 members"],
  ])("does not claim an empty result before %s loads", (_label, Component, falseClaim) => {
    const html = renderToStaticMarkup(React.createElement(Component));
    expect(html).toContain("Loading ");
    expect(html).not.toContain(falseClaim);
  });
  it("provides an explicit retry after an unavailable read", () => {
    const html = renderToStaticMarkup(
      React.createElement(RecordQueryFeedback, {
        loading: false,
        unavailable: true,
        label: "support cases",
        retry: async () => {},
      }),
    );
    expect(html).toContain("Could not load support cases");
    expect(html).toContain("Retry loading support cases");
    expect(html).not.toContain("No support cases");
  });
  it("requires member search and selection before a wallet credit can be submitted", () => {
    const html = renderToStaticMarkup(React.createElement(AdminWalletCredit));
    expect(html).toContain("Find the member");
    expect(html).toContain("Member receiving this credit");
    expect(html).toMatch(/<fieldset disabled=""/);
    expect(html).not.toContain("Member external ID");
  });
});
