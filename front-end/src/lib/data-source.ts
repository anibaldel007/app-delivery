export type DataSource = "api" | "mock";

const DEFAULT_API_URL = "http://localhost:8000";

/**
 * Resolves where the delivery store reads and writes its data.
 *
 * - `VITE_DATA_SOURCE=api`  → API (MongoDB via Express).
 * - `VITE_DATA_SOURCE=mock` → seed + localStorage demo.
 * - No variable, `MODE` !== "test" → API (normal runtime).
 * - No variable, `MODE` === "test" → mock (tests stay offline and deterministic).
 */
export function resolveDataSource(): DataSource {
  const configured = import.meta.env["VITE_DATA_SOURCE"];
  if (configured === "api" || configured === "mock") return configured;
  return import.meta.env.MODE === "test" ? "mock" : "api";
}

/** Base URL for the Express API, without a trailing slash. */
export function apiBaseUrl(): string {
  const configured = import.meta.env["VITE_API_URL"];
  const base =
    typeof configured === "string" && configured.trim() ? configured.trim() : DEFAULT_API_URL;
  return base.replace(/\/+$/, "");
}

export function isApiMode(): boolean {
  return resolveDataSource() === "api";
}
