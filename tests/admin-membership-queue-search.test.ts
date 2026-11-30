import { describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ findMany: vi.fn().mockResolvedValue([]) }));
vi.mock("../src/server/database/prisma", () => ({
  prisma: { member: { findMany: mocks.findMany } },
}));
import { listInitialMembershipQueue } from "../src/server/admin/admin-membership-access-service";

describe("membership activation reference lookup", () => {
  it("supports the compact member reference while retaining all eligibility filters", async () => {
    await listInitialMembershipQueue("MEM-22F80D5135F0");
    expect(mocks.findMany).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          status: { notIn: ["CLOSED", "DECEASED"] },
          user: { status: "ACTIVE" },
          membershipGrants: { none: {} },
          OR: expect.arrayContaining([
            {
              externalId: {
                gte: "22f80d51-35f0-0000-0000-000000000000",
                lte: "22f80d51-35f0-ffff-ffff-ffffffffffff",
              },
            },
          ]),
        }),
      }),
    );
  });
});
