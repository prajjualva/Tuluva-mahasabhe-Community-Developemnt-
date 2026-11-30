import { describe, expect, it } from "vitest";
import {
  referenceSearchRange,
  shortRecordReference,
  shortReceiptReference,
} from "../src/domain/record-reference";
describe("compact public record references", () => {
  it("formats stable readable aliases while leaving the original UUID untouched", () => {
    const id = "22f80d51-35f0-458a-ad89-18387043e7be";
    expect(shortRecordReference("MEM", id)).toBe("MEM-22F80D5135F0");
    expect(shortRecordReference("PAY", id)).toBe("PAY-22F80D5135F0");
    expect(id).toBe("22f80d51-35f0-458a-ad89-18387043e7be");
    expect(shortReceiptReference("RCP-2026-26AA1363C1334C33B30E1458E324A90F")).toBe(
      "RCP-2026-26AA1363C133",
    );
    expect(shortReceiptReference("CASH-42")).toBe("CASH-42");
  });
  it("maps searches to a bounded UUID range rather than selecting an arbitrary matching person", () => {
    const range = referenceSearchRange("mem-22f80d5135f0", "MEM")!;
    expect(range).toEqual({
      gte: "22f80d51-35f0-0000-0000-000000000000",
      lte: "22f80d51-35f0-ffff-ffff-ffffffffffff",
    });
    for (const id of [
      "22f80d51-35f0-458a-ad89-18387043e7be",
      "22f80d51-35f0-4fff-8fff-ffffffffffff",
    ])
      expect(id >= range.gte && id <= range.lte).toBe(true);
  });
  it.each([
    "PAY-22F80D5135F0",
    "MEM-22F8",
    "MEM-22F80D5135F0 OR 1=1",
    "MEM-22F80D5135F0/other",
    "MEM-XYZABCDEFGHI",
  ])("rejects unsupported member searches: %s", (value) => {
    expect(referenceSearchRange(value, "MEM")).toBeNull();
  });
});
