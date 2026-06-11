import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import PageHeader from "@/components/page-header";
import BranchesClient from "./branches-client";
import type { Branch } from "@/lib/types";

export default async function BranchesPage() {
  const me = await requireAdmin();
  if (!me) redirect("/");

  const supabase = await createClient();
  const { data } = await supabase.from("branches").select("*").order("name");

  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-8">
      <PageHeader title="지점 관리" subtitle="지점 추가·활성 상태 관리" />
      <BranchesClient initial={(data as Branch[]) ?? []} />
    </main>
  );
}
