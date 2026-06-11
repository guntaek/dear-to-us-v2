import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import PageHeader from "@/components/page-header";
import InventoryClient from "./inventory-client";
import type { Branch, InventoryItem } from "@/lib/types";

export default async function InventoryPage() {
  const me = await getCurrentProfile();
  if (!me) {
    return (
      <main className="flex min-h-screen items-center justify-center p-8 text-neutral-600">
        계정 정보를 불러올 수 없습니다.
      </main>
    );
  }

  const { profile } = me;
  const isAdmin = profile.role === "admin";
  const supabase = await createClient();

  const [{ data: inventory }, { data: branches }] = await Promise.all([
    supabase.from("inventory").select("*").order("item_name"),
    supabase.from("branches").select("*").eq("is_active", true).order("name"),
  ]);

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8">
      <PageHeader title="재고 관리" subtitle="완성 반지 재고 조회·입출고" />

      <InventoryClient
        isAdmin={isAdmin}
        items={(inventory as InventoryItem[]) ?? []}
        branches={(branches as Branch[]) ?? []}
      />
    </main>
  );
}
