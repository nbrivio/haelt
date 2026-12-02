"use client";
import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loading } from "@/components/ui";

/**
 * «Aufträge» ist in «Offen» aufgegangen (ADR 0029): eine Arbeitsliste statt zwei.
 * Alte Links und Lesezeichen führen an die passende Stelle.
 */
function Redirect() {
  const router = useRouter();
  const p = useSearchParams();
  useEffect(() => {
    const f = p.get("f"), m = p.get("m"), id = p.get("id");
    const to = m ? `/offen?sel=m-${encodeURIComponent(m)}`
      : id ? `/offen?sel=o-${encodeURIComponent(id)}`
      : f === "erledigt" ? "/offen?ansicht=erledigt" : "/offen";
    router.replace(to);
  }, [p, router]);
  return <Loading />;
}

export default function OrdersRedirect() {
  return <Suspense fallback={<Loading />}><Redirect /></Suspense>;
}
