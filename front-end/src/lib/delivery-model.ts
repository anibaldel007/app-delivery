export type Status =
  "created" | "confirmed" | "preparing" | "ready" | "out_for_delivery" | "delivered" | "cancelled";
export type PosStatus = "draft" | "paid" | "cancel";
export type Module = "customer" | "pos" | "driver" | "system";
export type EventType = "created" | "status_changed" | "payment_closed" | "seed";

export type Product = {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  photo: number;
};
export type Item = {
  productId: string;
  quantity: number;
  name?: string | undefined; // snapshot stored on an order; the cart never needs it
  unitPrice?: number | undefined; // Bs; snapshot stored on an order
};
export type Driver = { id: string; name: string; active: boolean };
export type Restaurant = {
  id: string;
  name: string;
  branch: string;
  city: string;
  initials: string;
};
export type Order = {
  id: string;
  restaurantId: string;
  branch: string;
  customer: string;
  phone: string;
  address: string;
  items: Item[];
  total: number;
  status: Status;
  posStatus: PosStatus;
  driverId?: string | undefined;
  createdAt: string;
  updatedAt: string;
};
export type DeliveryEvent = {
  id: string;
  orderId: string;
  type: EventType;
  label: string;
  from: Status | null;
  to: Status | null;
  actor: string;
  module: Module;
  timestamp: string;
  traceId: string;
};
export type State = {
  restaurant: Restaurant;
  products: Product[];
  orders: Order[];
  events: DeliveryEvent[];
  drivers: Driver[];
  cart: Item[];
  nextId: number;
};

// Fixed demo clock keeps server and client renders deterministic (SSR hydration).
const DEMO_CLOCK = Date.parse("2026-12-08T18:00:00.000Z");
const DEMO_TIME_ZONE = "America/La_Paz";

export const defaultRestaurant: Restaurant = {
  id: "rest_01",
  name: "La Milpa",
  branch: "Roma Norte",
  city: "CDMX",
  initials: "LM",
};

