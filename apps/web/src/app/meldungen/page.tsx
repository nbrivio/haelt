"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loading } from "@/components/ui";

/** Meldungen liegen jetzt als «Eingang» bei den Aufträgen: Meldung und Auftrag nebeneinander. */
export default function IssuesRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace("/auftraege?f=eingang"); }, [router]);
  return <Loading />;
}
