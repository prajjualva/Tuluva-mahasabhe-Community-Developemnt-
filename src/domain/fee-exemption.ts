/** A waived fee obligation is separate from the outcome of its retained gateway order. */
export function isExemptedFeeDue(due: { purpose: string; status: string } | null | undefined) {
  return due?.status === "WAIVED" && ["MEMBERSHIP", "PLAN_REGISTRATION"].includes(due.purpose);
}
