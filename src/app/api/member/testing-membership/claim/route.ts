import { NextRequest, NextResponse } from "next/server";
import { requireApiPermission } from "../../../../../server/http/authorize";
import { claimTestingMembership } from "../../../../../server/members/testing-membership-service";
import { scheduleNotificationDelivery } from "../../../../../server/notifications/notification-delivery-service";

export async function POST(request: NextRequest) {
  try {
    const actor = await requireApiPermission(request, "member:profile:write");
    const result = await claimTestingMembership(actor.userId);
    if (result.outcome === "GRANTED")
      scheduleNotificationDelivery({ userId: actor.userId, limit: 10 });
    return NextResponse.json(result, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return NextResponse.json(
      {
        error: "Testing membership is unavailable. Contact the Foundation before making a payment.",
      },
      { status: 403 },
    );
  }
}
