import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
const mocks = vi.hoisted(() => ({
  authorize: vi.fn(),
  payments: vi.fn(),
  count: vi.fn(),
  attention: vi.fn(),
}));
vi.mock("../src/server/http/authorize", () => ({ requireApiPermission: mocks.authorize }));
vi.mock("../src/server/database/prisma", () => ({
  prisma: {
    payment: { findMany: mocks.payments, count: mocks.count },
    auditLog: { findMany: mocks.attention },
  },
}));
import { GET } from "../src/app/api/admin/payments/route";
describe("Admin payment reconciliation boundary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.authorize.mockResolvedValue({ userId: "admin" });
    mocks.count.mockResolvedValue(1);
    mocks.attention.mockResolvedValue([]);
    mocks.payments.mockResolvedValue([
      {
        id: "internal-payment",
        externalId: "public-payment",
        amountPaise: 10000,
        method: "ONLINE",
        status: "FAILED",
        createdAt: new Date(),
        member: null,
        due: { purpose: "CONTRIBUTION" },
        receipt: null,
        refund: null,
      },
    ]);
  });
  it("shows failed payments truthfully and strips database keys", async () => {
    const response = await GET(
      new NextRequest("http://localhost/api/admin/payments?status=FAILED&page=2"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("x-total-count")).toBe("1");
    const body = await response.json();
    expect(body[0].status).toBe("FAILED");
    expect(JSON.stringify(body)).not.toContain("internal-payment");
    expect(mocks.payments.mock.calls[0][0]).toMatchObject({
      where: { status: "FAILED" },
      skip: 50,
      take: 50,
    });
  });
  it("separates successful refunds from still-settled payments", async () => {
    await GET(new NextRequest("http://localhost/api/admin/payments?status=REFUNDED"));
    expect(mocks.payments.mock.calls[0][0].where).toEqual({ refund: { status: "SUCCEEDED" } });
  });
  it("returns the waived fee separately without falsifying the retained gateway outcome", async () => {
    mocks.payments.mockResolvedValue([
      {
        id: "internal-payment",
        externalId: "public-payment",
        amountPaise: 100000,
        method: "ONLINE",
        status: "PENDING",
        createdAt: new Date(),
        member: null,
        due: { purpose: "PLAN_REGISTRATION", status: "WAIVED" },
        receipt: null,
        refund: null,
      },
    ]);
    const response = await GET(new NextRequest("http://localhost/api/admin/payments"));
    expect((await response.json())[0]).toMatchObject({
      status: "PENDING",
      feeExempted: true,
      receipt: null,
    });
  });
  it("keeps exempt unpaid orders out of the actionable pending filter", async () => {
    await GET(new NextRequest("http://localhost/api/admin/payments?status=PENDING"));
    expect(mocks.payments.mock.calls[0][0].where).toMatchObject({
      status: "PENDING",
      NOT: { due: { status: "WAIVED", purpose: { in: ["MEMBERSHIP", "PLAN_REGISTRATION"] } } },
    });
    expect(mocks.count.mock.calls[0][0].where).toEqual(mocks.payments.mock.calls[0][0].where);
  });
  it("offers a dedicated exempt-order filter while retaining received funds in normal reconciliation", async () => {
    await GET(new NextRequest("http://localhost/api/admin/payments?status=FEE_EXEMPTED"));
    expect(mocks.payments.mock.calls[0][0].where).toEqual({
      status: "PENDING",
      due: { status: "WAIVED", purpose: { in: ["MEMBERSHIP", "PLAN_REGISTRATION"] } },
    });
  });
  it("denies non-Admin access before looking up records", async () => {
    mocks.authorize.mockRejectedValue(new Error("Forbidden"));
    expect((await GET(new NextRequest("http://localhost/api/admin/payments"))).status).toBe(403);
    expect(mocks.payments).not.toHaveBeenCalled();
  });
  it("finds every matching compact member/payment reference using bounded UUID queries", async () => {
    await GET(new NextRequest("http://localhost/api/admin/payments?search=MEM-22F80D5135F0"));
    expect(mocks.payments.mock.calls[0][0].where.AND[0].OR).toContainEqual({
      member: {
        externalId: {
          gte: "22f80d51-35f0-0000-0000-000000000000",
          lte: "22f80d51-35f0-ffff-ffff-ffffffffffff",
        },
      },
    });
    await GET(new NextRequest("http://localhost/api/admin/payments?search=PAY-26AA1363C133"));
    expect(mocks.payments.mock.calls[1][0].where.AND[0].OR).toContainEqual({
      externalId: {
        gte: "26aa1363-c133-0000-0000-000000000000",
        lte: "26aa1363-c133-ffff-ffff-ffffffffffff",
      },
    });
  });
  it("rejects unknown status and mass-assignment query fields", async () => {
    expect(
      (
        await GET(
          new NextRequest("http://localhost/api/admin/payments?status=MADE_UP&memberId=foreign"),
        )
      ).status,
    ).toBe(403);
    expect(mocks.payments).not.toHaveBeenCalled();
  });
});
