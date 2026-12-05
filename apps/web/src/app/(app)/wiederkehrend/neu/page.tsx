"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { can } from "@a-real/domain";
import { useApp, useData } from "@/lib/app";
import { RecurringForm } from "@/components/recurring-form";
import { BackLink, Empty, Loading, PageHeader } from "@/components/ui";

/** Wiederkehrende Arbeit erfassen (ADR 0026). */
function NewRecurring() {
  const q = useSearchParams();
  const { repo, me, members, refresh } = useApp();
  const router = useRouter();
  const data = useData(async (r) => ({ locations: await r.locations(), assets: await r.assets() }));
  if (!can(me.role, "control.plan")) return <Empty title="Wiederkehrende Arbeit legt die Leitung an" action={<BackLink href="/wiederkehrend">Wiederkehrend</BackLink>}>Du siehst sie in «Offen», wenn sie ansteht.</Empty>;
  if (!data) return <Loading />;
  return (
    <>
      <BackLink href="/wiederkehrend">Wiederkehrend</BackLink>
      <PageHeader title="Wiederkehrende Arbeit erfassen" />
      <RecurringForm template={q.get("vorlage")} locationId={q.get("ort")} locations={data.locations.filter((l) => !l.archivedAt)} assets={data.assets} members={members} saveLabel="Erfassen" onCancel={() => router.back()}
        onSave={async (draft) => {
          const res = await repo.createControlPlan(draft, me);
          if (!res.ok) return res.message ?? "Nicht erfasst.";
          refresh(); router.push(`/wiederkehrend/detail?id=${res.value.id}`);
          return null;
        }} />
    </>
  );
}

export default function NewRecurringPage() {
  return <Suspense fallback={<Loading />}><NewRecurring /></Suspense>;
}
