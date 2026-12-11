import { afterEach, describe, expect, it, vi } from "vitest";

import type { ApiDriver, ApiProduct, ApiRestaurant } from "@/lib/api-adapters";
import { fetchDrivers, fetchProducts, fetchRestaurants } from "./catalog";

const fetchMock = vi.fn();

function jsonResponse(body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
}

const apiRestaurant: ApiRestaurant = {
  id: "rest_01",
  name: "La Milpa",
  branch: "Roma Norte",
  city: "CDMX",
  initials: "LM",
};

const apiProduct: ApiProduct = {
  id: "p2",
  restaurantId: "rest_01",
  name: "Tacos de birria",
  description: "Tres tacos, consomé y salsa de la casa",
  category: "Platos fuertes",
  priceCents: 14500,
  photo: 1,
  available: true,
};

const apiDriver: ApiDriver = {
  id: "driver_01",
  restaurantId: "rest_01",
  name: "Luis",
  active: true,
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("catalog services", () => {
  it("requests active restaurants, available products and drivers and adapts them", async () => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock
      .mockResolvedValueOnce(jsonResponse([apiRestaurant]))
      .mockResolvedValueOnce(jsonResponse([apiProduct]))
      .mockResolvedValueOnce(jsonResponse([apiDriver]));

    const restaurants = await fetchRestaurants();
    const products = await fetchProducts();
    const drivers = await fetchDrivers();

    expect(restaurants[0]).toMatchObject({ id: "rest_01", name: "La Milpa" });
    expect(products[0]).toMatchObject({ id: "p2", price: 145 });
    expect(drivers[0]).toMatchObject({ id: "driver_01", name: "Luis" });

    expect(fetchMock.mock.calls[0]?.[0]).toBe("http://localhost:8000/api/restaurants?active=true");
    expect(fetchMock.mock.calls[1]?.[0]).toBe("http://localhost:8000/api/products?available=true");
    expect(fetchMock.mock.calls[2]?.[0]).toBe("http://localhost:8000/api/drivers");
  });
});
