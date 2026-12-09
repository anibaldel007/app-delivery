import { createFileRoute } from "@tanstack/react-router";
import { ERPPage } from "@/components/delivery/shell";
export const Route = createFileRoute("/erp")({
  head: () => ({
    meta: [
      { title: "DeliveryOS — Backoffice y auditoría" },
      {
        name: "description",
        content: "Consulta estados operativos, caja y trazabilidad de cada pedido.",
      },
      { property: "og:title", content: "DeliveryOS — Backoffice y auditoría" },
      {
        property: "og:description",
        content: "Consulta estados operativos, caja y trazabilidad de cada pedido.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ERPPage,
});
