"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type DependencyList, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { LocalRepository, type Repository } from "@a-real/data";
import type { Member, Organization } from "@a-real/domain";
import { confirmSession, needsPerson, readMode, readSession, writeMode, writeSession, type DeviceSession, type ShareMode } from "./device";
import { WhoWorks } from "@/components/who";

interface AppState {
  repo: Repository;
  org: Organization;
  members: Member[];
  me: Member;
  switchUser(id: string): void;
  /** Gerät übergeben: fragt sofort «Wer arbeitet?». */
  handOver(): void;
  shareMode: ShareMode;
  setShareMode(m: ShareMode): void;
  /** Nach jeder Änderung aufrufen: alle Ansichten laden neu. */
  refresh(): void;
  tick: number;
}
const Ctx = createContext<AppState | null>(null);
const ACTIVITY_SAVE_MS = 60_000;

export function AppProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [repo, setRepo] = useState<Repository | null>(null);
  const [org, setOrg] = useState<Organization | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [meId, setMeId] = useState<string | null>(null);
  // «Wer arbeitet?»: nötig (Start, Pause, neuer Tag) lässt sich nicht wegklicken, freiwillig (Gerät übergeben) schon.
  const [asking, setAsking] = useState(false);
  const [required, setRequired] = useState(false);
  const [shareMode, setMode] = useState<ShareMode>("geteilt");
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const session = useRef<DeviceSession | null>(null);
  const [sessionState, setSessionTick] = useState<DeviceSession | null>(null);
  useEffect(() => { if (sessionState) session.current = sessionState; }, [sessionState]);
  const lastSaved = useRef(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = new LocalRepository();
        const [o, ms] = await Promise.all([r.org(), r.members()]);
        if (!alive) return;
        const mode = readMode();
        const s = readSession();
        const active = ms.filter((m) => m.active).map((m) => m.id);
        session.current = s;
        setRepo(r); setOrg(o); setMembers(ms); setMode(mode);
        // Kein Rückfall auf die Leitung: ohne gültige Person wird gefragt.
        setMeId(s && active.includes(s.personId) ? s.personId : null);
        const need = needsPerson(mode, s, active, new Date());
        setRequired(need); setAsking(need);
      } catch (e) {
        if (alive) setFailed(e instanceof Error ? e.message : "Unbekannter Fehler");
      }
    })();
    return () => { alive = false; };
  }, []);

  // Team-Einstellungen und Personen nach Änderungen neu lesen (Tagesende, Demo zurücksetzen).
  useEffect(() => {
    if (!repo || tick === 0) return;
    let alive = true;
    Promise.all([repo.org(), repo.members()]).then(([o, ms]) => { if (alive) { setOrg(o); setMembers(ms); } });
    return () => { alive = false; };
  }, [repo, tick]);

  // Bedienung merken; nach einer Pause (geteilt) oder an einem neuen Tag (pro Schicht) erneut fragen.
  useEffect(() => {
    if (!members.length) return;
    const active = members.filter((m) => m.active).map((m) => m.id);
    const touch = () => {
      const s = session.current;
      if (!s || asking) return;
      const now = new Date();
      if (needsPerson(shareMode, s, active, now)) { setRequired(true); setAsking(true); return; }
      s.activeAt = now.toISOString();
      if (now.getTime() - lastSaved.current > ACTIVITY_SAVE_MS) { writeSession(s); lastSaved.current = now.getTime(); }
    };
    const check = () => {
      const s = session.current;
      if (!asking && needsPerson(shareMode, s, active, new Date())) { setRequired(true); setAsking(true); }
    };
    const onVisible = () => { if (document.visibilityState === "visible") check(); else if (session.current) writeSession(session.current); };
    window.addEventListener("pointerdown", touch, { capture: true });
    window.addEventListener("keydown", touch, { capture: true });
    document.addEventListener("visibilitychange", onVisible);
    const iv = window.setInterval(check, 60_000);
    return () => {
      window.removeEventListener("pointerdown", touch, { capture: true });
      window.removeEventListener("keydown", touch, { capture: true });
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(iv);
    };
  }, [members, shareMode, asking]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const switchUser = useCallback((id: string) => {
    // Die Sitzung beginnt mit der Bestätigung neu. Vorher blieb «since» bei derselben Person auf dem alten Tag stehen:
    // «Pro Schicht» fragte dann bei jedem Tipp erneut.
    const next = confirmSession(id, new Date());
    writeSession(next);
    setSessionTick(next);
    // Andere Person: zurück zum Start, damit keine halbfertige Eingabe der vorherigen Person stehen bleibt.
    if (meId && meId !== id) router.push("/");
    setMeId(id);
    setRequired(false);
    setAsking(false);
    setTick((t) => t + 1);
  }, [router, meId]);
  const handOver = useCallback(() => { setRequired(false); setAsking(true); }, []);
  const setShareMode = useCallback((m: ShareMode) => { writeMode(m); setMode(m); }, []);

  const me = members.find((m) => m.id === meId && m.active);
  const value = useMemo(() => (repo && org && me ? { repo, org, members, me, switchUser, handOver, shareMode, setShareMode, refresh, tick } : null),
    [repo, org, members, me, switchUser, handOver, shareMode, setShareMode, refresh, tick]);

  if (failed) {
    return (
      <div role="alert" className="m-6 max-w-xl rounded-lg border border-line bg-surface p-6">
        <h1 className="text-[22px] font-semibold">Der Browserspeicher ist gesperrt</h1>
        <p className="mt-2 text-muted">a—real legt die Demo-Daten auf diesem Gerät ab. Im privaten Modus oder bei gesperrtem Speicher geht das nicht. Öffne die App in einem normalen Fenster. Details: {failed}</p>
      </div>
    );
  }
  if (!repo || !org) {
    return (
      <div className="grid min-h-dvh place-items-center" aria-busy="true" aria-label="a—real lädt">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logos/mark-ground.svg" alt="" width={48} height={48} className="animate-pulse dark:invert" />
      </div>
    );
  }
  const who = <WhoWorks repo={repo} org={org} members={members} current={meId} mode={shareMode} onPick={switchUser} onCancel={me && !required ? () => setAsking(false) : undefined} />;
  // Ohne Person gibt es nichts darunter; mit Person bleibt die Arbeit stehen (gleiche Person: weiter, wo sie war).
  if (!me || !value) return who;
  return (
    <Ctx.Provider value={value}>
      <div inert={asking || undefined} aria-hidden={asking || undefined}>{children}</div>
      {asking && who}
    </Ctx.Provider>
  );
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp ausserhalb von AppProvider");
  return v;
}

/** Lädt Daten aus dem Repository und lädt nach jeder Änderung neu. undefined = lädt noch. */
export function useData<T>(load: (repo: Repository) => Promise<T>, deps: DependencyList = []): T | undefined {
  const { repo, tick } = useApp();
  const [data, setData] = useState<T | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    load(repo).then((d) => { if (alive) setData(d); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [repo, tick, ...deps]);
  return data;
}
