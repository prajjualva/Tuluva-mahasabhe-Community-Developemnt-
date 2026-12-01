import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { prisma } from "../src/server/database/prisma";
import {
  approveTestingMembershipInvitations,
  claimTestingMembership,
  readTestingMembershipNotice,
} from "../src/server/members/testing-membership-service";
import { readOwnOnboarding } from "../src/server/members/onboarding-service";
import { createPaymentCommand, settlePayment } from "../src/server/payments/payment-service";
import { payDueFromWallet } from "../src/server/payments/wallet-service";
import { loginDestination } from "../src/server/auth/login-destination";
import { persistSession, signAccessToken } from "../src/server/auth/session";
import { POST as claimRoute } from "../src/app/api/member/testing-membership/claim/route";
import {
  GET as listRoute,
  POST as approveRoute,
} from "../src/app/api/admin/testing-memberships/route";

const databaseDescribe = process.env.RUN_DB_INTEGRATION_TESTS === "1" ? describe : describe.skip;
const prefix = `testing-team-${crypto.randomUUID()}-`;
async function fixture(verified = true) {
  const email = `${prefix}${crypto.randomUUID()}@example.invalid`;
  const admin = await prisma.user.create({
    data: {
      email: `${prefix}admin-${crypto.randomUUID()}@example.invalid`,
      roles: { create: { role: { connect: { code: "ADMIN" } } } },
    },
  });
  const member = await prisma.member.create({
    data: {
      fullName: "Isolated testing-team member",
      address: "Isolated test address",
      status: "GRACE",
      user: {
        create: {
          email,
          emailVerifiedAt: verified ? new Date() : null,
          roles: { create: { role: { connect: { code: "MEMBER" } } } },
        },
      },
      memberships: { create: { status: "GRACE", periods: { create: { startsAt: new Date() } } } },
    },
  });
  const due = await prisma.due.create({
    data: {
      memberId: member.id,
      purpose: "MEMBERSHIP",
      amountPaise: 36900,
      dueAt: new Date(Date.now() + 86400000),
    },
  });
  await prisma.member.update({ where: { id: member.id }, data: { registrationDueId: due.id } });
  return { admin, member, due, email };
}
async function invite(f: Awaited<ReturnType<typeof fixture>>) {
  return approveTestingMembershipInvitations(f.admin.id, {
    emails: [f.email],
    reason: "Initial membership for approved testing team",
    idempotencyKey: crypto.randomUUID(),
  });
}
async function request(userId: string, path: string, method: string, body?: unknown) {
  const token = await signAccessToken(userId, []);
  await persistSession(token, userId);
  return new NextRequest(`https://foundation.example${path}`, {
    method,
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

databaseDescribe("verified testing-team membership grants", () => {
  afterEach(async () => {
    // Invitation fixtures only, on the runner-enforced isolated database.
    await prisma.testingMembershipInvitation.deleteMany({
      where: { email: { startsWith: prefix } },
    });
  });
  it("requires approved exact email ownership, then atomically grants once without collecting money", async () => {
    const f = await fixture(false);
    expect(await claimTestingMembership(f.member.userId)).toEqual({ outcome: "NOT_INVITED" });
    await invite(f);
    expect(await claimTestingMembership(f.member.userId)).toEqual({
      outcome: "EMAIL_VERIFICATION_REQUIRED",
    });
    expect((await readOwnOnboarding(f.member.userId)).paymentRequired).toBe(true);
    await prisma.user.update({
      where: { id: f.member.userId },
      data: { emailVerifiedAt: new Date() },
    });
    const [first, concurrent] = await Promise.all([
      claimTestingMembership(f.member.userId),
      claimTestingMembership(f.member.userId),
    ]);
    expect(first.outcome).toBe("GRANTED");
    expect(concurrent.outcome).toBe("GRANTED");
    expect(await claimTestingMembership(f.member.userId)).toEqual({ outcome: "GRANTED" });
    expect(await prisma.membershipGrant.count({ where: { memberId: f.member.id } })).toBe(1);
    expect(
      await prisma.membershipPack.count({ where: { memberId: f.member.id, paymentId: null } }),
    ).toBe(1);
    expect(await prisma.payment.count({ where: { memberId: f.member.id } })).toBe(0);
    expect((await prisma.due.findUniqueOrThrow({ where: { id: f.due.id } })).status).toBe("WAIVED");
    expect((await readOwnOnboarding(f.member.userId)).testingTeam).toEqual({ granted: true });
    expect(await loginDestination(f.member.userId)).toBe("/member");
    const notice = await readTestingMembershipNotice(f.member.userId);
    expect(notice?.title).toBe("Welcome to the testing team");
    expect(
      await prisma.notification.count({
        where: { userId: f.member.userId, template: "TESTING_MEMBERSHIP_GRANTED" },
      }),
    ).toBe(1);
    expect(
      await prisma.auditLog.count({
        where: { entityId: f.member.id, action: "TESTING_MEMBERSHIP_GRANTED" },
      }),
    ).toBe(1);
  }, 180000);
  it("blocks new online and wallet membership commands but preserves plan and contribution dues", async () => {
    const f = await fixture();
    await invite(f);
    const command = {
      memberId: f.member.id,
      dueId: f.due.id,
      method: "ONLINE" as const,
      actorId: f.member.userId,
      idempotencyKey: crypto.randomUUID(),
    };
    await expect(createPaymentCommand(command)).rejects.toThrow("testing-team invitation");
    await expect(
      payDueFromWallet(f.member.id, f.due.id, f.member.userId, crypto.randomUUID()),
    ).rejects.toThrow("testing-team invitation");
    const contribution = await prisma.due.create({
      data: {
        memberId: f.member.id,
        purpose: "CONTRIBUTION",
        amountPaise: 10000,
        dueAt: new Date(Date.now() + 86400000),
      },
    });
    const plan = await prisma.due.create({
      data: {
        memberId: f.member.id,
        purpose: "PLAN_REGISTRATION",
        amountPaise: 100000,
        dueAt: new Date(Date.now() + 86400000),
      },
    });
    await claimTestingMembership(f.member.userId);
    const rows = await prisma.due.findMany({ where: { id: { in: [contribution.id, plan.id] } } });
    expect(rows.map((row) => row.status)).toEqual(["PENDING", "PENDING"]);
    expect(rows.map((row) => row.amountPaise).sort((a, b) => a - b)).toEqual([10000, 100000]);
  }, 180000);
  it("leaves pending checkout funds intact for Admin review, and accepts later captured funds", async () => {
    const f = await fixture();
    const payment = await createPaymentCommand({
      memberId: f.member.id,
      dueId: f.due.id,
      method: "ONLINE",
      actorId: f.member.userId,
      idempotencyKey: crypto.randomUUID(),
    });
    await invite(f);
    expect(await claimTestingMembership(f.member.userId)).toEqual({
      outcome: "ADMIN_REVIEW_REQUIRED",
    });
    expect(await prisma.membershipGrant.count({ where: { memberId: f.member.id } })).toBe(0);
    const settled = await settlePayment(payment.id, undefined, `captured-${crypto.randomUUID()}`);
    expect(settled.payment.status).toBe("SUCCEEDED");
    expect(await claimTestingMembership(f.member.userId)).toEqual({
      outcome: "EXISTING_MEMBERSHIP",
    });
    expect(await prisma.receipt.count({ where: { paymentId: payment.id } })).toBe(1);
    expect(
      await prisma.foundationLedger.count({ where: { relatedExternalId: payment.externalId } }),
    ).toBe(1);
    expect(await prisma.paymentRefund.count({ where: { paymentId: payment.id } })).toBe(0);
    expect(await readTestingMembershipNotice(f.member.userId)).toBe(null);
  }, 180000);
  it("rechecks live approver authority, revocation and unavailable member status", async () => {
    const f = await fixture();
    await invite(f);
    await prisma.userRole.updateMany({ where: { userId: f.admin.id }, data: { active: false } });
    expect(await claimTestingMembership(f.member.userId)).toEqual({
      outcome: "ADMIN_REVIEW_REQUIRED",
    });
    await prisma.testingMembershipInvitation.update({
      where: { email: f.email },
      data: { revokedAt: new Date() },
    });
    expect(await claimTestingMembership(f.member.userId)).toEqual({ outcome: "NOT_INVITED" });
    await prisma.member.update({ where: { id: f.member.id }, data: { status: "CLOSED" } });
    await expect(claimTestingMembership(f.member.userId)).rejects.toThrow("unavailable");
    expect(await prisma.membershipGrant.count({ where: { memberId: f.member.id } })).toBe(0);
  }, 180000);
  it("enforces the cohort cap and idempotency without exposing the cohort to Members", async () => {
    const f = await fixture();
    const emails = [
      f.email,
      ...Array.from({ length: 10 }, (_, i) => `${prefix}slot-${i}@example.invalid`),
    ];
    const command = {
      emails,
      reason: "Approved closed testing cohort",
      idempotencyKey: crypto.randomUUID(),
    };
    expect(await approveTestingMembershipInvitations(f.admin.id, command)).toEqual({
      approved: 11,
    });
    expect(await approveTestingMembershipInvitations(f.admin.id, command)).toEqual({
      approved: 11,
    });
    await expect(
      approveTestingMembershipInvitations(f.admin.id, { ...command, emails: [f.email] }),
    ).rejects.toThrow("Idempotency");
    const finalSlot = await Promise.allSettled(
      [0, 1].map((i) =>
        approveTestingMembershipInvitations(f.admin.id, {
          ...command,
          emails: [`${prefix}last-${i}@example.invalid`],
          idempotencyKey: crypto.randomUUID(),
        }),
      ),
    );
    expect(finalSlot.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(await prisma.testingMembershipInvitation.count()).toBe(12);
    await expect(
      approveTestingMembershipInvitations(f.admin.id, {
        ...command,
        emails: [`${prefix}extra@example.invalid`],
        idempotencyKey: crypto.randomUUID(),
      }),
    ).rejects.toThrow("limit");
    const path = "/api/admin/testing-memberships";
    expect((await listRoute(await request(f.member.userId, path, "GET"))).status).toBe(403);
    expect((await approveRoute(await request(f.member.userId, path, "POST", command))).status).toBe(
      403,
    );
    const response = await claimRoute(
      await request(f.member.userId, "/api/member/testing-membership/claim", "POST", {
        userId: f.admin.id,
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ outcome: "GRANTED" });
    expect(await prisma.membershipGrant.count({ where: { memberId: f.member.id } })).toBe(1);
  }, 180000);
});
