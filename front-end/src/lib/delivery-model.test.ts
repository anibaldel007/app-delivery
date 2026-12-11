import { describe, it, expect } from "vitest";
import {
  API_PLACEHOLDER_RESTAURANT,
  createApiInitialState,
  defaultRestaurant,
  initialState,
  transitionOrder,
  transitions,
  cartTotal,
  money,
  formatTime,
  type Status,
} from "./delivery-model";

describe("Delivery rules", () => {
  const base = () => {
    const order = initialState().orders[0];
    if (!order) throw new Error("Missing seed order");
    return order;
  };
  const drivers = () => initialState().drivers;

  for (const [from, to] of [
    ["created", "confirmed"],
    ["confirmed", "preparing"],
    ["preparing", "ready"],
    ["ready", "out_for_delivery"],
    ["out_for_delivery", "delivered"],
    ["created", "cancelled"],
    ["confirmed", "cancelled"],
  ] as [Status, Status][]) {
    it(`${from} → ${to}`, () => {
      const order = {
        ...base(),
        status: from,
        driverId: from === "created" ? undefined : "driver_01",
      };
      expect(transitionOrder(order, to, { driverId: "driver_01", drivers: drivers() }).status).toBe(
        to,
      );
    });
  }

  it("blocks every invalid transition", () => {
    for (const from of Object.keys(transitions) as Status[])
      for (const to of Object.keys(transitions) as Status[])
        if (!transitions[from].includes(to))
          expect(() =>
            transitionOrder({ ...base(), status: from, driverId: "driver_01" }, to, {
              driverId: "driver_01",
              drivers: drivers(),
            }),
          ).toThrow("Transición inválida");
  });

  it("requires a selected driver to dispatch", () => {
    expect(() =>
      transitionOrder({ ...base(), status: "ready", driverId: undefined }, "out_for_delivery", {
        drivers: drivers(),
      }),
    ).toThrow("Selecciona un repartidor");
  });

  it("rejects a rider that does not exist", () => {
    expect(() =>
      transitionOrder({ ...base(), status: "ready", driverId: undefined }, "out_for_delivery", {
        driverId: "driver_missing",
        drivers: drivers(),
      }),
    ).toThrow("no existe");
  });

  it("rejects an inactive rider", () => {
    expect(() =>
      transitionOrder({ ...base(), status: "ready", driverId: undefined }, "out_for_delivery", {
        driverId: "driver_01",
        drivers: [{ id: "driver_01", name: "Luis", active: false }],
      }),
    ).toThrow("no está activo");
  });

  it("does not reassign an order that already has a rider", () => {
    expect(() =>
      transitionOrder({ ...base(), status: "ready", driverId: "driver_01" }, "out_for_delivery", {
        driverId: "driver_02",
        drivers: [
          { id: "driver_01", name: "Luis", active: true },
          { id: "driver_02", name: "Ana", active: true },
        ],
      }),
    ).toThrow("ya tiene un repartidor asignado");
  });

  it("only lets the assigned rider complete delivery", () => {
    expect(() =>
      transitionOrder(
        { ...base(), status: "out_for_delivery", driverId: "driver_01" },
        "delivered",
        {
          driverId: "driver_02",
          drivers: [
            { id: "driver_01", name: "Luis", active: true },
            { id: "driver_02", name: "Ana", active: true },
          ],
        },
      ),
    ).toThrow("Solo el repartidor asignado");
  });

  it("does not deliver an order without an assigned rider", () => {
    expect(() =>
      transitionOrder({ ...base(), status: "out_for_delivery", driverId: undefined }, "delivered", {
        drivers: drivers(),
      }),
    ).toThrow("no tiene un repartidor asignado");
  });

  it("retains assigned driver on delivery", () => {
    expect(
      transitionOrder(
        { ...base(), status: "out_for_delivery", driverId: "driver_01" },
        "delivered",
        { driverId: "driver_01", drivers: drivers() },
      ).driverId,
    ).toBe("driver_01");
  });

  it("keeps accounting separate from delivered operational status", () => {
    expect(
      transitionOrder(
        { ...base(), status: "out_for_delivery", driverId: "driver_01" },
        "delivered",
        { driverId: "driver_01", drivers: drivers() },
      ).posStatus,
    ).toBe("draft");
  });

  it("marks accounting cancelled when a draft order is cancelled", () => {
    expect(transitionOrder(base(), "cancelled", { drivers: drivers() }).posStatus).toBe("cancel");
  });

  it("never overwrites a paid accounting state on cancellation", () => {
    expect(
      transitionOrder({ ...base(), status: "confirmed", posStatus: "paid" }, "cancelled", {
        drivers: drivers(),
      }).posStatus,
    ).toBe("paid");
  });

  it("seeds La Milpa, 12 products, Luis and the requested order states", () => {
    const s = initialState();
    expect(s.restaurant).toEqual(defaultRestaurant);
    expect(s.orders).toHaveLength(4);
    expect(s.orders.map((order) => order.status)).toEqual([
      "created",
      "confirmed",
      "ready",
      "out_for_delivery",
    ]);
    expect(s.products).toHaveLength(12);
    expect(s.drivers).toEqual([{ id: "driver_01", name: "Luis", active: true }]);
    expect(s.orders.every((order) => order.restaurantId === "rest_01")).toBe(true);
    expect(s.orders[0]?.driverId).toBeUndefined();
    expect(s.orders.slice(1).every((order) => order.driverId === "driver_01")).toBe(true);
  });

  it("seeds append-only events with actor, module and transition metadata", () => {
    const s = initialState();
    expect(s.events).toHaveLength(4);
    for (const event of s.events) {
      expect(event.actor).toBe("Sistema");
      expect(event.from).toBeNull();
      expect(event.to).not.toBeNull();
      expect(event.module).toMatch(/^(customer|pos|driver)$/);
      expect(event.traceId).toMatch(/^trace_demo_/);
    }
  });

  it("keeps the demo seed at 4 orders and 12 products", () => {
    const s = initialState();
    expect(s.orders).toHaveLength(4);
    expect(s.products).toHaveLength(12);
  });

  it("creates a neutral API state with a placeholder restaurant and empty collections", () => {
    const s = createApiInitialState();

    expect(s.restaurant).toEqual(API_PLACEHOLDER_RESTAURANT);
    expect(s.restaurant).toEqual({
      id: "",
      name: "Conectando…",
      branch: "—",
      city: "—",
      initials: "··",
    });
    expect(s.products).toEqual([]);
    expect(s.orders).toEqual([]);
    expect(s.events).toEqual([]);
    expect(s.drivers).toEqual([]);
    expect(s.cart).toEqual([]);
    expect(s.nextId).toBe(0);
  });

  it("calculates item totals from quantities", () => {
    expect(
      cartTotal(
        [
          { productId: "p2", quantity: 2 },
          { productId: "p5", quantity: 1 },
        ],
        initialState().products,
      ),
    ).toBe(325);
  });

  it("formats money in bolivianos with two decimals", () => {
    expect(money(85)).toMatch(/^Bs\s?85,00$/);
    expect(money(12.5)).toMatch(/12,50/);
    expect(money(1234.567)).toMatch(/1\.234,57/);
  });

  it("formats times deterministically in the demo time zone", () => {
    expect(formatTime("2026-12-08T18:00:00.000Z")).toMatch(/^02:00\b/);
    expect(formatTime("2026-12-08T18:00:00.000Z", true)).toMatch(/^02:00:00\b/);
  });
});
