import { z } from "zod";
import { isEmailOnlyPilot } from "../auth/otp-delivery";
import { isReviewWorkspace } from "../deployment/review-environment";

export type ExternalNotificationChannel = "EMAIL" | "SMS";
type DeliveryMessage = {
  destination: string;
  type: string;
  template: string;
  idempotencyKey: string;
  attachments?: Array<{ filename: string; content: string; content_type: "application/pdf" }>;
};
export type DeliveryResult = "ACCEPTED" | "RETRY" | "FAILED";
export type NotificationTransport = (message: DeliveryMessage) => Promise<DeliveryResult>;

const summaries: Record<string, [string, string]> = {
  TESTING_TEAM_REGISTERED: [
    "Your Tuluva Mahasabhe testing-team account",
    "Your account was created. Your initial membership is included as part of the testing team. Sign in and verify your email to activate it. Your membership documents follow activation. No initial membership payment is required; plan fees, event contributions and future renewals are separate. If you did not register, ignore this email.",
  ],
  TESTING_MEMBERSHIP_GRANTED: [
    "Welcome to the Tuluva Mahasabhe testing team",
    "Your initial membership has been granted free of charge as part of the testing team. Your ID card, certificate and fee exemption record are available in your member portal. Plan fees, event contributions and future renewals are separate.",
  ],
  MEMBERSHIP_GRANTED: [
    "Welcome to Tuluva Mahasabhe",
    "Foundation Admin approved your initial membership with a fee exemption. Your ID card, membership certificate and exemption record are attached. No payment was collected. Community Support Plan approval and support eligibility follow separate Foundation rules.",
  ],
  REGISTRATION: [
    "Tuluva Mahasabhe account created",
    "Your registration was received. Sign in, verify your email, then complete your initial membership payment. If you did not register, ignore this email.",
  ],
  MEMBERSHIP_ACTIVATED: [
    "Welcome to Tuluva Mahasabhe",
    "Your initial membership payment is verified. Welcome to the Tuluva Mahasabhe community development program of Tuluworld Foundation. Your membership ID card, certificate and payment receipt are attached. Your Community Support Plan approval and support eligibility follow separate Foundation rules.",
  ],
  COORDINATOR_ASSIGNED: [
    "Coordinator assignment",
    "Your Coordinator or member assignment was updated.",
  ],
  COORDINATOR_CHANGED: ["Coordinator assignment", "Your Coordinator assignment was updated."],
  COORDINATOR_APPOINTMENT: [
    "Coordinator appointment",
    "You have been appointed as a Coordinator. Sign in to see your referral code and Coordinator tools.",
  ],
  DUE_REMINDER: ["Membership or contribution due", "An outstanding due needs your attention."],
  DUE_EXPIRED: ["Payment deadline passed", "Review your outstanding dues and their status."],
  EVENT_CONTRIBUTION_DUE: [
    "New community support contribution",
    "A new contribution due is available.",
  ],
  MEMBERSHIP_GRACE_PERIOD: [
    "Membership update",
    "Review your membership status and renewal deadline.",
  ],
  PLAN_REGISTRATION: [
    "Community Support Plan update",
    "Review your plan status and any payment deadline.",
  ],
  PLAN_EXPIRY: ["Community Support Plan deadline", "Review your plan registration status."],
  PAYMENT_SUCCEEDED: [
    "Payment received",
    "A payment was recorded. View your payment history and receipt.",
  ],
  PAYMENT_FAILED: ["Payment update", "Review your payment status and next steps."],
  RECEIPT_GENERATED: [
    "Receipt available",
    "An official receipt is available in your payment history.",
  ],
  COMMUNITY_NEWS: [
    "Community update",
    "A community announcement is available in the member portal.",
  ],
};

function portalUrl(environment: Record<string, string | undefined>) {
  try {
    const url = new URL(environment.APP_URL ?? "");
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return new URL("/login", url).href;
  } catch {
    return null;
  }
}

