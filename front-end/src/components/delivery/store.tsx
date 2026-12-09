import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import {
  initialState,
  transitionOrder,
  cartTotal,
  demoCustomer,
  labels,
  type State,
  type Status,
  type Order,
  type DeliveryEvent,
  type EventType,
  type Module,
} from "@/lib/delivery-model";

const KEY = "deliveryos-demo-v2";

type AdvanceOptions = {
  driverId?: string | undefined;
  module?: Module | undefined;
  actor?: string | undefined;
};

function uniqueId() {
  if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
  return `id_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function makeEvent(input: {
  orderId: string;
  label: string;
  module: Module;
  actor: string;
  from: Status | null;
  to: Status | null;
  type: EventType;
}): DeliveryEvent {
  return {
    id: uniqueId(),
    orderId: input.orderId,
    type: input.type,
    label: input.label,
    from: input.from,
    to: input.to,
    actor: input.actor,
    module: input.module,
    timestamp: new Date().toISOString(),
    traceId: `trace_${uniqueId().slice(0, 8)}`,
  };
}

function isPersistedState(value: unknown): value is State {
  if (!value || typeof value !== "object") return false;
  const candidate = value as Partial<State>;
  return Boolean(
    candidate.restaurant &&
    typeof candidate.restaurant.id === "string" &&
    typeof candidate.restaurant.name === "string" &&
    Array.isArray(candidate.products) &&
    Array.isArray(candidate.orders) &&
    Array.isArray(candidate.events) &&
    Array.isArray(candidate.drivers) &&
    Array.isArray(candidate.cart) &&
    typeof candidate.nextId === "number",
  );
}

function useDeliveryState() {
  const [state, setState] = useState<State>(initialState);
  const [loaded, setLoaded] = useState(false);
  const [autoplay, setAutoplay] = useState(false);
  const [highlight, setHighlight] = useState("");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (isPersistedState(parsed)) setState(parsed);
        else toast.error("La demostración guardada no es compatible. Se reinició el seed.");
      }
    } catch {
      toast.error("No se pudo recuperar la demostración guardada.");
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded)
      try {
        window.localStorage.setItem(KEY, JSON.stringify(state));
      } catch {
        toast.error("No se pudo guardar la demostración en este dispositivo.");
      }
  }, [state, loaded]);

  useEffect(() => {
    if (!highlight) return;
    const timer = setTimeout(() => setHighlight(""), 1800);
    return () => clearTimeout(timer);
  }, [highlight]);

  const add = (id: string, delta = 1) =>
    setState((s) => {
      const existing = s.cart.find((i) => i.productId === id);
      const cart = existing
        ? s.cart
            .map((i) => (i.productId === id ? { ...i, quantity: i.quantity + delta } : i))
            .filter((i) => i.quantity > 0)
        : delta > 0
          ? [...s.cart, { productId: id, quantity: delta }]
          : s.cart;
      return { ...s, cart };
    });

  const advance = useCallback(
    (id: string, status: Status, options: AdvanceOptions = {}) => {
      const order = state.orders.find((o) => o.id === id);
      if (!order) return;
      try {
        const updated = transitionOrder(order, status, {
          driverId: options.driverId,
          drivers: state.drivers,
        });
        const module = options.module ?? "pos";
        const actor = options.actor ?? (module === "driver" ? "Driver" : "POS");
        setState((s) => ({
          ...s,
          orders: s.orders.map((o) => (o.id === id ? updated : o)),
          events: [
            makeEvent({
              orderId: id,
              label: labels[status],
              module,
              actor,
              from: order.status,
              to: status,
              type: "status_changed",
            }),
            ...s.events,
          ],
        }));
        setHighlight(status === "delivered" || module === "driver" ? "driver" : "pos");
        toast.success(`${id} · ${labels[status]}`);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "No se pudo actualizar el pedido.");
      }
    },
    [state.orders, state.drivers],
  );

  const createOrder = (customer: string, phone: string, address: string) => {
    const name = customer.trim();
    const customerPhone = phone.trim();
    const customerAddress = address.trim();
    if (!state.cart.length) {
      toast.error("Agrega productos al carrito.");
      return;
    }
    if (!name || !customerPhone || !customerAddress) {
      toast.error("Completa los datos de entrega.");
      return;
    }
    const now = new Date().toISOString();
    const id = `DOS-${state.nextId}`;
    const items = state.cart.map((item) => ({ ...item }));
    const order: Order = {
      id,
      restaurantId: state.restaurant.id,
      branch: state.restaurant.branch,
      customer: name,
      phone: customerPhone,
      address: customerAddress,
      items,
      total: cartTotal(items, state.products),
      status: "created",
      posStatus: "draft",
      createdAt: now,
      updatedAt: now,
    };
    setState((s) => ({
      ...s,
      orders: [order, ...s.orders],
      cart: [],
      nextId: s.nextId + 1,
      events: [
        makeEvent({
          orderId: id,
          label: "Pedido creado",
          module: "customer",
          actor: name,
          from: null,
          to: "created",
          type: "created",
        }),
        ...s.events,
      ],
    }));
    setHighlight("customer");
    toast.success(`¡Pedido ${id} creado!`);
    return id;
  };

  const close = useCallback(
    (id: string) => {
      const order = state.orders.find((o) => o.id === id);
      if (!order || order.status !== "delivered" || order.posStatus !== "draft") {
        toast.error("Solo puedes cerrar pedidos entregados pendientes de cobro.");
        return;
      }
      const now = new Date().toISOString();
      setState((s) => ({
        ...s,
        orders: s.orders.map((o) =>
          o.id === id ? { ...o, posStatus: "paid", updatedAt: now } : o,
        ),
        events: [
          makeEvent({
            orderId: id,
            label: "Cerrado y pagado",
            module: "pos",
            actor: "POS",
            from: null,
            to: null,
            type: "payment_closed",
          }),
          ...s.events,
        ],
      }));
      toast.success(`${id} · Cerrado y pagado`);
    },
    [state.orders],
  );

  useEffect(() => {
    if (!autoplay) return;
    const timer = setInterval(() => {
      const order = state.orders.find((o) => !["delivered", "cancelled"].includes(o.status));
      if (order) {
        const next: Partial<Record<Status, Status>> = {
          created: "confirmed",
          confirmed: "preparing",
          preparing: "ready",
          ready: "out_for_delivery",
          out_for_delivery: "delivered",
        };
        const target = next[order.status];
        if (target) {
          const fallbackDriver = state.drivers.find((driver) => driver.active)?.id;
          const driverId =
            target === "out_for_delivery"
              ? (order.driverId ?? fallbackDriver)
              : target === "delivered"
                ? order.driverId
                : undefined;
          advance(order.id, target, { driverId, module: "pos", actor: "Autoplay" });
        }
      } else {
        const unclosed = state.orders.find(
          (o) => o.status === "delivered" && o.posStatus === "draft",
        );
        if (unclosed) {
          close(unclosed.id);
          setHighlight("pos");
        } else {
          const now = new Date().toISOString();
          const id = `DOS-${state.nextId}`;
          const items = demoCustomer.items.map((item) => ({ ...item }));
          const o: Order = {
            id,
            restaurantId: state.restaurant.id,
            branch: state.restaurant.branch,
            customer: demoCustomer.name,
            phone: demoCustomer.phone,
            address: demoCustomer.address,
            items,
            total: cartTotal(items, state.products),
            status: "created",
            posStatus: "draft",
            createdAt: now,
            updatedAt: now,
          };
          setState((s) => ({
            ...s,
            nextId: s.nextId + 1,
            orders: [o, ...s.orders],
            events: [
              makeEvent({
                orderId: id,
                label: "Pedido creado",
                module: "customer",
                actor: "Autoplay",
                from: null,
                to: "created",
                type: "created",
              }),
              ...s.events,
            ],
          }));
          setHighlight("customer");
          toast.success(`${id} · Pedido creado`);
        }
      }
    }, 3500);
    return () => clearInterval(timer);
  }, [
    autoplay,
    state.orders,
    state.nextId,
    state.restaurant.id,
    state.restaurant.branch,
    state.products,
    state.drivers,
    advance,
    close,
  ]);

  const reset = () => {
    setAutoplay(false);
    setState(initialState());
    setHighlight("");
    toast.success("Demostración reiniciada");
  };

  return {
    state,
    add,
    advance,
    createOrder,
    close,
    reset,
    autoplay,
    setAutoplay,
    highlight,
    loaded,
  };
}

type Store = ReturnType<typeof useDeliveryState>;
const DeliveryContext = createContext<Store | null>(null);

export function DeliveryProvider({ children }: { children: ReactNode }) {
  const store = useDeliveryState();
  return <DeliveryContext.Provider value={store}>{children}</DeliveryContext.Provider>;
}

export function useDelivery() {
  const store = useContext(DeliveryContext);
  if (!store) throw new Error("DeliveryProvider is required");
  return store;
}
