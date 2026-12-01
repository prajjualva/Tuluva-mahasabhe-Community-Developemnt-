import { z } from "zod";
import { prisma } from "../database/prisma";
import { effectiveSchemeNumber } from "../database/scheme-policy";
import { isDuePayable, runSerializablePaymentTransaction } from "../payments/payment-integrity";
import { refreshMembershipFinancialStatus } from "../membership/membership-lifecycle-service";
import { issueGrantedMembershipPackInTransaction } from "./membership-pack-service";
import { createInAppNotificationInTransaction } from "../notifications/notification-service";

export const testingInvitationCommand = z
  .object({
    emails: z
      .array(z.string().trim().toLowerCase().pipe(z.email().max(320)))
      .min(1)
      .max(100),
    reason: z.string().trim().min(8).max(1000),
    idempotencyKey: z.uuid(),
  })
  .strict();
const adminWhere = {
  status: "ACTIVE" as const,
  roles: {
    some: { active: true, role: { permissions: { some: { permission: { code: "admin:*" } } } } },
  },
};

export async function approveTestingMembershipInvitations(actorId: string, raw: unknown) {
  const input = testingInvitationCommand.parse(raw);
  const emails = [...new Set(input.emails)].sort();
  return runSerializablePaymentTransaction(async (tx) => {
    if (!(await tx.user.findFirst({ where: { id: actorId, ...adminWhere }, select: { id: true } })))
      throw new Error("Forbidden");
    const replay = await tx.auditLog.findFirst({
      where: {
        action: "TESTING_MEMBERSHIP_INVITATIONS_APPROVED",
        actorId,
        afterState: { path: ["idempotencyKey"], equals: input.idempotencyKey },
      },
      select: { afterState: true, reason: true },
    });
    if (replay) {
      const previous = replay.afterState as { emails?: string[] };
      if (
        JSON.stringify(previous.emails) !== JSON.stringify(emails) ||
        replay.reason !== input.reason
      )
        throw new Error("Idempotency key is already in use");
      return { approved: emails.length };
    }
    const existing = await tx.testingMembershipInvitation.findMany({ select: { email: true } });
    const additions = emails.filter((email) => !existing.some((row) => row.email === email));
    if (
      await tx.testingMembershipInvitation.count({
        where: { email: { in: emails }, revokedAt: { not: null } },
      })
    )
      throw new Error("A revoked invitation requires Foundation review");
    const limit = await effectiveSchemeNumber(tx, "testingMembershipInvitationLimit");
    if (existing.length + additions.length > limit)
      throw new Error("Testing-team invitation limit reached");
    await tx.testingMembershipInvitation.createMany({
      data: additions.map((email) => ({ email, approvedById: actorId, reason: input.reason })),
    });
    await tx.auditLog.create({
      data: {
        actorId,
        actorRole: "ADMIN",
        action: "TESTING_MEMBERSHIP_INVITATIONS_APPROVED",
        entityType: "TestingMembershipInvitation",
        entityId: actorId,
        reason: input.reason,
        afterState: { emails, added: additions.length, idempotencyKey: input.idempotencyKey },
      },
    });
    return { approved: emails.length };
  });
}

export async function listTestingMembershipInvitations() {
  const [invitations, limit] = await Promise.all([
    prisma.testingMembershipInvitation.findMany({
      orderBy: { createdAt: "asc" },
      select: { externalId: true, email: true, revokedAt: true, grantId: true },
    }),
    effectiveSchemeNumber(prisma, "testingMembershipInvitationLimit"),
  ]);
  return {
    limit,
    invitations: invitations.map((row) => ({
      externalId: row.externalId,
      email: row.email,
      status: row.revokedAt ? "REVOKED" : row.grantId ? "ACTIVATED" : "INVITED",
    })),
  };
}

