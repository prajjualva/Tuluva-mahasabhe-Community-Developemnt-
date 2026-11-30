import { readRecord } from "./read-record";

export type RecordQuerySnapshot<T> = {
  data: T | null;
  loading: boolean;
  unavailable: boolean;
  ready: boolean;
};

/** One screen query, with latest-request ordering and no stale actionable records. */
export class RecordQuery<T> {
  private sequence = 0;
  private listeners = new Set<() => void>();
  private snapshot: RecordQuerySnapshot<T>;
  constructor(
    private readonly path: string | null,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    this.snapshot = { data: null, loading: path !== null, unavailable: false, ready: false };
  }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  invalidate = () => {
    this.sequence += 1;
  };
  private publish(snapshot: RecordQuerySnapshot<T>) {
    this.snapshot = snapshot;
    for (const listener of this.listeners) listener();
  }
  refresh = async () => {
    if (this.path === null) return;
    const request = ++this.sequence;
    this.publish({ data: null, loading: true, unavailable: false, ready: false });
    const result = await readRecord<T>(this.path, this.fetcher);
    if (request !== this.sequence) return;
    this.publish({
      data: result.ok ? result.data : null,
      loading: false,
      unavailable: !result.ok,
      ready: result.ok,
    });
  };
}
