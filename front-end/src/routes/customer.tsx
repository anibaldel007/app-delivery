import { createFileRoute } from "@tanstack/react-router";
import { CustomerPage } from "@/components/delivery/shell";
export const Route = createFileRoute("/customer")({
  head: () => ({
    meta: [
      { title: "DeliveryOS — Menu de La Milpa" },
      { name: "description", content: "Cocina mexicana: crea tu pedido y sigue su operación." },
      { property: "og:title", content: "DeliveryOS — Menu de La Milpa" },
      {
        property: "og:description",
        content: "Cocina mexicana: crea tu pedido y sigue su operación.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: CustomerPage,
});
