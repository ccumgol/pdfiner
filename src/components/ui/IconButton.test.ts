import { describe, expect, it } from "vitest";
import { shortcutText } from "./IconButton";

describe("shortcut text", () => {
  it("uses Mac symbols in Mac order", () => {
    expect(shortcutText("CmdOrCtrl+Shift+Z", true)).toBe("⇧⌘Z");
    expect(shortcutText("CmdOrCtrl+Alt+D", true)).toBe("⌥⌘D");
    expect(shortcutText("CmdOrCtrl+[", true)).toBe("⌘[");
  });

  it("spells out Ctrl elsewhere", () => {
    expect(shortcutText("CmdOrCtrl+Shift+Z", false)).toBe("Ctrl+Shift+Z");
  });
});
