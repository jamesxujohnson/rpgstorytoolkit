import { describe, expect, it } from "vitest";
import { MAIN_WINDOW_SIZES, wantedMainWindow } from "../platform/mainWindow";
import conf from "../../src-tauri/tauri.conf.json";

const state = { picking: false, loading: false, hasProject: false, failed: false };

describe("main window", () => {
  it("leaves the window alone while a project loads", () => {
    expect(wantedMainWindow({ ...state, loading: true })).toBeNull();
    expect(wantedMainWindow({ ...state, loading: true, hasProject: true })).toBeNull();
  });
  it("keeps the launcher until the project is ready", () => {
    expect(wantedMainWindow({ ...state, picking: true, loading: true, hasProject: true })).toBe("launcher");
    expect(wantedMainWindow({ ...state, hasProject: true })).toBe("project");
  });
  it("still shows a window when starting up fails", () => {
    expect(wantedMainWindow({ ...state, failed: true })).toBe("launcher");
  });
  it("is created hidden at the launcher's size", () => {
    expect(conf.app.windows[0]).toMatchObject({ ...MAIN_WINDOW_SIZES.launcher, visible: false });
  });
});
