CREATE TABLE "testing_membership_invitations" (
  "id" UUID NOT NULL,
  "externalId" UUID NOT NULL,
  "email" TEXT NOT NULL,
  "approvedById" UUID NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revokedAt" TIMESTAMP(3),
  "grantId" UUID,
  CONSTRAINT "testing_membership_invitations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "testing_membership_email_normalized" CHECK ("email" = lower(btrim("email"))),
  CONSTRAINT "testing_membership_inviter_fkey" FOREIGN KEY ("approvedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "testing_membership_grant_fkey" FOREIGN KEY ("grantId") REFERENCES "membership_grants"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "testing_membership_invitations_externalId_key" ON "testing_membership_invitations"("externalId");
CREATE UNIQUE INDEX "testing_membership_invitations_email_key" ON "testing_membership_invitations"("email");
CREATE UNIQUE INDEX "testing_membership_invitations_grantId_key" ON "testing_membership_invitations"("grantId");

INSERT INTO "scheme_settings" ("id", "key")
SELECT gen_random_uuid(), 'testingMembershipInvitationLimit'
WHERE NOT EXISTS (SELECT 1 FROM "scheme_settings" WHERE "key"='testingMembershipInvitationLimit');
INSERT INTO "scheme_setting_versions" ("id", "settingId", "value", "effectiveFrom")
SELECT gen_random_uuid(), s.id, '12'::jsonb, '2026-12-01T00:00:00Z'::timestamp
FROM "scheme_settings" s WHERE s.key='testingMembershipInvitationLimit'
AND NOT EXISTS (SELECT 1 FROM "scheme_setting_versions" v WHERE v."settingId"=s.id);
