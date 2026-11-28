import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkCredentials, gateConfigured, issueToken, safeNext, validToken } from "./gate";

const set = (user?: string, password?: string) => {
  if (user === undefined) delete process.env.AREAL_LOGIN_USER; else process.env.AREAL_LOGIN_USER = user;
  if (password === undefined) delete process.env.AREAL_LOGIN_PASSWORD; else process.env.AREAL_LOGIN_PASSWORD = password;
};
beforeEach(() => set("roggwil", "ein-langes-passwort"));
afterEach(() => set());

describe("Zugang", () => {
  it("ist ohne oder mit zu kurzem Passwort nicht eingerichtet und lässt niemanden herein", () => {
    set("roggwil", "kurz");
    expect(gateConfigured()).toBe(false);
    expect(checkCredentials("roggwil", "kurz")).toBe(false);
    set();
    expect(gateConfigured()).toBe(false);
    expect(checkCredentials("", "")).toBe(false);
    expect(validToken(issueToken())).toBe(false);
  });
  it("prüft Benutzername (ohne Gross/Klein) und Passwort (genau)", () => {
    expect(checkCredentials(" Roggwil ", "ein-langes-passwort")).toBe(true);
    expect(checkCredentials("roggwil", "Ein-langes-passwort")).toBe(false);
    expect(checkCredentials("anders", "ein-langes-passwort")).toBe(false);
  });
  it("stellt ein Zeichen aus, das abläuft und sich nicht fälschen lässt", () => {
    const t0 = Date.UTC(2026, 10, 28);
    const token = issueToken(t0);
    expect(validToken(token, t0 + 29 * 86_400_000)).toBe(true);
    expect(validToken(token, t0 + 31 * 86_400_000)).toBe(false);
    const [exp, sig] = token.split(".");
    expect(validToken(`${Number(exp) + 1}.${sig}`, t0)).toBe(false);
    expect(validToken(`${exp}.${sig![0] === "x" ? "y" : "x"}${sig!.slice(1)}`, t0)).toBe(false);
    expect(validToken(undefined, t0)).toBe(false);
    expect(validToken("unsinn", t0)).toBe(false);
  });
  it("meldet alle ab, wenn das Passwort wechselt", () => {
    const token = issueToken();
    set("roggwil", "ein-neues-langes-passwort");
    expect(validToken(token)).toBe(false);
  });
  it("leitet nach der Anmeldung nur innerhalb der App weiter", () => {
    expect(safeNext("/auftraege?f=team")).toBe("/auftraege?f=team");
    for (const bad of ["https://boese.example", "//boese.example", "/\\boese.example", "/login", "/api/logout", "", null]) expect(safeNext(bad)).toBe("/");
  });
});
