import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiClientError, request } from "./api-client";

const fetchMock = vi.fn();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("api-client request", () => {
  it("returns the parsed JSON body on 200", async () => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true, items: [1, 2] }));

    const result = await request<{ ok: boolean; items: number[] }>("/api/orders");

    expect(result).toEqual({ ok: true, items: [1, 2] });
    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/api/orders",
      expect.objectContaining({
        method: "GET",
        headers: expect.objectContaining({ "Content-Type": "application/json" }),
      }),
    );
  });

  it("serializes the body and method for write requests", async () => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));

    await request("/api/orders/DOS-1/transition", {
      method: "PATCH",
      body: { to: "confirmed", module: "pos", actor: "POS" },
    });

    expect(fetchMock).toHaveBeenCalledWith(
      "http://localhost:8000/api/orders/DOS-1/transition",
      expect.objectContaining({
        method: "PATCH",
        body: JSON.stringify({ to: "confirmed", module: "pos", actor: "POS" }),
      }),
    );
  });

  it("throws an ApiClientError with the backend status, code, message and traceId", async () => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(
      jsonResponse(
        {
          status: 409,
          code: "ORDER_CHANGED",
          message: "El pedido cambió de estado.",
          traceId: "trace_123",
        },
        409,
      ),
    );

    let caught: unknown;
    try {
      await request("/api/orders/DOS-1/transition", { method: "PATCH" });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(ApiClientError);
    expect(caught).toMatchObject({
      status: 409,
      code: "ORDER_CHANGED",
      message: "El pedido cambió de estado.",
      traceId: "trace_123",
    });
  });

  it("turns a network failure into a NETWORK_ERROR", async () => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));

    await expect(request("/api/orders")).rejects.toMatchObject({
      status: 0,
      code: "NETWORK_ERROR",
    });
  });

  it("turns a timed-out request into a TIMEOUT", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init?: RequestInit) => {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            reject(new DOMException("Aborted", "AbortError"));
          });
        });
      }),
    );

    await expect(request("/api/orders", { timeoutMs: 10 })).rejects.toMatchObject({
      status: 0,
      code: "TIMEOUT",
    });
  });
});
