"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { can } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { IssueCard, isInbox } from "@/components/issues";
import { BackLink, Empty, Loading } from "@/components/ui";

/** Eine Meldung auf dem Handy: sichten und daraus einen Auftrag machen. Ab Tablet passiert das rechts auf «Offen». */
function IssueDetail() {
  const { me } = useApp();
  const id = useSearchParams().get("id");
  const router = useRouter();
  const data = useData(async (r) => ({ issues: await r.issues(), locations: await r.locations() }));
  if (!data) return <Loading />;
  const issue = data.issues.find((i) => i.id === id);
  if (!issue) return <Empty art="besen" title="Meldung nicht gefunden" action={<BackLink href="/offen">Zu den Aufgaben</BackLink>}>Auf diesem Gerät nicht vorhanden.</Empty>;
  return (
    <>
      <BackLink href="/offen">Aufgaben</BackLink>
      <ul className="ar-in mt-4"><IssueCard issue={issue} locations={data.locations} triage={can(me.role, "issue.triage") && isInbox(issue)} open onDone={() => router.push("/offen")} /></ul>
    </>
  );
}

export default function IssueDetailPage() {
  return <Suspense fallback={<Loading />}><IssueDetail /></Suspense>;
}
