import { createFileRoute } from "@tanstack/react-router";
import { HubPage } from "@/components/delivery/shell";
export const Route = createFileRoute("/hub")({
  head: () => ({
    meta: [
      { title: "DeliveryOS — Centro de operaciones" },
      { name: "description", content: "Menu, operación y entregas en vivo en un mismo workspace." },
      { property: "og:title", content: "DeliveryOS — Centro de operaciones" },
      {
        property: "og:description",
        content: "Menu, operación y entregas en vivo en un mismo workspace.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: HubPage,
});
