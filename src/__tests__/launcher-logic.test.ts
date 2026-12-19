import { describe, expect, it } from "vitest";
import { filterProjects, formatRelative, parentFolder, projectInitial, projectTileColour, relativeTime, shortenPath } from "../launcherLogic";

const P = (name: string, path: string, lastOpened = 0) => ({ name, path, lastOpened });

describe("launcher logic", () => {
  const list = [P("Evenrift", "/Users/james/Desktop/evenrift"), P("Ember Saga", "/Users/james/Games/old"), P("Test", "/Users/james/Games/evenrift-copy")];

  it("filters by every word, name matches first, accents ignored", () => {
    expect(filterProjects(list, "").map((p) => p.name)).toEqual(["Evenrift", "Ember Saga", "Test"]);
    expect(filterProjects(list, "evenrift").map((p) => p.name)).toEqual(["Evenrift", "Test"]);
    expect(filterProjects(list, "games").map((p) => p.name)).toEqual(["Ember Saga", "Test"]);
    expect(filterProjects(list, "émber saga").map((p) => p.name)).toEqual(["Ember Saga"]);
    expect(filterProjects(list, "nope")).toEqual([]);
  });

  it("shortens home folders on macOS, Linux and Windows", () => {
    expect(shortenPath("/Users/james/Desktop/evenrift")).toBe("~/Desktop/evenrift");
    expect(shortenPath("/home/me/Games/x")).toBe("~/Games/x");
    expect(shortenPath("C:\\Users\\James\\Documents\\Game")).toBe("~\\Documents\\Game");
    expect(shortenPath("/Volumes/Drive/Game")).toBe("/Volumes/Drive/Game");
    expect(shortenPath("/Users/jamesx")).toBe("~");
    expect(parentFolder("/Users/james/Desktop/evenrift")).toBe("~/Desktop");
    expect(parentFolder("D:\\Games\\Saga")).toBe("D:\\Games");
  });

  it("says how long ago a project was opened", () => {
    const now = Date.UTC(2026, 11, 19, 12);
    expect(relativeTime(now - 20_000, now)).toEqual({ value: 0, unit: "second" });
    expect(relativeTime(now - 5 * 60_000, now)).toEqual({ value: -5, unit: "minute" });
    expect(relativeTime(now - 3 * 3600_000, now)).toEqual({ value: -3, unit: "hour" });
    expect(relativeTime(now - 2 * 86400_000, now)).toEqual({ value: -2, unit: "day" });
    expect(relativeTime(now - 14 * 86400_000, now)).toEqual({ value: -2, unit: "week" });
    expect(relativeTime(now - 400 * 86400_000, now)).toEqual({ value: -1, unit: "year" });
    expect(formatRelative(now - 86400_000, now, "en")).toBe("yesterday");
    expect(formatRelative(now - 3 * 86400_000, now, "en")).toBe("3 days ago");
    expect(formatRelative(0, now, "en")).toBe("");
  });

  it("gives each project a stable tile", () => {
    expect(projectTileColour("/a")).toBe(projectTileColour("/a"));
    expect(projectInitial("evenrift")).toBe("E");
    expect(projectInitial("  #2 saga")).toBe("2");
    expect(projectInitial("角色")).toBe("角");
    expect(projectInitial("")).toBe("?");
  });
});
