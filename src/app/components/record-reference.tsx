import { shortRecordReference, type ReferenceKind } from "../../domain/record-reference";

export function RecordReference({
  kind,
  externalId,
  label,
}: {
  kind: ReferenceKind;
  externalId: string;
  label: string;
}) {
  return (
    <details className="compact-record-reference">
      <summary>
        <span>{label}</span>
        <code>{shortRecordReference(kind, externalId)}</code>
      </summary>
      <span className="full-reference-label">Full reference</span>
      <code className="full-record-reference">{externalId}</code>
    </details>
  );
}
