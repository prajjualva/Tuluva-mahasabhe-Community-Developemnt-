/** Presentation only: server status codes and transition rules remain unchanged. */
export function readableRecordLabel(value: string) {
  const labels: Record<string, string> = {
    PENDING_COORDINATOR_APPROVAL: "Awaiting Coordinator review",
    PENDING_ADMIN_APPROVAL: "Awaiting Admin approval",
    PAYMENT_PENDING: "Payment pending",
    NOT_REGISTERED: "Not registered",
  };
  if (labels[value]) return labels[value];
  const words = value.replaceAll("_", " ").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}
