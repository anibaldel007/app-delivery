import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ApiDriver, ApiEvent, ApiOrder, ApiProduct, ApiRestaurant } from "@/lib/api-adapters";
import { DeliveryProvider, useDelivery } from "./store";

const { toastError, toastSuccess } = vi.hoisted(() => ({
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

const RESTAURANT: ApiRestaurant = {
  id: "rest_01",
  name: "La Milpa",
  branch: "Roma Norte",
  city: "CDMX",
  initials: "LM",
  active: true,
};

const PRODUCTS: ApiProduct[] = [
  {
    id: "p1",
    restaurantId: "rest_01",
    name: "Taco al pastor",
    description: "Con piña",
    category: "Tacos",
    priceCents: 2500,
    photo: 1,
    available: true,
  },
  {
    id: "p2",
    restaurantId: "rest_01",
    name: "Agua de horchata",
    description: "Fría",
    category: "Bebidas",
    priceCents: 1200,
    photo: 2,
    available: true,
  },
];

const DRIVERS: ApiDriver[] = [
  { id: "driver_01", restaurantId: "rest_01", name: "Luis", active: true },
];

function makeOrder(overrides: Partial<ApiOrder> = {}): ApiOrder {
  return {
    code: "DOS-1041",
    restaurantId: "rest_01",
    branch: "Roma Norte",
    customer: { name: "Ana", phone: "555 123", address: "Calle 1" },
    items: [
      {
        productId: "p1",
        name: "Taco al pastor",
        unitPriceCents: 2500,
        quantity: 2,
        lineTotalCents: 5000,
      },
    ],
    subtotalCents: 5000,
    totalCents: 5000,
    status: "created",
    posStatus: "draft",
    driverId: null,
    createdAt: "2026-12-08T18:00:00.000Z",
    updatedAt: "2026-12-08T18:00:00.000Z",
    ...overrides,
  };
}

function makeEvent(overrides: Partial<ApiEvent> = {}): ApiEvent {
  return {
    id: "evt_1",
    orderId: "DOS-1041",
    type: "created",
    label: "Pedido creado",
    from: null,
    to: "created",
    actor: "Ana",
    module: "customer",
    timestamp: "2026-12-08T18:00:00.000Z",
    traceId: "trace_1",
    ...overrides,
  };
}

type Call = { method: string; path: string; body: unknown };
type Handler = (call: Call) => Response | Promise<Response>;

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function createServer(initial: { orders?: ApiOrder[]; events?: ApiEvent[] } = {}) {
  const server = {
    orders: initial.orders ?? [makeOrder()],
    events: initial.events ?? [makeEvent()],
    mutations: {} as Record<string, Handler | undefined>,
  };
  const calls: Call[] = [];

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const call: Call = {
      method: init?.method ?? "GET",
      path: `${url.pathname}${url.search}`,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);

    const key = `${call.method} ${url.pathname}`;
    const mutation = server.mutations[key];
    if (mutation) return mutation(call);

    switch (key) {
      case "GET /api/restaurants":
        return json([RESTAURANT]);
      case "GET /api/products":
        return json(PRODUCTS);
      case "GET /api/drivers":
        return json(DRIVERS);
      case "GET /api/orders":
        return json(server.orders);
      case "GET /api/events":
        return json(server.events);
      default:
        return json({ code: "NOT_FOUND", message: `Sin ruta ${key}` }, 404);
    }
  });

  vi.stubGlobal("fetch", fetchMock);
  return { server, calls, fetchMock };
}

function wrapper({ children }: { children: ReactNode }) {
  return <DeliveryProvider>{children}</DeliveryProvider>;
}

async function renderStore() {
  const hook = renderHook(() => useDelivery(), { wrapper });
  await waitFor(() => expect(hook.result.current.loaded).toBe(true));
  return hook;
}

describe("Delivery store in API mode", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_DATA_SOURCE", "api");
    window.localStorage.clear();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("bootstraps the neutral state from the API", async () => {
    const { calls } = createServer({ orders: [makeOrder(), makeOrder({ code: "DOS-1042" })] });

    const { result } = await renderStore();

    expect(result.current.mode).toBe("api");
    expect(result.current.connection).toBe("online");
    expect(result.current.state.restaurant).toMatchObject({
      id: "rest_01",
      name: "La Milpa",
      initials: "LM",
    });
    expect(result.current.state.products).toHaveLength(2);
    expect(result.current.state.drivers).toEqual([{ id: "driver_01", name: "Luis", active: true }]);
    expect(result.current.state.orders.map((order) => order.id)).toEqual(["DOS-1041", "DOS-1042"]);
    expect(result.current.state.events[0]?.id).toBe("evt_1");
    expect(calls.map((call) => call.path)).toEqual(
      expect.arrayContaining([
        "/api/restaurants?active=true",
        "/api/products?available=true",
        "/api/drivers",
        "/api/orders",
        "/api/events",
      ]),
    );
  });

  it("never touches localStorage", async () => {
    createServer();
    const getItem = vi.spyOn(window.localStorage, "getItem");
    const setItem = vi.spyOn(window.localStorage, "setItem");

    const { result } = await renderStore();
    act(() => result.current.add("p1"));
    expect(result.current.state.cart).toHaveLength(1);

    expect(getItem).not.toHaveBeenCalled();
    expect(setItem).not.toHaveBeenCalled();
  });

  it("creates an order from the confirmed API response and clears the cart", async () => {
    const { server, calls } = createServer();
    const { result } = await renderStore();
    act(() => result.current.add("p1"));

    const created = makeOrder({ code: "DOS-2045" });
    const event = makeEvent({ id: "evt_new", orderId: "DOS-2045" });
    server.mutations["POST /api/orders"] = () => json({ order: created, event });

    let id: string | undefined;
    await act(async () => {
      id = await result.current.createOrder("Ana", "555 123", "Calle 1");
    });

    expect(id).toBe("DOS-2045");
    expect(calls.find((call) => call.method === "POST")?.body).toEqual({
      restaurantId: "rest_01",
      customer: { name: "Ana", phone: "555 123", address: "Calle 1" },
      selection: [{ productId: "p1", quantity: 1 }],
      actor: "Ana",
    });
    expect(result.current.state.orders[0]?.id).toBe("DOS-2045");
    expect(result.current.state.cart).toHaveLength(0);
    expect(result.current.state.events[0]?.id).toBe("evt_new");
    expect(result.current.creatingOrder).toBe(false);
  });

  it("routes transitions, dispatch and payment to their endpoints", async () => {
    const ready = makeOrder({ code: "DOS-1042", status: "ready" });
    const delivered = makeOrder({
      code: "DOS-1043",
      status: "delivered",
      driverId: "driver_01",
    });
    const { server, calls } = createServer({ orders: [makeOrder(), ready, delivered] });
    const { result } = await renderStore();

    server.mutations["PATCH /api/orders/DOS-1041/transition"] = () =>
      json({
        order: makeOrder({ status: "confirmed" }),
        event: makeEvent({ id: "evt_confirmed", to: "confirmed", type: "status_changed" }),
      });
    await act(async () => {
      await result.current.advance("DOS-1041", "confirmed", { module: "pos", actor: "POS" });
    });
    expect(result.current.state.orders.find((order) => order.id === "DOS-1041")?.status).toBe(
      "confirmed",
    );

    server.mutations["PATCH /api/orders/DOS-1042/dispatch"] = () =>
      json({
        order: makeOrder({
          code: "DOS-1042",
          status: "out_for_delivery",
          driverId: "driver_01",
        }),
        event: makeEvent({
          id: "evt_dispatched",
          orderId: "DOS-1042",
          to: "out_for_delivery",
          type: "status_changed",
        }),
      });
    await act(async () => {
      await result.current.advance("DOS-1042", "out_for_delivery", {
        driverId: "driver_01",
        module: "driver",
        actor: "Luis",
      });
    });
    expect(result.current.state.orders.find((order) => order.id === "DOS-1042")?.status).toBe(
      "out_for_delivery",
    );

    server.mutations["PATCH /api/orders/DOS-1043/payment"] = () =>
      json({
        order: makeOrder({
          code: "DOS-1043",
          status: "delivered",
          driverId: "driver_01",
          posStatus: "paid",
        }),
        event: makeEvent({
          id: "evt_paid",
          orderId: "DOS-1043",
          to: null,
          type: "payment_closed",
        }),
      });
    await act(async () => {
      await result.current.close("DOS-1043");
    });
    expect(result.current.state.orders.find((order) => order.id === "DOS-1043")?.posStatus).toBe(
      "paid",
    );

    const paths = calls.map((call) => `${call.method} ${call.path}`);
    expect(paths).toEqual(
      expect.arrayContaining([
        "PATCH /api/orders/DOS-1041/transition",
        "PATCH /api/orders/DOS-1042/dispatch",
        "PATCH /api/orders/DOS-1043/payment",
      ]),
    );
    const dispatchCall = calls.find((call) => call.path.endsWith("/dispatch"));
    expect(dispatchCall?.body).toEqual({ driverId: "driver_01", module: "driver", actor: "Luis" });
    expect(result.current.pending).toEqual({});
  });

  it("keeps the order untouched on a network error", async () => {
    const { server } = createServer();
    const { result } = await renderStore();

    server.mutations["PATCH /api/orders/DOS-1041/transition"] = () => {
      throw new TypeError("Failed to fetch");
    };

    await act(async () => {
      await result.current.advance("DOS-1041", "confirmed", { module: "pos", actor: "POS" });
    });

    expect(result.current.state.orders[0]?.status).toBe("created");
    expect(result.current.state.events).toHaveLength(1);
    expect(toastError).toHaveBeenCalledWith(
      "No se pudo conectar con el servidor. Revisa que la API esté en línea.",
    );
  });

  it("refetches orders and events after a 409", async () => {
    const { server, calls } = createServer();
    const { result } = await renderStore();

    server.orders = [makeOrder({ status: "confirmed" })];
    server.events = [makeEvent({ id: "evt_synced", to: "confirmed" }), makeEvent()];
    server.mutations["PATCH /api/orders/DOS-1041/transition"] = () =>
      json(
        { status: 409, code: "INVALID_TRANSITION", message: "El pedido ya fue confirmado." },
        409,
      );

    await act(async () => {
      await result.current.advance("DOS-1041", "confirmed", { module: "pos", actor: "POS" });
    });

    expect(toastError).toHaveBeenCalledWith("El pedido ya fue confirmado.");
    expect(
      calls.filter((call) => call.method === "GET" && call.path === "/api/orders"),
    ).toHaveLength(2);
    expect(result.current.state.orders[0]?.status).toBe("confirmed");
    expect(result.current.state.events[0]?.id).toBe("evt_synced");
  });

  it("refreshes orders and events when the window regains focus", async () => {
    const { server, calls } = createServer();
    const { result } = await renderStore();

    server.orders = [
      makeOrder({ code: "DOS-3000", customer: { ...makeOrder().customer, name: "Nuevo" } }),
    ];
    server.events = [makeEvent({ id: "evt_focus" })];

    act(() => {
      window.dispatchEvent(new Event("focus"));
    });

    await waitFor(() => expect(result.current.state.orders[0]?.customer).toBe("Nuevo"));

    expect(result.current.state.events[0]?.id).toBe("evt_focus");
    expect(
      calls.filter((call) => call.method === "GET" && call.path === "/api/orders"),
    ).toHaveLength(2);
  });
});
