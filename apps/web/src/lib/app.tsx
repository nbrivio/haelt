"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type DependencyList, type ReactNode } from "react";
import { LocalRepository, type Repository } from "@a-real/data";
import type { Member, Organization } from "@a-real/domain";

interface AppState {
  repo: Repository;
  org: Organization;
  members: Member[];
  me: Member;
  switchUser(id: string): void;
  /** Nach jeder Änderung aufrufen: alle Ansichten laden neu. */
  refresh(): void;
  tick: number;
}
const Ctx = createContext<AppState | null>(null);
const USER_KEY = "a-real.demo.user";

export function AppProvider({ children }: { children: ReactNode }) {
  const [repo, setRepo] = useState<Repository | null>(null);
  const [org, setOrg] = useState<Organization | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [meId, setMeId] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const r = new LocalRepository();
        const [o, ms] = await Promise.all([r.org(), r.members()]);
        if (!alive) return;
        setRepo(r); setOrg(o); setMembers(ms);
        setMeId(sessionStorage.getItem(USER_KEY) ?? (ms.find((m) => m.role === "lead") ?? ms[0])?.id ?? null);
      } catch (e) {
        if (alive) setFailed(e instanceof Error ? e.message : "Unbekannter Fehler");
      }
    })();
    return () => { alive = false; };
  }, []);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const switchUser = useCallback((id: string) => { sessionStorage.setItem(USER_KEY, id); setMeId(id); setTick((t) => t + 1); }, []);
  const me = members.find((m) => m.id === meId) ?? members[0];
  const value = useMemo(() => (repo && org && me ? { repo, org, members, me, switchUser, refresh, tick } : null), [repo, org, members, me, switchUser, refresh, tick]);

  if (failed) {
    return (
      <div role="alert" className="m-6 max-w-xl rounded-lg border border-line bg-surface p-6">
        <h1 className="text-[22px] font-semibold">Der Browserspeicher ist gesperrt</h1>
        <p className="mt-2 text-muted">a—real legt die Demo-Daten auf diesem Gerät ab. Im privaten Modus oder bei gesperrtem Speicher geht das nicht. Öffne die App in einem normalen Fenster. Details: {failed}</p>
      </div>
    );
  }
  if (!value) {
    return (
      <div className="grid min-h-dvh place-items-center" aria-busy="true" aria-label="a—real lädt">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/logos/mark-ground.svg" alt="" width={48} height={48} className="animate-pulse" />
      </div>
    );
  }
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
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
