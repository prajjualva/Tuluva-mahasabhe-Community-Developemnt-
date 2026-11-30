export type ReferenceKind = "MEM" | "PAY" | "ACC" | "CASE" | "DEP" | "REQ";
const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

/** Compact display/search alias. The complete UUID remains the authoritative identifier. */
export function shortRecordReference(kind: ReferenceKind, externalId: string) {
  return uuidPattern.test(externalId)
    ? `${kind}-${externalId.replaceAll("-", "").slice(0, 12).toUpperCase()}`
    : externalId;
}

/** Inclusive UUID range: return every matching record, never silently choose a prefix collision. */
export function referenceSearchRange(value: string, kind: ReferenceKind) {
  const match = new RegExp(`^${kind}-([A-F0-9]{12})$`, "i").exec(value.trim());
  if (!match) return null;
  const uuid = (hex: string) =>
    `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  return {
    gte: uuid(match[1].toLowerCase().padEnd(32, "0")),
    lte: uuid(match[1].toLowerCase().padEnd(32, "f")),
  };
}

export function shortReceiptReference(value: string) {
  return value.replace(
    /^((?:TEST-)?RCP-\d{4}-)([a-f0-9]{32})$/i,
    (_, prefix: string, id: string) => prefix + id.slice(0, 12).toUpperCase(),
  );
}
