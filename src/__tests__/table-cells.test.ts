import { describe, expect, it } from "vitest";
import { cellMove } from "../tableCells";

describe("keys in a table cell", () => {
  it("Enter and the arrows move between rows", () => {
    expect(cellMove({ key: "Enter" }, "text")).toBe("down");
    expect(cellMove({ key: "Enter", shiftKey: true }, "text")).toBe("up");
    expect(cellMove({ key: "ArrowDown" }, "text")).toBe("down");
    expect(cellMove({ key: "ArrowUp" }, "check")).toBe("up");
    expect(cellMove({ key: "ArrowLeft" }, "text")).toBeNull();
  });
  it("number cells keep the arrows for stepping the number", () => {
    expect(cellMove({ key: "ArrowUp" }, "number")).toBeNull();
    expect(cellMove({ key: "Enter" }, "number")).toBe("down");
  });
  it("long text keeps Enter and the arrows, but can still be left or opened", () => {
    expect(cellMove({ key: "Enter" }, "multiline")).toBeNull();
    expect(cellMove({ key: "ArrowDown" }, "multiline")).toBeNull();
    expect(cellMove({ key: "Escape" }, "multiline")).toBe("leave");
    expect(cellMove({ key: "Enter", metaKey: true }, "multiline")).toBe("open");
  });
  it("Enter presses a button cell instead of moving", () => {
    expect(cellMove({ key: "Enter" }, "button")).toBeNull();
    expect(cellMove({ key: "ArrowDown" }, "button")).toBe("down");
  });
  it("leaves shortcuts and input methods alone", () => {
    expect(cellMove({ key: "Enter", isComposing: true }, "text")).toBeNull();
    expect(cellMove({ key: "ArrowDown", altKey: true }, "text")).toBeNull();
    expect(cellMove({ key: "ArrowUp", shiftKey: true }, "text")).toBeNull();
  });
});