/** An approved email address is never proof of ownership; verification is mandatory. */
export async function claimTestingMembership(userId: string) {
  return runSerializablePaymentTransaction(
    async (tx) => {
      const member = await tx.member.findUnique({
        where: { userId },
        include: {
          user: { select: { email: true, emailVerifiedAt: true, status: true } },
          membershipGrants: { select: { id: true } },
        },
      });
      if (
        !member?.user.email ||
        member.user.status !== "ACTIVE" ||
        ["CLOSED", "DECEASED"].includes(member.status)
      )
        throw new Error("Membership is unavailable");
      const invitation = await tx.testingMembershipInvitation.findUnique({
        where: { email: member.user.email.toLowerCase() },
      });
      if (!invitation || invitation.revokedAt) return { outcome: "NOT_INVITED" } as const;
      if (!member.user.emailVerifiedAt) return { outcome: "EMAIL_VERIFICATION_REQUIRED" } as const;
      if (invitation.grantId) {
        const grant = await tx.membershipGrant.findUniqueOrThrow({
          where: { id: invitation.grantId },
          select: { memberId: true },
        });
        if (grant.memberId !== member.id) throw new Error("Invitation already claimed");
        return { outcome: "GRANTED" } as const;
      }
      if (
        !(await tx.user.findFirst({
          where: { id: invitation.approvedById, ...adminWhere },
          select: { id: true },
        }))
      )
        return { outcome: "ADMIN_REVIEW_REQUIRED" } as const;
      if (!member.registrationDueId || member.membershipGrants.length)
        return { outcome: "EXISTING_MEMBERSHIP" } as const;
      const due = await tx.due.findUniqueOrThrow({ where: { id: member.registrationDueId } });
      if (due.memberId !== member.id || due.purpose !== "MEMBERSHIP")
        throw new Error("Initial membership is unavailable");
      if (due.status === "PAID") return { outcome: "EXISTING_MEMBERSHIP" } as const;
      if (
        !isDuePayable(due) ||
        (await tx.payment.count({
          where: { dueId: due.id, status: { in: ["PENDING", "SUCCEEDED"] } },
        }))
      )
        return { outcome: "ADMIN_REVIEW_REQUIRED" } as const;
      const grant = await tx.membershipGrant.create({
        data: {
          memberId: member.id,
          approvedById: invitation.approvedById,
          reason: invitation.reason,
          idempotencyKey: `testing-invitation:${invitation.externalId}`,
        },
      });
      await tx.due.update({ where: { id: due.id }, data: { status: "WAIVED" } });
      await tx.testingMembershipInvitation.update({
        where: { id: invitation.id },
        data: { grantId: grant.id },
      });
      await refreshMembershipFinancialStatus(tx, member.id);
      await issueGrantedMembershipPackInTransaction(tx, grant.id);
      await createInAppNotificationInTransaction(tx, {
        userId,
        type: "SYSTEM",
        template: "TESTING_MEMBERSHIP_GRANTED",
        title: "Welcome to the testing team",
        body: "Your initial membership has been granted free of charge as part of the Tuluva Mahasabhe testing team. No membership payment is required for this initial billing cycle. Community Support Plan fees and event contributions are separate.",
        relatedExternalId: invitation.externalId,
        idempotencyKey: `testing-membership-welcome:${invitation.externalId}`,
      });
      await tx.auditLog.create({
        data: {
          actorId: invitation.approvedById,
          actorRole: "ADMIN",
          action: "TESTING_MEMBERSHIP_GRANTED",
          entityType: "Member",
          entityId: member.id,
          reason: invitation.reason,
          beforeState: { dueStatus: due.status },
          afterState: {
            invitationExternalId: invitation.externalId,
            dueExternalId: due.externalId,
            grantExternalId: grant.externalId,
            waivedAmountPaise: due.amountPaise,
            emailOwnershipVerified: true,
            noMoneyCollected: true,
          },
        },
      });
      return { outcome: "GRANTED" } as const;
    },
    { timeoutMs: 60_000 },
  );
}

export async function readTestingInvitation(email: string | null) {
  if (!email) return null;
  const row = await prisma.testingMembershipInvitation.findUnique({
    where: { email: email.toLowerCase() },
    select: { grantId: true, revokedAt: true },
  });
  return row && !row.revokedAt ? { granted: !!row.grantId } : null;
}

export async function readTestingMembershipNotice(userId: string) {
  return prisma.notification.findFirst({
    where: { userId, template: "TESTING_MEMBERSHIP_GRANTED", readAt: null },
    orderBy: { createdAt: "desc" },
    select: { externalId: true, title: true, body: true },
  });
}
