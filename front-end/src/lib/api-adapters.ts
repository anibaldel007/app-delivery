import type {
  DeliveryEvent,
  Driver,
  EventType,
  Item,
  Module,
  Order,
  PosStatus,
  Product,
  Restaurant,
  Status,
} from "@/lib/delivery-model";

/**
 * Wire shapes returned by the Express API (SPEC 03 serializers). Money is
 * always an integer number of cents and dates are ISO 8601 strings.
 */
export type ApiRestaurant = {
  id: string;
  name: string;
  branch: string;
  city: string;
  initials: string;
  currency?: string;
  timeZone?: string;
  active?: boolean;
};

export type ApiProduct = {
  id: string;
  restaurantId: string;
  name: string;
  description: string;
  category: string;
  priceCents: number;
  photo: number;
  available: boolean;
};

export type ApiDriver = {
  id: string;
  restaurantId: string;
  name: string;
  active: boolean;
};

export type ApiOrderItem = {
  productId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
};

export type ApiOrder = {
  code: string;
  restaurantId: string;
  branch: string;
  customer: { name: string; phone: string; address: string };
  items: ApiOrderItem[];
  subtotalCents: number;
  totalCents: number;
  status: Status;
  posStatus: PosStatus;
  driverId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ApiEvent = {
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
  driverId?: string | null;
};

export type ApiMutationResponse = { order: ApiOrder; event: ApiEvent };

export type SelectionEntry = { productId: string; quantity: number };

export type CreateOrderPayload = {
  restaurantId: string;
  customer: { name: string; phone: string; address: string };
  selection: SelectionEntry[];
  actor: string;
};

export type CreateOrderInput = {
  restaurantId: string;
  customer: string;
  phone: string;
  address: string;
  items: Item[];
  actor?: string | undefined;
};

/** Converts integer cents from the API into the Bs amount the UI renders. */
export function centsToBs(cents: number): number {
  return cents / 100;
}

export function toRestaurant(api: ApiRestaurant): Restaurant {
  return {
    id: api.id,
    name: api.name,
    branch: api.branch,
    city: api.city,
    initials: api.initials,
  };
}

export function toProduct(api: ApiProduct): Product {
  return {
    id: api.id,
    name: api.name,
    description: api.description,
    price: centsToBs(api.priceCents),
    category: api.category,
    photo: api.photo,
  };
}

export function toDriver(api: ApiDriver): Driver {
  return { id: api.id, name: api.name, active: api.active };
}

export function toOrder(api: ApiOrder): Order {
  return {
    id: api.code,
    restaurantId: api.restaurantId,
    branch: api.branch,
    customer: api.customer.name,
    phone: api.customer.phone,
    address: api.customer.address,
    items: api.items.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      name: item.name,
      unitPrice: centsToBs(item.unitPriceCents),
    })),
    total: centsToBs(api.totalCents),
    status: api.status,
    posStatus: api.posStatus,
    driverId: api.driverId ?? undefined,
    createdAt: api.createdAt,
    updatedAt: api.updatedAt,
  };
}

export function toEvent(api: ApiEvent): DeliveryEvent {
  return {
    id: api.id,
    orderId: api.orderId,
    type: api.type,
    label: api.label,
    from: api.from,
    to: api.to,
    actor: api.actor,
    module: api.module,
    timestamp: api.timestamp,
    traceId: api.traceId,
  };
}

/** The cart keeps snapshot/UI fields; the API only accepts product and quantity. */
export function toSelection(items: Item[]): SelectionEntry[] {
  return items.map((item) => ({ productId: item.productId, quantity: item.quantity }));
}

export function toCreateOrderPayload(input: CreateOrderInput): CreateOrderPayload {
  return {
    restaurantId: input.restaurantId,
    customer: { name: input.customer, phone: input.phone, address: input.address },
    selection: toSelection(input.items),
    actor: input.actor ?? input.customer,
  };
}
