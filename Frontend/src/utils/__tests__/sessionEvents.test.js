import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

vi.mock("../apiBaseUrl", () => ({
  resolveApiBaseUrl: () => "https://api.example.com/api/v1",
}));

import { subscribeSessionRevocation } from "../sessionEvents";

describe("subscribeSessionRevocation (F-34 SSE auth)", () => {
  const originalEventSource = globalThis.EventSource;
  let instances;

  beforeEach(() => {
    instances = [];
    globalThis.EventSource = vi.fn(function MockEventSource(url, options) {
      this.url = url;
      this.options = options;
      this.readyState = 1;
      this.addEventListener = vi.fn();
      this.close = vi.fn();
      instances.push(this);
    });
  });

  afterEach(() => {
    globalThis.EventSource = originalEventSource;
    vi.clearAllMocks();
  });

  it("connects with withCredentials: true and never appends a ?token= query parameter", () => {
    const unsubscribe = subscribeSessionRevocation("secret-access-token");

    expect(instances).toHaveLength(1);
    expect(instances[0].url).toBe("https://api.example.com/api/v1/auth/session-events");
    expect(instances[0].url).not.toContain("token=");
    expect(instances[0].options).toEqual({ withCredentials: true });

    unsubscribe();
  });
});
