import type { Prisma } from "@prisma/client";

export class TestingMembershipPaymentBlockedError extends Error {
  constructor() {
    super(
      "Your testing-team invitation includes initial membership. Activate it on the membership screen; do not make a duplicate payment.",
    );
  }
}

/** Only new commands are blocked. Captures/replays still preserve actual funds. */
export async function assertTestingMembershipPaymentAllowed(
  tx: Prisma.TransactionClient,
  memberId: string,
  due: { id: string; purpose: string },
) {
  if (due.purpose !== "MEMBERSHIP") return;
  const member = await tx.member.findUniqueOrThrow({
    where: { id: memberId },
    select: { registrationDueId: true, user: { select: { email: true } } },
  });
  if (member.registrationDueId !== due.id || !member.user.email) return;
  const invitation = await tx.testingMembershipInvitation.findUnique({
    where: { email: member.user.email.toLowerCase() },
    select: { revokedAt: true },
  });
  if (invitation && !invitation.revokedAt) throw new TestingMembershipPaymentBlockedError();
}
