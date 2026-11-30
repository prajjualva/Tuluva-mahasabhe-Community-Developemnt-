import { describe, expect, it, vi } from "vitest";
import { RecordQuery } from "../src/app/components/record-query-state";
const json = (value: unknown) => new Response(JSON.stringify(value));

describe("workspace read recovery", () => {
  it("does not report an empty queue or zero balance before a successful read", async () => {
    const query = new RecordQuery<{ balancePaise: number }>(
      "/wallet",
      vi.fn<typeof fetch>().mockResolvedValue(json({ balancePaise: 0 })),
    );
    expect(query.getSnapshot()).toEqual({
      data: null,
      ready: false,
      loading: true,
      unavailable: false,
    });
    await query.refresh();
    expect(query.getSnapshot()).toEqual({
      data: { balancePaise: 0 },
      ready: true,
      loading: false,
      unavailable: false,
    });
  });
  it.each([401, 403, 503])(
    "clears old decisions when a refresh returns %s and allows recovery",
    async (status) => {
      const fetcher = vi
        .fn<typeof fetch>()
        .mockResolvedValueOnce(json(["old record"]))
        .mockResolvedValueOnce(new Response("restricted diagnostic", { status }))
        .mockResolvedValueOnce(json([]));
      const query = new RecordQuery<string[]>("/queue", fetcher);
      await query.refresh();
      const pending = query.refresh();
      expect(query.getSnapshot().data).toBeNull();
      await pending;
      expect(query.getSnapshot()).toEqual({
        data: null,
        ready: false,
        loading: false,
        unavailable: true,
      });
      await query.refresh();
      expect(query.getSnapshot()).toEqual({
        data: [],
        ready: true,
        loading: false,
        unavailable: false,
      });
    },
  );
  it("discards an older response that arrives after the newest result", async () => {
    let resolveOld!: (value: Response) => void;
    const fetcher = vi
      .fn<typeof fetch>()
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOld = resolve;
          }),
      )
      .mockResolvedValueOnce(json(["new record"]));
    const query = new RecordQuery<string[]>("/queue", fetcher);
    const oldRead = query.refresh();
    await query.refresh();
    resolveOld(json(["obsolete record"]));
    await oldRead;
    expect(query.getSnapshot().data).toEqual(["new record"]);
  });
  it("ignores a completion after the screen was invalidated", async () => {
    let resolve!: (value: Response) => void;
    const query = new RecordQuery(
      "/queue",
      vi.fn<typeof fetch>().mockImplementation(
        () =>
          new Promise((done) => {
            resolve = done;
          }),
      ),
    );
    const listener = vi.fn();
    const unsubscribe = query.subscribe(listener);
    const pending = query.refresh();
    query.invalidate();
    unsubscribe();
    resolve(json(["private record"]));
    await pending;
    expect(query.getSnapshot().data).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
  });
  it("handles offline and invalid responses without leaving an endless loading state", async () => {
    const query = new RecordQuery(
      "/queue",
      vi
        .fn<typeof fetch>()
        .mockRejectedValueOnce(new Error("offline"))
        .mockResolvedValueOnce(new Response("not-json")),
    );
    await query.refresh();
    expect(query.getSnapshot().unavailable).toBe(true);
    await query.refresh();
    expect(query.getSnapshot()).toMatchObject({ data: null, loading: false, unavailable: true });
  });
  it("does not fetch an inactive section", async () => {
    const fetcher = vi.fn<typeof fetch>();
    const query = new RecordQuery(null, fetcher);
    await query.refresh();
    expect(fetcher).not.toHaveBeenCalled();
    expect(query.getSnapshot()).toEqual({
      data: null,
      ready: false,
      loading: false,
      unavailable: false,
    });
  });
});
