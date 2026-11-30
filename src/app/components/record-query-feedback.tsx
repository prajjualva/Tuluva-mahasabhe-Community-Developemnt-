"use client";
export function RecordQueryFeedback({
  loading,
  unavailable,
  label,
  retry,
}: {
  loading: boolean;
  unavailable: boolean;
  label: string;
  retry: () => Promise<void>;
}) {
  if (loading) return <p role="status">Loading {label}…</p>;
  if (!unavailable) return null;
  return (
    <p role="status">
      Could not load {label}. Check your connection or sign in again.{" "}
      <button type="button" onClick={() => void retry()}>
        Retry loading {label}
      </button>
    </p>
  );
}
