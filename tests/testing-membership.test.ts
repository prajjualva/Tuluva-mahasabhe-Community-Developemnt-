import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MembershipPayment } from "../src/app/membership-payment/payment";
import { TestingMembershipWelcome } from "../src/app/components/pending-dues-reminder";
import { onboardingPathAllowed } from "../src/server/members/paid-onboarding";
import { testingInvitationCommand } from "../src/server/members/testing-membership-service";
const initial = {
  fullName: "Test member",
  email: "tester@example.invalid",
  emailVerified: true,
  paymentRequired: true,
  grantApproved: false,
  testingTeam: null,
  onlineAvailable: true,
  walletBalancePaise: 0,
  due: {
    externalId: crypto.randomUUID(),
    amountPaise: 36900,
    payable: true,
    status: "PENDING" as const,
  },
  pendingPayment: null,
};
describe("testing-team onboarding", () => {
  it("replaces payment demands only for invited testers, retaining email verification", () => {
    const normal = renderToStaticMarkup(
      createElement(MembershipPayment, { initial, emailOnly: true }),
    );
    expect(normal).toContain("Pay ₹369.00 securely");
    const invited = { ...initial, testingTeam: { granted: false } };
    const tester = renderToStaticMarkup(
      createElement(MembershipPayment, { initial: invited, emailOnly: true }),
    );
    expect(tester).toContain("Activate free membership");
    expect(tester).not.toContain("Pay ₹369.00");
    expect(tester).toContain("future membership renewals are separate");
    const unverified = renderToStaticMarkup(
      createElement(MembershipPayment, {
        initial: { ...invited, emailVerified: false },
        emailOnly: true,
      }),
    );
    expect(unverified).toContain("Verify your email");
    expect(unverified).not.toContain("Activate free membership");
    expect(unverified).not.toContain("Pay ₹369.00");
  });
  it("allows only the self claim command through onboarding restrictions", () => {
    expect(onboardingPathAllowed("/api/member/testing-membership/claim", "POST")).toBe(true);
    expect(onboardingPathAllowed("/api/member/testing-membership/claim", "GET")).toBe(false);
    expect(onboardingPathAllowed("/api/admin/testing-memberships", "POST")).toBe(false);
  });
  it("normalizes exact email addresses and rejects undeclared identity/grant inputs", () => {
    const command = {
      emails: ["  Tester@Example.invalid "],
      reason: "Approved testing team",
      idempotencyKey: crypto.randomUUID(),
    };
    expect(testingInvitationCommand.parse(command).emails).toEqual(["tester@example.invalid"]);
    expect(
      testingInvitationCommand.safeParse({ ...command, memberId: crypto.randomUUID() }).success,
    ).toBe(false);
    expect(testingInvitationCommand.safeParse({ ...command, emails: ["bad"] }).success).toBe(false);
  });
  it("presents an accessible welcome rather than a payment reminder", () => {
    const html = renderToStaticMarkup(
      createElement(TestingMembershipWelcome, {
        notice: {
          externalId: crypto.randomUUID(),
          title: "Welcome to the testing team",
          body: "Your initial membership has been granted free of charge.",
        },
        busy: false,
        error: "",
        onDismiss() {},
      }),
    );
    expect(html).toContain('id="pending-dues-title"');
    expect(html).toContain("granted free of charge");
    expect(html).not.toContain("Continue payment");
  });
});
