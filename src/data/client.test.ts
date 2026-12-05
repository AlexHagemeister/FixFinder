import { describe, expect, it, vi } from "vitest";
import { addUpdate, getFeed, getProblem, join, photoIdFromPath, routePath, uploadPhoto } from "./client.ts";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

describe("data client", () => {
  it("fills in path parameters and the feed's query", async () => {
    vi.mocked(fetch).mockResolvedValue(json({ items: [], stillThere: null }));
    expect(routePath("addUpdate", { id: "a b" })).toBe("/api/data/problems/a%20b/updates");
    const result = await getFeed({ latitude: 37.87, longitude: -122.27 });
    expect(result).toEqual({ ok: true, data: { items: [], stillThere: null } });
    expect(vi.mocked(fetch).mock.calls[0]![0]).toBe("/api/data/feed?latitude=37.87&longitude=-122.27");
    await getFeed();
    expect(vi.mocked(fetch).mock.calls[1]![0]).toBe("/api/data/feed");
  });

  it("sends a JSON body with the route's method", async () => {
    vi.mocked(fetch).mockResolvedValue(json({ joinedCount: 5 }));
    expect(await join({ kind: "Rabble", id: "vine-sidewalk" })).toEqual({ ok: true, data: { joinedCount: 5 } });
    const [url, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(url).toBe("/api/data/joins");
    expect(init).toMatchObject({ method: "POST", body: JSON.stringify({ kind: "Rabble", id: "vine-sidewalk" }) });
    expect((init!.headers as Record<string, string>)["Content-Type"]).toBe("application/json");
  });

  it("uploads a photo as its own bytes and type", async () => {
    vi.mocked(fetch).mockResolvedValue(json({ photoId: "p1", url: "/api/data/photos/p1" }));
    const photo = new Blob(["jpeg"], { type: "image/jpeg" });
    await uploadPhoto(photo);
    const [, init] = vi.mocked(fetch).mock.calls[0]!;
    expect(init!.body).toBe(photo);
    expect((init!.headers as Record<string, string>)["Content-Type"]).toBe("image/jpeg");
  });

  it("answers 401 sign-in-required as needing sign-in", async () => {
    vi.mocked(fetch).mockResolvedValue(json({ error: "sign-in-required" }, 401));
    expect(await join({ kind: "Campaign", id: "c" })).toEqual({ ok: false, reason: "sign-in" });
  });

  it("passes the contract's other error codes through", async () => {
    vi.mocked(fetch).mockResolvedValue(json({ error: "rate-limited", message: "slow down" }, 429));
    expect(await addUpdate("p", { kind: "note", text: "x" }))
      .toEqual({ ok: false, reason: "error", status: 429, error: "rate-limited", message: "slow down" });
  });

  it("treats a Worker without the routes, a failed network, and a non-JSON answer as unavailable", async () => {
    // Today's live Worker answers every /api/data/* path like this.
    vi.mocked(fetch).mockResolvedValueOnce(json({ error: "Not found" }, 404));
    expect(await getProblem("x")).toEqual({ ok: false, reason: "unavailable" });
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect(await getFeed()).toEqual({ ok: false, reason: "unavailable" });
    vi.mocked(fetch).mockResolvedValueOnce(new Response("<!doctype html>", { headers: { "Content-Type": "text/html" } }));
    expect(await getFeed()).toEqual({ ok: false, reason: "unavailable" });
  });

  it("reads a photo id back out of its path", () => {
    expect(photoIdFromPath("/api/data/photos/abc%201")).toBe("abc 1");
    expect(photoIdFromPath("/assets/pothole.webp")).toBeUndefined();
  });
});
