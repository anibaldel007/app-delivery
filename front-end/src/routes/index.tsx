import { createFileRoute } from "@tanstack/react-router";
import { Landing } from "@/components/delivery/landing";
export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "DeliveryOS — Sistema operativo para restaurantes con delivery" },
      {
        name: "description",
        content:
          "Menu, POS y Driver conectados. Explora el flujo completo de La Milpa en DeliveryOS.",
      },
      { property: "og:title", content: "DeliveryOS — Tu restaurante conectado" },
      {
        property: "og:description",
        content: "Del primer antojo a la última milla: una operación, tres equipos.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Landing,
});
