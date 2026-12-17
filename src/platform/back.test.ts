import { describe, expect, it, vi } from "vitest";
import { onBackButton, type BackHandlers, type BackHost } from "./back";

const tick = () => new Promise((done) => setTimeout(done));

function setUp(overrides: Partial<BackHandlers> = {}) {
  const host: BackHost = {};
  const handlers: BackHandlers = {
    hasUnsaved: () => true,
    mayLeave: vi.fn(async () => true),
    leave: vi.fn(),
    onError: vi.fn(),
    ...overrides,
  };
  const stop = onBackButton(host, handlers);
  const back = () => host.__pdfinerBack?.() ?? false;
  return { host, handlers, stop, back };
}

describe("the Back button (Android)", () => {
  it("is left to Android when nothing would be lost", () => {
    const { back, handlers } = setUp({ hasUnsaved: () => false });
    expect(back()).toBe(false);
    expect(handlers.mayLeave).not.toHaveBeenCalled();
  });

  it("is kept with unsaved work, and the app closes when the question allows it", async () => {
    const { back, handlers } = setUp();
    expect(back()).toBe(true);
    await tick();
    expect(handlers.leave).toHaveBeenCalledOnce();
  });

  it("stays in the app when the question is cancelled, and asks again on the next Back", async () => {
    const { back, handlers } = setUp({ mayLeave: vi.fn(async () => false) });
    back();
    await tick();
    expect(handlers.leave).not.toHaveBeenCalled();
    expect(back()).toBe(true);
    expect(handlers.mayLeave).toHaveBeenCalledTimes(2);
  });

  it("asks once when Back is pressed again while the question is open", async () => {
    let answer: (ok: boolean) => void = () => undefined;
    const mayLeave = vi.fn(() => new Promise<boolean>((done) => (answer = done)));
    const { back, handlers } = setUp({ mayLeave });
    back();
    expect(back()).toBe(true);
    answer(false);
    await tick();
    expect(mayLeave).toHaveBeenCalledOnce();
    expect(handlers.leave).not.toHaveBeenCalled();
  });

  it("reports a failed question instead of closing", async () => {
    const { back, handlers } = setUp({ mayLeave: async () => Promise.reject(new Error("no answer")) });
    back();
    await tick();
    expect(handlers.leave).not.toHaveBeenCalled();
    expect(handlers.onError).toHaveBeenCalledOnce();
  });

  it("stops answering when stopped", () => {
    const { host, stop } = setUp();
    stop();
    expect(host.__pdfinerBack).toBeUndefined();
  });
});
