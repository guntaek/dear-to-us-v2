import { getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import PageHeader from "@/components/page-header";
import SaleForm from "./sale-form";
import type { Branch, InventoryItem } from "@/lib/types";

export default async function NewSalePage() {
  const me = await getCurrentProfile();
  if (!me) {
    return (
      <main className="flex min-h-screen items-center justify-center p-8 text-neutral-600">
        계정 정보를 불러올 수 없습니다.
      </main>
    );
  }

  const { profile, branch } = me;
  const isAdmin = profile.role === "admin";
  const supabase = await createClient();

  // 재고 목록 (RLS: 직원은 자기 지점만, 관리자는 전체)
  const { data: inventory } = await supabase
    .from("inventory")
    .select("*")
    .order("item_name");

  // 관리자는 지점 선택이 필요하므로 활성 지점 목록 로드
  let branches: Branch[] = [];
  if (isAdmin) {
    const { data } = await supabase
      .from("branches")
      .select("*")
      .eq("is_active", true)
      .order("name");
    branches = data ?? [];
  }

  return (
    <main className="mx-auto w-full max-w-xl px-5 py-8">
      <PageHeader title="판매 등록" subtitle="원데이 클래스·반지 판매 입력" />

      <SaleForm
        isAdmin={isAdmin}
        branchName={branch?.name ?? null}
        branches={branches}
        inventory={(inventory as InventoryItem[]) ?? []}
      />
    </main>
  );
}
