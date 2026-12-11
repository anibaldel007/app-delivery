import { apiBaseUrl } from "@/lib/data-source";

export type ApiClientErrorFields = {
  status: number;
  code: string;
  message: string;
  traceId: string;
};

export class ApiClientError extends Error {
  readonly status: number;
  readonly code: string;
  readonly traceId: string;

  constructor(status: number, code: string, message: string, traceId = "") {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.traceId = traceId;
  }
}

export type ApiRequestInit = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal | undefined;
  timeoutMs?: number;
};

export const DEFAULT_TIMEOUT_MS = 10_000;

function parseBody(text: string): unknown {
  if (!text) return undefined;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return text;
  }
}

function toApiError(status: number, data: unknown): ApiClientError {
  const payload =
    data && typeof data === "object" ? (data as Partial<ApiClientErrorFields>) : undefined;
  const code = typeof payload?.code === "string" && payload.code ? payload.code : "HTTP_ERROR";
  const message =
    typeof payload?.message === "string" && payload.message
      ? payload.message
      : `La solicitud falló con estado ${status}.`;
  const traceId = typeof payload?.traceId === "string" ? payload.traceId : "";
  return new ApiClientError(status, code, message, traceId);
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

/**
 * Fetches `path` against the configured API base URL and returns the parsed
 * JSON body. Failures are normalized into a single `ApiClientError` so callers
 * can show `error.message` in a toast and branch on `error.code`/`error.status`.
 */
export async function request<T>(path: string, init: ApiRequestInit = {}): Promise<T> {
  const { method = "GET", body, headers, signal, timeoutMs = DEFAULT_TIMEOUT_MS } = init;

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  if (signal) {
    if (signal.aborted) controller.abort();
    else signal.addEventListener("abort", () => controller.abort(), { once: true });
  }

  try {
    const requestInit: RequestInit = {
      method,
      headers: { "Content-Type": "application/json", ...headers },
      signal: controller.signal,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    };
    const response = await fetch(`${apiBaseUrl()}${path}`, requestInit);

    const text = await response.text();
    const data = parseBody(text);

    if (!response.ok) throw toApiError(response.status, data);

    return data as T;
  } catch (error) {
    if (error instanceof ApiClientError) throw error;
    if (timedOut) {
      throw new ApiClientError(
        0,
        "TIMEOUT",
        "La solicitud tardó demasiado. Revisa la conexión e intenta de nuevo.",
      );
    }
    if (isAbortError(error)) {
      throw new ApiClientError(0, "ABORTED", "La solicitud fue cancelada.");
    }
    throw new ApiClientError(
      0,
      "NETWORK_ERROR",
      "No se pudo conectar con el servidor. Revisa que la API esté en línea.",
    );
  } finally {
    clearTimeout(timer);
  }
}