// Shown on SSR and before the first API response in API mode, so the seed is
// never mistaken for real data.
export const API_PLACEHOLDER_RESTAURANT: Restaurant = {
  id: "",
  name: "Conectando…",
  branch: "—",
  city: "—",
  initials: "··",
};
export const categories = [
  "Todos",
  "Entradas",
  "Platos fuertes",
  "Bebidas",
  "Postres",
  "Para llevar",
];
export const labels: Record<Status, string> = {
  created: "Nuevo",
  confirmed: "Confirmado",
  preparing: "Preparando",
  ready: "Listo",
  out_for_delivery: "En ruta",
  delivered: "Entregado",
  cancelled: "Cancelado",
};
export const posLabels: Record<PosStatus, string> = {
  draft: "Borrador",
  paid: "Pagado",
  cancel: "Cancelado",
};
export const transitions: Record<Status, Status[]> = {
  created: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready"],
  ready: ["out_for_delivery"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
};

const currency = new Intl.NumberFormat("es-BO", {
  style: "currency",
  currency: "BOB",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const timeFormatter = new Intl.DateTimeFormat("es-BO", {
  hour: "2-digit",
  minute: "2-digit",
  timeZone: DEMO_TIME_ZONE,
});
const timeWithSecondsFormatter = new Intl.DateTimeFormat("es-BO", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  timeZone: DEMO_TIME_ZONE,
});
const dateTimeFormatter = new Intl.DateTimeFormat("es-BO", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: DEMO_TIME_ZONE,
});

export const money = (amount: number) => currency.format(amount);
export const formatTime = (timestamp: string, withSeconds = false) =>
  (withSeconds ? timeWithSecondsFormatter : timeFormatter).format(new Date(timestamp));
export const formatDateTime = (timestamp: string) => dateTimeFormatter.format(new Date(timestamp));

export const products: Product[] = [
  {
    id: "p1",
    name: "Guacamole de la casa",
    description: "Aguacate fresco, pico de gallo y totopos",
    price: 85,
    category: "Entradas",
    photo: 0,
  },
  {
    id: "p2",
    name: "Tacos de birria",
    description: "Tres tacos, consomé y salsa de la casa",
    price: 145,
    category: "Platos fuertes",
    photo: 1,
  },
  {
    id: "p3",
    name: "Enchiladas rojas",
    description: "Pollo, salsa roja, crema y queso fresco",
    price: 135,
    category: "Platos fuertes",
    photo: 2,
  },
  {
    id: "p4",
    name: "Burrito norteño",
    description: "Res, frijoles, arroz y guacamole",
    price: 125,
    category: "Para llevar",
    photo: 3,
  },
  {
    id: "p5",
    name: "Agua de jamaica",
    description: "Natural y refrescante · 500 ml",
    price: 35,
    category: "Bebidas",
    photo: 4,
  },
  {
    id: "p6",
    name: "Churros con chocolate",
    description: "Crujientes, con azúcar y canela",
    price: 65,
    category: "Postres",
    photo: 5,
  },
  {
    id: "p7",
    name: "Nachos mexicanos",
    description: "Totopos con queso y guacamole",
    price: 95,
    category: "Entradas",
    photo: 0,
  },
  {
    id: "p8",
    name: "Tacos de carne asada",
    description: "Tres tacos con cebolla y cilantro",
    price: 140,
    category: "Platos fuertes",
    photo: 1,
  },
  {
    id: "p9",
    name: "Enchiladas de queso",
    description: "Queso fundido y salsa roja",
    price: 120,
    category: "Platos fuertes",
    photo: 2,
  },
  {
    id: "p10",
    name: "Burrito vegetariano",
    description: "Verduras, frijoles negros y arroz",
    price: 110,
    category: "Para llevar",
    photo: 3,
  },
  {
    id: "p11",
    name: "Agua de frutos rojos",
    description: "Fruta natural · 500 ml",
    price: 40,
    category: "Bebidas",
    photo: 4,
  },
  {
    id: "p12",
    name: "Churros tradicionales",
    description: "Canela y azúcar · 4 piezas",
    price: 50,
    category: "Postres",
    photo: 5,
  },
];

export const demoCustomer: {
  name: string;
  phone: string;
  address: string;
  items: Item[];
} = {
  name: "Sofía Torres",
  phone: "555 010 3030",
  address: "Álvaro Obregón 95, Roma Norte",
  items: [{ productId: "p2", quantity: 1 }],
};

export function initialState(): State {
  const statuses: Status[] = ["created", "confirmed", "ready", "out_for_delivery"];
  const names = ["María González", "Carlos Mendoza", "Ana López", "Diego Ramírez"];
  const modules: Module[] = ["customer", "pos", "pos", "driver"];
  const orders = statuses.map((status, index): Order => {
    const timestamp = new Date(DEMO_CLOCK - (18 - index * 4) * 60000).toISOString();
    return {
      id: `DOS-${1041 + index}`,
      restaurantId: defaultRestaurant.id,
      branch: defaultRestaurant.branch,
      customer: names[index] ?? "Cliente demo",
      phone: "555 010 2020",
      address:
        [
          "Colima 145, Roma Norte",
          "Durango 88, Roma Norte",
          "Córdoba 72, Roma Norte",
          "Orizaba 120, Roma Norte",
        ][index] ?? "Roma Norte",
      items: [
        { productId: "p2", quantity: 2 },
        { productId: "p5", quantity: 1 },
      ],
      total: 325,
      status,
      posStatus: "draft",
      // The seed assigns the driver to a confirmed and a ready order so the
      // Driver module can demo "Reportar incidencia" and "Marcar salida".
      driverId: index >= 1 ? "driver_01" : undefined,
      createdAt: timestamp,
      updatedAt: timestamp,
    };
  });
  return {
    restaurant: { ...defaultRestaurant },
    products: products.map((product) => ({ ...product })),
    orders,
    drivers: [{ id: "driver_01", name: "Luis", active: true }],
    cart: [],
    nextId: 1045,
    events: orders
      .map((order, index) => ({
        id: `seed-${order.id}`,
        orderId: order.id,
        type: "seed" as const,
        label: labels[order.status],
        from: null,
        to: order.status,
        actor: "Sistema",
        module: modules[index] ?? "pos",
        timestamp: order.updatedAt,
        traceId: `trace_demo_${1041 + index}`,
      }))
      .reverse(),
  };
}

/**
 * Neutral state for API mode: placeholder restaurant and empty collections.
 * The store hydrates it from the API; it must never fall back to the demo seed.
 */
export function createApiInitialState(): State {
  return {
    restaurant: { ...API_PLACEHOLDER_RESTAURANT },
    products: [],
    orders: [],
    events: [],
    drivers: [],
    cart: [],
    nextId: 0,
  };
}

export type TransitionOptions = {
  driverId?: string | undefined;
  drivers?: Driver[] | undefined;
};

function assertActiveDriver(driverId: string, drivers: Driver[]) {
  // Pure callers may omit the catalog; the store always passes it so real
  // actions can never dispatch to a missing or inactive driver.
  if (!drivers.length) return;
  const driver = drivers.find((candidate) => candidate.id === driverId);
  if (!driver) throw new Error("El repartidor seleccionado no existe.");
  if (!driver.active) throw new Error("El repartidor seleccionado no está activo.");
}

export function transitionOrder(
  order: Order,
  status: Status,
  options: TransitionOptions = {},
): Order {
  if (!transitions[order.status].includes(status))
    throw new Error(`Transición inválida: ${labels[order.status]} → ${labels[status]}`);

  const { driverId, drivers = [] } = options;

  if (status === "out_for_delivery") {
    const targetDriverId = driverId ?? order.driverId;
    if (!targetDriverId) throw new Error("Selecciona un repartidor antes de asignar el pedido.");
    if (order.driverId && driverId && order.driverId !== driverId)
      throw new Error("El pedido ya tiene un repartidor asignado.");
    assertActiveDriver(targetDriverId, drivers);
    return {
      ...order,
      status,
      driverId: targetDriverId,
      updatedAt: new Date().toISOString(),
    };
  }

  if (status === "delivered") {
    if (!order.driverId) throw new Error("El pedido no tiene un repartidor asignado.");
    if (driverId && driverId !== order.driverId)
      throw new Error("Solo el repartidor asignado puede marcar la entrega.");
    assertActiveDriver(order.driverId, drivers);
    return { ...order, status, updatedAt: new Date().toISOString() };
  }

  return {
    ...order,
    status,
    // Cancelling a draft order cancels its accounting state, but a paid order
    // must never be overwritten by an operational cancellation.
    posStatus: status === "cancelled" && order.posStatus === "draft" ? "cancel" : order.posStatus,
    updatedAt: new Date().toISOString(),
  };
}

export function cartTotal(items: Item[], catalog: Product[]) {
  return items.reduce(
    (sum, item) => sum + (catalog.find((p) => p.id === item.productId)?.price || 0) * item.quantity,
    0,
  );
}
