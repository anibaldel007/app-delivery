import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import {
  API_PLACEHOLDER_RESTAURANT,
  createApiInitialState,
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
import { resolveDataSource } from "@/lib/data-source";
import { toCreateOrderPayload } from "@/lib/api-adapters";
import { ApiClientError } from "@/services/api-client";
import { fetchDrivers, fetchProducts, fetchRestaurants } from "@/services/catalog";
import { fetchEvents } from "@/services/events";
import {
  createOrder as createOrderRequest,
  dispatchOrder,
  fetchOrders,
  payOrder,
  transitionOrder as transitionOrderRequest,
} from "@/services/orders";

const KEY = "deliveryos-demo-v2";

export type Connection = "connecting" | "online" | "offline";

function apiErrorMessage(error: unknown): string {
  return error instanceof ApiClientError
    ? error.message
    : "No se pudo conectar con la API. Revisa que el backend esté en línea.";
}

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
  const mode = resolveDataSource();
  const [state, setState] = useState<State>(() =>
    mode === "api" ? createApiInitialState() : initialState(),
  );
  const [loaded, setLoaded] = useState(false);
  const [autoplay, setAutoplay] = useState(false);
  const [highlight, setHighlight] = useState("");
  const [connection, setConnection] = useState<Connection>(
    mode === "api" ? "connecting" : "online",
  );
  const [refreshing, setRefreshing] = useState(false);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const requestIdRef = useRef(0);
  const pendingRef = useRef<Set<string>>(new Set());
  const creatingRef = useRef(false);

  const loadAll = useCallback(async () => {
    if (mode !== "api") return;
    const requestId = ++requestIdRef.current;
    setConnection("connecting");
    setRefreshing(true);
    try {
      const [restaurants, products, drivers, orders, events] = await Promise.all([
        fetchRestaurants(),
        fetchProducts(),
        fetchDrivers(),
        fetchOrders(),
        fetchEvents(),
      ]);
      if (requestId !== requestIdRef.current) return;
      setState((s) => ({
        ...s,
        restaurant: restaurants[0] ? { ...restaurants[0] } : { ...API_PLACEHOLDER_RESTAURANT },
        products,
        drivers,
        orders,
        events,
      }));
      setConnection("online");
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      // Never fall back to the demo seed: the API is the only source of truth.
      setConnection("offline");
      toast.error(apiErrorMessage(error));
    } finally {
      if (requestId === requestIdRef.current) {
        setRefreshing(false);
        setLoaded(true);
      }
    }
  }, [mode]);

  const refreshAll = useCallback(async () => {
    if (mode !== "api") return;
    const requestId = ++requestIdRef.current;
    setRefreshing(true);
    try {
      const [orders, events] = await Promise.all([fetchOrders(), fetchEvents()]);
      if (requestId !== requestIdRef.current) return;
      setState((s) => ({ ...s, orders, events }));
      setConnection("online");
    } catch (error) {
      if (requestId !== requestIdRef.current) return;
      setConnection("offline");
      toast.error(apiErrorMessage(error));
    } finally {
      if (requestId === requestIdRef.current) setRefreshing(false);
    }
  }, [mode]);

  useEffect(() => {
    if (mode !== "mock") return;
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
  }, [mode]);

  useEffect(() => {
    if (mode !== "api") return;
    void loadAll();
  }, [mode, loadAll]);

  useEffect(() => {
    if (mode !== "api") return;
    const refreshIfIdle = () => {
      if (refreshing || creatingOrder || pendingRef.current.size > 0) return;
      void refreshAll();
    };
    const onFocus = () => refreshIfIdle();
    const onVisibility = () => {
      if (document.visibilityState === "visible") refreshIfIdle();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [mode, refreshing, creatingOrder, refreshAll]);

  useEffect(() => {
    if (mode !== "mock") return;
    if (loaded)
      try {
        window.localStorage.setItem(KEY, JSON.stringify(state));
      } catch {
        toast.error("No se pudo guardar la demostración en este dispositivo.");
      }
  }, [state, loaded, mode]);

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

  const setPendingFor = useCallback((code: string, value: boolean) => {
    if (value) pendingRef.current.add(code);
    else pendingRef.current.delete(code);
    setPending((previous) => {
      if (value) return { ...previous, [code]: true };
      const next = { ...previous };
      delete next[code];
      return next;
    });
  }, []);

  const advance = useCallback(
    async (id: string, status: Status, options: AdvanceOptions = {}) => {
      const order = state.orders.find((o) => o.id === id);
      if (!order) return;

      if (mode !== "api") {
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
        return;
      }

      if (pendingRef.current.has(order.id)) return;
      const module = options.module ?? "pos";
      const actor = options.actor ?? (module === "driver" ? "Driver" : "POS");
      setPendingFor(order.id, true);

      try {
        const result =
          status === "out_for_delivery"
            ? await dispatchOrder({
                code: order.id,
                driverId: options.driverId ?? order.driverId ?? "",
                module,
                actor,
              })
            : status === "delivered"
              ? await transitionOrderRequest({
                  code: order.id,
                  to: "delivered",
                  module,
                  actor,
                  driverId: options.driverId ?? order.driverId,
                })
              : await transitionOrderRequest({ code: order.id, to: status, module, actor });

        setState((s) => ({
          ...s,
          orders: s.orders.map((o) => (o.id === result.order.id ? result.order : o)),
          events: [result.event, ...s.events],
        }));
        setHighlight(status === "delivered" || module === "driver" ? "driver" : "pos");
        toast.success(`${order.id} · ${labels[result.order.status]}`);
      } catch (error) {
        toast.error(apiErrorMessage(error));
        if (error instanceof ApiClientError && error.status === 409) {
          await refreshAll();
        }
      } finally {
        setPendingFor(order.id, false);
      }
    },
    [state.orders, state.drivers, mode, refreshAll, setPendingFor],
  );

  const createOrder = async (
    customer: string,
    phone: string,
    address: string,
  ): Promise<string | undefined> => {
    const name = customer.trim();
    const customerPhone = phone.trim();
    const customerAddress = address.trim();
    if (!state.cart.length) {
      toast.error("Agrega productos al carrito.");
      return undefined;
    }
    if (!name || !customerPhone || !customerAddress) {
      toast.error("Completa los datos de entrega.");
      return undefined;
    }

    if (mode === "api") {
      if (creatingRef.current) return undefined;
      creatingRef.current = true;
      setCreatingOrder(true);
      try {
        const result = await createOrderRequest(
          toCreateOrderPayload({
            restaurantId: state.restaurant.id,
            customer: name,
            phone: customerPhone,
            address: customerAddress,
            items: state.cart,
          }),
        );
        setState((s) => ({
          ...s,
          orders: [result.order, ...s.orders],
          cart: [],
          events: [result.event, ...s.events],
        }));
        setHighlight("customer");
        toast.success(`¡Pedido ${result.order.id} creado!`);
        return result.order.id;
      } catch (error) {
        toast.error(apiErrorMessage(error));
        if (error instanceof ApiClientError && error.status === 409) {
          await refreshAll();
        }
        return undefined;
      } finally {
        creatingRef.current = false;
        setCreatingOrder(false);
      }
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
    async (id: string) => {
      const order = state.orders.find((o) => o.id === id);
      if (!order || order.status !== "delivered" || order.posStatus !== "draft") {
        toast.error("Solo puedes cerrar pedidos entregados pendientes de cobro.");
        return;
      }

      if (mode !== "api") {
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
        return;
      }

      if (pendingRef.current.has(order.id)) return;
      setPendingFor(order.id, true);

      try {
        const result = await payOrder({ code: order.id, module: "pos", actor: "POS" });
        setState((s) => ({
          ...s,
          orders: s.orders.map((o) => (o.id === result.order.id ? result.order : o)),
          events: [result.event, ...s.events],
        }));
        setHighlight("pos");
        toast.success(`${order.id} · Cerrado y pagado`);
      } catch (error) {
        toast.error(apiErrorMessage(error));
        if (error instanceof ApiClientError && error.status === 409) {
          await refreshAll();
        }
      } finally {
        setPendingFor(order.id, false);
      }
    },
    [state.orders, mode, refreshAll, setPendingFor],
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
    mode,
    connection,
    refreshing,
    creatingOrder,
    pending,
    refreshAll,
    retry: loadAll,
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
