import { describe, expect, it } from "vitest";

import {
  centsToBs,
  toCreateOrderPayload,
  toDriver,
  toEvent,
  toOrder,
  toProduct,
  toRestaurant,
  toSelection,
  type ApiDriver,
  type ApiEvent,
  type ApiOrder,
  type ApiProduct,
  type ApiRestaurant,
} from "./api-adapters";

const apiRestaurant: ApiRestaurant = {
  id: "rest_01",
  name: "La Milpa",
  branch: "Roma Norte",
  city: "CDMX",
  initials: "LM",
  currency: "BOB",
  timeZone: "America/La_Paz",
  active: true,
};

const apiProduct: ApiProduct = {
  id: "p2",
  restaurantId: "rest_01",
  name: "Tacos de birria",
  description: "Tres tacos, consomé y salsa de la casa",
  category: "Platos fuertes",
  priceCents: 14500,
  photo: 1,
  available: true,
};

const apiDriver: ApiDriver = {
  id: "driver_01",
  restaurantId: "rest_01",
  name: "Luis",
  active: true,
};

// Mirrors a real GET /api/orders row: customer object, unitPriceCents and a
// null driverId for an unassigned order.
const apiOrder: ApiOrder = {
  code: "DOS-1041",
  restaurantId: "rest_01",
  branch: "Roma Norte",
  customer: {
    name: "María González",
    phone: "555 010 2020",
    address: "Colima 145, Roma Norte",
  },
  items: [
    {
      productId: "p2",
      name: "Tacos de birria",
      unitPriceCents: 14500,
      quantity: 2,
      lineTotalCents: 29000,
    },
    {
      productId: "p5",
      name: "Agua de jamaica",
      unitPriceCents: 3500,
      quantity: 1,
      lineTotalCents: 3500,
    },
  ],
  subtotalCents: 32500,
  totalCents: 32500,
  status: "out_for_delivery",
  posStatus: "draft",
  driverId: null,
  createdAt: "2026-12-08T17:20:00.000Z",
  updatedAt: "2026-12-08T17:32:00.000Z",
};

const apiEvent: ApiEvent = {
  id: "evt_01",
  orderId: "DOS-1041",
  type: "status_changed",
  label: "En ruta",
  from: "ready",
  to: "out_for_delivery",
  actor: "Luis",
  module: "driver",
  timestamp: "2026-12-08T17:32:00.000Z",
  traceId: "trace_abc123",
  driverId: "driver_01",
};

describe("api adapters", () => {
  it("converts cents to Bs", () => {
    expect(centsToBs(14500)).toBe(145);
    expect(centsToBs(3500)).toBe(35);
    expect(centsToBs(0)).toBe(0);
  });

  it("maps catalog entities", () => {
    expect(toRestaurant(apiRestaurant)).toEqual({
      id: "rest_01",
      name: "La Milpa",
      branch: "Roma Norte",
      city: "CDMX",
      initials: "LM",
    });
    expect(toProduct(apiProduct)).toEqual({
      id: "p2",
      name: "Tacos de birria",
      description: "Tres tacos, consomé y salsa de la casa",
      price: 145,
      category: "Platos fuertes",
      photo: 1,
    });
    expect(toDriver(apiDriver)).toEqual({ id: "driver_01", name: "Luis", active: true });
  });

  it("maps an order, flattening the customer and cents fields", () => {
    const order = toOrder(apiOrder);

    expect(order).toMatchObject({
      id: "DOS-1041",
      restaurantId: "rest_01",
      branch: "Roma Norte",
      customer: "María González",
      phone: "555 010 2020",
      address: "Colima 145, Roma Norte",
      total: 325,
      status: "out_for_delivery",
      posStatus: "draft",
      driverId: undefined,
      createdAt: "2026-12-08T17:20:00.000Z",
      updatedAt: "2026-12-08T17:32:00.000Z",
    });
    expect(order.items).toEqual([
      { productId: "p2", quantity: 2, name: "Tacos de birria", unitPrice: 145 },
      { productId: "p5", quantity: 1, name: "Agua de jamaica", unitPrice: 35 },
    ]);
  });

  it("keeps a real driverId when the order is assigned", () => {
    expect(toOrder({ ...apiOrder, driverId: "driver_01" }).driverId).toBe("driver_01");
  });

  it("maps an event and drops the API-only driverId", () => {
    expect(toEvent(apiEvent)).toEqual({
      id: "evt_01",
      orderId: "DOS-1041",
      type: "status_changed",
      label: "En ruta",
      from: "ready",
      to: "out_for_delivery",
      actor: "Luis",
      module: "driver",
      timestamp: "2026-12-08T17:32:00.000Z",
      traceId: "trace_abc123",
    });
  });

  it("sends only productId and quantity in the selection", () => {
    expect(
      toSelection([
        { productId: "p2", quantity: 2 },
        { productId: "p5", quantity: 1 },
      ]),
    ).toEqual([
      { productId: "p2", quantity: 2 },
      { productId: "p5", quantity: 1 },
    ]);
  });

  it("builds the create-order payload with the customer as default actor", () => {
    expect(
      toCreateOrderPayload({
        restaurantId: "rest_01",
        customer: "Sofía Torres",
        phone: "555 010 3030",
        address: "Álvaro Obregón 95, Roma Norte",
        items: [{ productId: "p2", quantity: 1 }],
      }),
    ).toEqual({
      restaurantId: "rest_01",
      customer: {
        name: "Sofía Torres",
        phone: "555 010 3030",
        address: "Álvaro Obregón 95, Roma Norte",
      },
      selection: [{ productId: "p2", quantity: 1 }],
      actor: "Sofía Torres",
    });
  });
});
