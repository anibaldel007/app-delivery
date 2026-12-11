import type { Driver, Product, Restaurant } from "@/lib/delivery-model";
import {
  toDriver,
  toProduct,
  toRestaurant,
  type ApiDriver,
  type ApiProduct,
  type ApiRestaurant,
} from "@/lib/api-adapters";
import { request } from "./api-client";

export async function fetchRestaurants(): Promise<Restaurant[]> {
  const list = await request<ApiRestaurant[]>("/api/restaurants?active=true");
  return list.map(toRestaurant);
}

export async function fetchProducts(): Promise<Product[]> {
  const list = await request<ApiProduct[]>("/api/products?available=true");
  return list.map(toProduct);
}

export async function fetchDrivers(): Promise<Driver[]> {
  const list = await request<ApiDriver[]>("/api/drivers");
  return list.map(toDriver);
}
