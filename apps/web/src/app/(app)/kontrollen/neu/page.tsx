"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Loading } from "@/components/ui";

/** Kontrollen sind wiederkehrende Arbeit mit Checkliste (ADR 0026). Alte Links führen dorthin. */
export default function Redirect() {
  const router = useRouter();
  useEffect(() => { router.replace("/wiederkehrend/neu"); }, [router]);
  return <Loading />;
}
