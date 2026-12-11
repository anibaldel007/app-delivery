import { afterEach, describe, expect, it, vi } from "vitest";

import type { ApiEvent } from "@/lib/api-adapters";
import { fetchEvents } from "./events";

const fetchMock = vi.fn();

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

const apiEvent: ApiEvent = {
  id: "evt_01",
  orderId: "DOS-1041",
  type: "created",
  label: "Pedido creado",
  from: null,
  to: "created",
  actor: "Ana",
  module: "customer",
  timestamp: "2026-12-08T17:20:00.000Z",
  traceId: "trace_abc123",
  driverId: null,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("event services", () => {
  it("lists and adapts events from GET /api/events", async () => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(jsonResponse([apiEvent]));

    const events = await fetchEvents();

    expect(events[0]).toEqual({
      id: "evt_01",
      orderId: "DOS-1041",
      type: "created",
      label: "Pedido creado",
      from: null,
      to: "created",
      actor: "Ana",
      module: "customer",
      timestamp: "2026-12-08T17:20:00.000Z",
      traceId: "trace_abc123",
    });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://localhost:8000/api/events");
  });
});
