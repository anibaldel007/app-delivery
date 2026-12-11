import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { initialState } from "@/lib/delivery-model";
import { DeliveryProvider, useDelivery } from "./store";

const { toastError, toastSuccess } = vi.hoisted(() => ({
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("sonner", () => ({
  toast: { success: toastSuccess, error: toastError },
}));

const KEY = "deliveryos-demo-v2";

function wrapper({ children }: { children: ReactNode }) {
  return <DeliveryProvider>{children}</DeliveryProvider>;
}

async function renderStore() {
  const hook = renderHook(() => useDelivery(), { wrapper });
  await waitFor(() => expect(hook.result.current.loaded).toBe(true));
  return hook;
}

beforeEach(() => {
  window.localStorage.clear();
  vi.clearAllMocks();
});

describe("Delivery store", () => {
  it("loads the seed when there is no saved demo", async () => {
    const { result } = await renderStore();
    expect(result.current.state.orders).toHaveLength(4);
    expect(result.current.state.restaurant.name).toBe("La Milpa");
    expect(result.current.state.products).toHaveLength(12);
  });

  it("creates an order, clears the cart and records a customer event", async () => {
    const { result } = await renderStore();

    act(() => result.current.add("p1"));
    expect(result.current.state.cart).toHaveLength(1);

    let id: string | undefined;
    await act(async () => {
      id = await result.current.createOrder("Ana", "555 123", "Calle 1");
    });

    expect(id).toBe("DOS-1045");
    expect(result.current.state.orders[0]).toMatchObject({
      id,
      customer: "Ana",
      status: "created",
      posStatus: "draft",
      restaurantId: "rest_01",
    });
    expect(result.current.state.cart).toHaveLength(0);
    expect(result.current.state.events[0]).toMatchObject({
      orderId: id,
      type: "created",
      module: "customer",
      actor: "Ana",
      from: null,
      to: "created",
    });
  });

  it("records from, to, actor and module on a valid transition", async () => {
    const { result } = await renderStore();

    await act(async () => {
      await result.current.advance("DOS-1041", "confirmed", { module: "pos", actor: "POS" });
    });

    expect(result.current.state.orders.find((o) => o.id === "DOS-1041")?.status).toBe("confirmed");
    expect(result.current.state.events[0]).toMatchObject({
      type: "status_changed",
      label: "Confirmado",
      from: "created",
      to: "confirmed",
      actor: "POS",
      module: "pos",
    });
  });

  it("does not mutate an order or add an event when a transition is invalid", async () => {
    const { result } = await renderStore();
    const before = result.current.state.events.length;

    await act(async () => {
      await result.current.advance("DOS-1041", "delivered", { module: "pos", actor: "POS" });
    });

    expect(result.current.state.orders.find((o) => o.id === "DOS-1041")?.status).toBe("created");
    expect(result.current.state.events).toHaveLength(before);
    expect(toastError).toHaveBeenCalledWith("Transición inválida: Nuevo → Entregado");
  });

  it("rejects an unknown rider without mutating a ready order", async () => {
    const saved = initialState();
    const target = saved.orders[0];
    if (!target) throw new Error("Missing seed order");
    target.status = "ready";
    target.driverId = undefined;
    window.localStorage.setItem(KEY, JSON.stringify(saved));

    const { result } = await renderStore();

    await act(async () => {
      await result.current.advance(target.id, "out_for_delivery", {
        driverId: "driver_missing",
        module: "driver",
        actor: "Driver",
      });
    });

    expect(result.current.state.orders.find((o) => o.id === target.id)?.status).toBe("ready");
    expect(toastError).toHaveBeenCalledWith("El repartidor seleccionado no existe.");
  });

  it("only lets the assigned rider complete the delivery", async () => {
    const { result } = await renderStore();

    await act(async () => {
      await result.current.advance("DOS-1044", "delivered", {
        driverId: "driver_02",
        module: "driver",
        actor: "Driver",
      });
    });

    expect(result.current.state.orders.find((o) => o.id === "DOS-1044")?.status).toBe(
      "out_for_delivery",
    );
    expect(toastError).toHaveBeenCalledWith("Solo el repartidor asignado puede marcar la entrega.");
  });

  it("resets to the seed and stops autoplay", async () => {
    const { result } = await renderStore();

    act(() => result.current.add("p1"));
    act(() => result.current.setAutoplay(true));
    await act(async () => {
      await result.current.createOrder("Ana", "555 123", "Calle 1");
    });
    act(() => result.current.reset());

    expect(result.current.state.orders).toHaveLength(4);
    expect(result.current.state.cart).toHaveLength(0);
    expect(result.current.autoplay).toBe(false);
  });

  it("persists the demo state in localStorage", async () => {
    const { result } = await renderStore();

    act(() => result.current.add("p1"));
    await act(async () => {
      await result.current.createOrder("Ana", "555 123", "Calle 1");
    });

    await waitFor(() => {
      const saved = window.localStorage.getItem(KEY);
      expect(saved).toBeTruthy();
      const parsed = JSON.parse(saved ?? "{}") as { orders?: { customer?: string }[] };
      expect(parsed.orders?.[0]?.customer).toBe("Ana");
    });
  });

  it("restores a compatible saved demo", async () => {
    const saved = initialState();
    const first = saved.orders[0];
    if (!first) throw new Error("Missing seed order");
    saved.orders[0] = { ...first, customer: "Guardado" };
    window.localStorage.setItem(KEY, JSON.stringify(saved));

    const { result } = await renderStore();

    expect(result.current.state.orders[0]?.customer).toBe("Guardado");
  });

  it("ignores an incompatible saved demo and keeps the seed", async () => {
    window.localStorage.setItem(KEY, JSON.stringify({ orders: [] }));

    const { result } = await renderStore();

    expect(result.current.state.orders).toHaveLength(4);
    expect(toastError).toHaveBeenCalledWith(
      "La demostración guardada no es compatible. Se reinició el seed.",
    );
  });

  it("starts and stops autoplay without duplicating intervals", async () => {
    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useDelivery(), { wrapper });

      act(() => result.current.setAutoplay(true));
      await act(async () => {
        vi.advanceTimersByTime(3500);
      });
      expect(result.current.state.orders.find((o) => o.id === "DOS-1041")?.status).toBe(
        "confirmed",
      );

      act(() => result.current.setAutoplay(false));
      await act(async () => {
        vi.advanceTimersByTime(3500);
      });
      expect(result.current.state.orders.find((o) => o.id === "DOS-1041")?.status).toBe(
        "confirmed",
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
