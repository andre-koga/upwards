import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("getAuthRedirectUrl", () => {
  it("uses the HTTPS website for native verification and password recovery", async () => {
    vi.stubEnv("MODE", "native");
    vi.stubEnv("VITE_APP_MODE", "you");
    vi.stubGlobal("window", {
      location: { hostname: "localhost", origin: "tauri://localhost" },
    });
    const { getAuthRedirectUrl } = await import("./auth-redirect");
    expect(getAuthRedirectUrl("/")).toBe("https://app.upwards.live/");
    expect(getAuthRedirectUrl("settings/reset-password")).toBe(
      "https://app.upwards.live/settings/reset-password"
    );
    const { isYouMode } = await import("./app-mode");
    expect(isYouMode).toBe(false);
  });

  it("preserves the configured website for the web build", async () => {
    vi.stubEnv("MODE", "test");
    vi.stubEnv("VITE_APP_MODE", "full");
    vi.stubEnv("VITE_APP_URL", "https://example.test/");
    const { getAuthRedirectUrl } = await import("./auth-redirect");
    expect(getAuthRedirectUrl("/settings/reset-password")).toBe(
      "https://example.test/settings/reset-password"
    );
  });

  it("preserves the portrait site's own origin", async () => {
    vi.stubEnv("MODE", "test");
    vi.stubEnv("VITE_APP_MODE", "you");
    vi.stubEnv("VITE_APP_URL", "https://app.upwards.live");
    vi.stubGlobal("window", {
      location: {
        hostname: "you.upwards.live",
        origin: "https://you.upwards.live",
      },
    });
    const { getAuthRedirectUrl } = await import("./auth-redirect");
    expect(getAuthRedirectUrl("/")).toBe("https://you.upwards.live/");
  });
});
