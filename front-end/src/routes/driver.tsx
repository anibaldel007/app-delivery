import { createFileRoute } from "@tanstack/react-router";
import { DriverPage } from "@/components/delivery/shell";
export const Route = createFileRoute("/driver")({
  head: () => ({
    meta: [
      { title: "DeliveryOS — Entregas de Luis" },
      { name: "description", content: "Gestiona tus pedidos asignados y confirma cada entrega." },
      { property: "og:title", content: "DeliveryOS — Entregas de Luis" },
      {
        property: "og:description",
        content: "Gestiona tus pedidos asignados y confirma cada entrega.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DriverPage,
});
