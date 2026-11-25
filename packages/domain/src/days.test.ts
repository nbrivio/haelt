import { describe, expect, it } from "vitest";
import { dueAtFor, greetingFor } from "./days";

const at = (s: string) => new Date(s);
const local = (iso: string | null) => { const d = new Date(iso!); return `${d.getDay()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };

describe("Tagesende", () => {
  it("«Heute» endet am Tagesende des Teams", () => {
    expect(local(dueAtFor("today", at("2026-11-25T06:10:00"), "15:30"))).toBe("3 15:30");
  });
  it("ohne Einstellung 17:00", () => {
    expect(local(dueAtFor("tomorrow", at("2026-11-25T06:10:00")))).toBe("4 17:00");
  });
  it("«Heute» nach Tagesende wird nicht sofort überfällig", () => {
    expect(local(dueAtFor("today", at("2026-11-25T16:00:00"), "15:00"))).toBe("3 23:59");
  });
  it("«Bis Freitag» am Freitag nach Tagesende meint den nächsten Freitag", () => {
    const d = new Date(dueAtFor("week", at("2026-11-27T16:00:00"), "15:00")!);
    expect(d.getDate()).toBe(4);
    expect(new Date(dueAtFor("week", at("2026-11-27T07:00:00"), "15:00")!).getDate()).toBe(27);
  });
  it("Begrüssung ab 4 Uhr", () => {
    expect(greetingFor(4)).toBe("Guten Morgen");
    expect(greetingFor(3)).toBe("Gute Nacht");
  });
});
