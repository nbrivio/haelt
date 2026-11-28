"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loading } from "@/components/ui";
import { OrderDetail } from "@/components/order-detail";

function Detail() {
  const id = useSearchParams().get("id") ?? "";
  return <OrderDetail id={id} />;
}
export default function OrderDetailPage() {
  return <Suspense fallback={<Loading />}><Detail /></Suspense>;
}
