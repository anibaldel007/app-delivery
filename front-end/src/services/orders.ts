import type { DeliveryEvent, Module, Order, Status } from "@/lib/delivery-model";
import {
  toEvent,
  toOrder,
  type ApiMutationResponse,
  type ApiOrder,
  type CreateOrderPayload,
} from "@/lib/api-adapters";
import { request } from "./api-client";

export type MutationResult = { order: Order; event: DeliveryEvent };

export type TransitionInput = {
  code: string;
  to: Exclude<Status, "out_for_delivery">;
  module: Module;
  actor: string;
  driverId?: string | undefined;
};

export type DispatchInput = {
  code: string;
  driverId: string;
  module: Module;
  actor: string;
};

export type PaymentInput = {
  code: string;
  module: Module;
  actor: string;
};

function orderPath(code: string, action: string): string {
  return `/api/orders/${encodeURIComponent(code)}/${action}`;
}

function toResult(response: ApiMutationResponse): MutationResult {
  return { order: toOrder(response.order), event: toEvent(response.event) };
}

export async function fetchOrders(): Promise<Order[]> {
  const list = await request<ApiOrder[]>("/api/orders");
  return list.map(toOrder);
}

export async function createOrder(payload: CreateOrderPayload): Promise<MutationResult> {
  const response = await request<ApiMutationResponse>("/api/orders", {
    method: "POST",
    body: payload,
  });
  return toResult(response);
}

export async function transitionOrder(input: TransitionInput): Promise<MutationResult> {
  const body: Record<string, unknown> = {
    to: input.to,
    module: input.module,
    actor: input.actor,
  };
  if (input.to === "delivered" && input.driverId) body["driverId"] = input.driverId;

  const response = await request<ApiMutationResponse>(orderPath(input.code, "transition"), {
    method: "PATCH",
    body,
  });
  return toResult(response);
}

export async function dispatchOrder(input: DispatchInput): Promise<MutationResult> {
  const response = await request<ApiMutationResponse>(orderPath(input.code, "dispatch"), {
    method: "PATCH",
    body: { driverId: input.driverId, module: input.module, actor: input.actor },
  });
  return toResult(response);
}

export async function payOrder(input: PaymentInput): Promise<MutationResult> {
  const response = await request<ApiMutationResponse>(orderPath(input.code, "payment"), {
    method: "PATCH",
    body: { module: input.module, actor: input.actor },
  });
  return toResult(response);
}