export function notificationTransport(
  channel: ExternalNotificationChannel,
  environment: Record<string, string | undefined> = process.env,
  request: typeof fetch = fetch,
): NotificationTransport | null {
  if (isReviewWorkspace(environment)) return null;
  const portal = portalUrl(environment);
  if (!portal) return null;
  if (channel === "EMAIL") {
    const sender = z.string().email().safeParse(environment.RESEND_FROM_EMAIL);
    const apiKey = environment.RESEND_API_KEY;
    if (environment.EMAIL_PROVIDER !== "resend" || !sender.success || !apiKey || /\s/.test(apiKey))
      return null;
    if (
      (environment.NODE_ENV === "production" || environment.VERCEL === "1") &&
      /(^|[.@])resend\.dev$/i.test(sender.data)
    )
      return null;
    return async ({ destination, type, template, idempotencyKey, attachments }) => {
      if (!z.string().email().safeParse(destination).success) return "FAILED";
      if (
        ["MEMBERSHIP_ACTIVATED", "MEMBERSHIP_GRANTED"].includes(type) &&
        attachments?.length !== 3
      )
        return "FAILED";
      // External messages use controlled copy. Inbox titles, bodies and payloads can contain
      // private details or staff-entered text and never leave the member portal.
      const copyKey = [
        "COORDINATOR_APPOINTMENT",
        "TESTING_TEAM_REGISTERED",
        "TESTING_MEMBERSHIP_GRANTED",
      ].includes(template)
        ? template
        : type;
      const [subject, summary] = (Object.hasOwn(summaries, copyKey)
        ? summaries[copyKey]
        : undefined) ?? [
        "Tuluva Mahasabhe update",
        "You have a new notification in the member portal.",
      ];
      try {
        const response = await request("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: `Bearer ${apiKey}`,
            "idempotency-key": idempotencyKey,
          },
          body: JSON.stringify({
            from: `Tuluva Mahasabhe <${sender.data}>`,
            to: [destination],
            subject,
            text: `${summary}\n\nSign in to TuluWorld\n${portal}`,
            ...(["MEMBERSHIP_ACTIVATED", "MEMBERSHIP_GRANTED"].includes(type) &&
            attachments?.length === 3
              ? { attachments }
              : {}),
          }),
          signal: AbortSignal.timeout(8000),
          redirect: "error",
        });
        if (!response.ok) return outcomeForStatus(response.status);
        return z.object({ id: z.string().min(1) }).safeParse(await response.json()).success
          ? "ACCEPTED"
          : "RETRY";
      } catch {
        return "RETRY";
      }
    };
  }
  if (isEmailOnlyPilot(environment)) return null;
  const target = environment.SMS_NOTIFICATION_TRANSPORT_URL;
  const token = environment.SMS_NOTIFICATION_TRANSPORT_TOKEN;
  if (!target || !token || /\s/.test(token)) return null;
  let bridge: URL;
  try {
    bridge = new URL(target);
    if (bridge.protocol !== "https:" || bridge.username || bridge.password) return null;
  } catch {
    return null;
  }
  return async ({ destination, type, template, idempotencyKey }) => {
    if (!/^\+[1-9]\d{7,14}$/.test(destination)) return "FAILED";
    try {
      const response = await request(bridge, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${token}`,
          "idempotency-key": idempotencyKey,
        },
        body: JSON.stringify({
          destination,
          template: template === "COORDINATOR_APPOINTMENT" ? template : type,
          portalUrl: portal,
        }),
        signal: AbortSignal.timeout(8000),
        redirect: "error",
      });
      if (!response.ok) return outcomeForStatus(response.status);
      return z.object({ id: z.string().min(1) }).safeParse(await response.json()).success
        ? "ACCEPTED"
        : "RETRY";
    } catch {
      return "RETRY";
    }
  };
}

function outcomeForStatus(status: number): DeliveryResult {
  return status === 408 || status === 409 || status === 429 || status >= 500 ? "RETRY" : "FAILED";
}
