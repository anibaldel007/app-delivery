import { createFileRoute } from "@tanstack/react-router";
import { PosPage } from "@/components/delivery/shell";
export const Route = createFileRoute("/pos")({
  head: () => ({
    meta: [
      { title: "DeliveryOS — POS y operación" },
      { name: "description", content: "Confirma, prepara y asigna cada pedido de La Milpa." },
      { property: "og:title", content: "DeliveryOS — POS y operación" },
      {
        property: "og:description",
        content: "Confirma, prepara y asigna cada pedido de La Milpa.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: PosPage,
});
