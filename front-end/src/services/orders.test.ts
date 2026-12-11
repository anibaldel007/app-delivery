import { afterEach, describe, expect, it, vi } from "vitest";

import type { ApiEvent, ApiOrder, CreateOrderPayload } from "@/lib/api-adapters";
import { createOrder, dispatchOrder, fetchOrders, payOrder, transitionOrder } from "./orders";

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function initAt(index: number): RequestInit {
  const call = fetchMock.mock.calls[index];
  if (!call) throw new Error(`missing fetch call ${index}`);
  return call[1] as RequestInit;
}

function bodyAt(index: number): unknown {
  const body = initAt(index).body;
  return typeof body === "string" ? JSON.parse(body) : body;
}

const apiOrder: ApiOrder = {
  code: "DOS-1041",
  restaurantId: "rest_01",
  branch: "Roma Norte",
  customer: { name: "María González", phone: "555 010 2020", address: "Colima 145" },
  items: [
    {
      productId: "p2",
      name: "Tacos de birria",
      unitPriceCents: 14500,
      quantity: 1,
      lineTotalCents: 14500,
    },
  ],
  subtotalCents: 14500,
  totalCents: 14500,
  status: "confirmed",
  posStatus: "draft",
  driverId: null,
  createdAt: "2026-12-08T17:20:00.000Z",
  updatedAt: "2026-12-08T17:25:00.000Z",
};

const apiEvent: ApiEvent = {
  id: "evt_01",
  orderId: "DOS-1041",
  type: "status_changed",
  label: "Confirmado",
  from: "created",
  to: "confirmed",
  actor: "POS",
  module: "pos",
  timestamp: "2026-12-08T17:25:00.000Z",
  traceId: "trace_abc123",
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("order services", () => {
  it("lists orders from GET /api/orders", async () => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(jsonResponse([apiOrder]));

    const orders = await fetchOrders();

    expect(orders[0]).toMatchObject({ id: "DOS-1041", customer: "María González", total: 145 });
    expect(initAt(0).method).toBe("GET");
    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://localhost:8000/api/orders");
  });

  it("posts the create-order payload and returns the confirmed order and event", async () => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(jsonResponse({ order: apiOrder, event: apiEvent }, 201));

    const payload: CreateOrderPayload = {
      restaurantId: "rest_01",
      customer: { name: "Ana", phone: "555 123", address: "Calle 1" },
      selection: [{ productId: "p2", quantity: 1 }],
      actor: "Ana",
    };

    const result = await createOrder(payload);

    expect(result.order.id).toBe("DOS-1041");
    expect(result.event).toMatchObject({ id: "evt_01", type: "status_changed" });
    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://localhost:8000/api/orders");
    expect(initAt(0).method).toBe("POST");
    expect(bodyAt(0)).toEqual(payload);
  });

  it("sends driverId on a delivered transition and omits it otherwise", async () => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock
      .mockResolvedValueOnce(jsonResponse({ order: apiOrder, event: apiEvent }))
      .mockResolvedValueOnce(jsonResponse({ order: apiOrder, event: apiEvent }));

    await transitionOrder({
      code: "DOS-1041",
      to: "delivered",
      module: "driver",
      actor: "Luis",
      driverId: "driver_01",
    });
    await transitionOrder({ code: "DOS-1041", to: "confirmed", module: "pos", actor: "POS" });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "http://localhost:8000/api/orders/DOS-1041/transition",
    );
    expect(initAt(0).method).toBe("PATCH");
    expect(bodyAt(0)).toEqual({
      to: "delivered",
      module: "driver",
      actor: "Luis",
      driverId: "driver_01",
    });
    expect(bodyAt(1)).toEqual({ to: "confirmed", module: "pos", actor: "POS" });
  });

  it("encodes the order code and posts the dispatch body", async () => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(jsonResponse({ order: apiOrder, event: apiEvent }));

    await dispatchOrder({
      code: "DOS-1041",
      driverId: "driver_01",
      module: "pos",
      actor: "POS",
    });

    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://localhost:8000/api/orders/DOS-1041/dispatch");
    expect(initAt(0).method).toBe("PATCH");
    expect(bodyAt(0)).toEqual({ driverId: "driver_01", module: "pos", actor: "POS" });
  });

  it("posts the payment body", async () => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(jsonResponse({ order: apiOrder, event: apiEvent }));

    await payOrder({ code: "DOS-1041", module: "pos", actor: "POS" });

    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://localhost:8000/api/orders/DOS-1041/payment");
    expect(initAt(0).method).toBe("PATCH");
    expect(bodyAt(0)).toEqual({ module: "pos", actor: "POS" });
  });
});
