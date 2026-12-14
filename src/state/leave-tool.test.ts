import { describe, expect, it, vi } from "vitest";
import { finishThen } from "./leave-tool";

describe("finishThen", () => {
  it("switches at once when no tool is open", async () => {
    const next = vi.fn();
    await finishThen(undefined, next, vi.fn());
    expect(next).toHaveBeenCalledOnce();
  });

  it("lets the open tool finish its pending edit before switching", async () => {
    const order: string[] = [];
    const finish = async () => {
      await Promise.resolve();
      order.push("finish");
    };
    await finishThen(finish, () => order.push("next"), vi.fn());
    expect(order).toEqual(["finish", "next"]);
  });

  it("stays in the tool and reports the error when finishing fails", async () => {
    const next = vi.fn();
    const onError = vi.fn();
    const error = new Error("apply failed");
    await finishThen(() => Promise.reject(error), next, onError);
    expect(next).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(error);
  });

  it("reports an error thrown before finishing starts", async () => {
    const next = vi.fn();
    const onError = vi.fn();
    const error = new Error("boom");
    await finishThen(() => { throw error; }, next, onError);
    expect(next).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalledWith(error);
  });
});
