import type { DeliveryEvent } from "@/lib/delivery-model";
import { toEvent, type ApiEvent } from "@/lib/api-adapters";
import { request } from "./api-client";

export async function fetchEvents(): Promise<DeliveryEvent[]> {
  const list = await request<ApiEvent[]>("/api/events");
  return list.map(toEvent);
}
