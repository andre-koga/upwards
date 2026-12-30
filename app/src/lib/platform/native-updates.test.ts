import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(), native: true }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));
vi.mock("./native", () => ({
  get isNativeBuild() {
    return mocks.native;
  },
}));

beforeEach(() => {
  vi.resetModules();
  mocks.invoke.mockReset();
  mocks.native = true;
});

describe("native updater", () => {
  it("never calls Tauri in the web app", async () => {
    mocks.native = false;
    const updates = await import("./native-updates");
    await updates.checkNativeUpdate();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });

  it("does not check for updates on unsupported builds", async () => {
    mocks.invoke.mockResolvedValue(false);
    const updates = await import("./native-updates");
    await updates.checkNativeUpdate();
    await updates.checkNativeUpdate();
    expect(mocks.invoke).toHaveBeenCalledTimes(1);
    expect(mocks.invoke).toHaveBeenCalledWith(
      "native_update_enabled",
      undefined
    );
  });

  it("deduplicates checks, installs the checked version, and waits for restart", async () => {
    mocks.invoke.mockResolvedValueOnce(true).mockResolvedValueOnce("0.2.1");
    const updates = await import("./native-updates");
    await Promise.all([
      updates.checkNativeUpdate(),
      updates.checkNativeUpdate(),
    ]);
    expect(mocks.invoke).toHaveBeenCalledTimes(2);
    await updates.installNativeUpdate();
    expect(mocks.invoke).toHaveBeenLastCalledWith("install_native_update", {
      version: "0.2.1",
    });
    expect(mocks.invoke).toHaveBeenCalledTimes(3);
    await updates.checkNativeUpdate();
    expect(mocks.invoke).toHaveBeenCalledTimes(3);
    await updates.restartNativeApp();
    expect(mocks.invoke).toHaveBeenLastCalledWith(
      "restart_native_app",
      undefined
    );
  });

  it("allows a new check when installation fails", async () => {
    mocks.invoke
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce("0.2.1")
      .mockRejectedValueOnce(new Error("network"));
    const updates = await import("./native-updates");
    await updates.checkNativeUpdate();
    await updates.installNativeUpdate();
    await updates.restartNativeApp();
    expect(mocks.invoke).toHaveBeenCalledTimes(3);
    mocks.invoke.mockResolvedValueOnce(true).mockResolvedValueOnce("0.2.2");
    await updates.checkNativeUpdate();
    await updates.installNativeUpdate();
    expect(mocks.invoke).toHaveBeenLastCalledWith("install_native_update", {
      version: "0.2.2",
    });
  });
});
