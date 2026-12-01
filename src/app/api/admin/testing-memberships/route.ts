import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "../../../../server/http/authorize";
import {
  approveTestingMembershipInvitations,
  listTestingMembershipInvitations,
} from "../../../../server/members/testing-membership-service";

export async function GET(request: NextRequest) {
  try {
    await requireApiPermission(request, "admin:*");
    return NextResponse.json(await listTestingMembershipInvitations(), {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch {
    return NextResponse.json({ error: "Request denied" }, { status: 403 });
  }
}
export async function POST(request: NextRequest) {
  try {
    const actor = await requireApiPermission(request, "admin:*");
    return NextResponse.json(
      await approveTestingMembershipInvitations(actor.userId, await request.json()),
    );
  } catch (error) {
    const denied =
      error instanceof Error &&
      ["Forbidden", "Unauthenticated", "Session expired"].includes(error.message);
    return NextResponse.json(
      {
        error: denied
          ? "Request denied"
          : "Invitations could not be approved. Check email addresses, revoked invitations and the testing-team limit.",
      },
      { status: denied ? 403 : 400 },
    );
  }
}
