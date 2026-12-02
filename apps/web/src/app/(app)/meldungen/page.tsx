"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loading } from "@/components/ui";

/** Neue Meldungen stehen zuoberst auf «Offen» (ADR 0029). */
export default function IssuesRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace("/offen"); }, [router]);
  return <Loading />;
}
