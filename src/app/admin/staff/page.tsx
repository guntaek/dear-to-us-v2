import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import PageHeader from "@/components/page-header";
import StaffClient from "./staff-client";
import type { Branch, Profile } from "@/lib/types";

export default async function StaffPage() {
  const me = await requireAdmin();
  if (!me) redirect("/");

  const supabase = await createClient();
  const [{ data: profiles }, { data: branches }] = await Promise.all([
    supabase.from("profiles").select("*").order("created_at"),
    supabase.from("branches").select("*").eq("is_active", true).order("name"),
  ]);

  // 이메일은 auth.users 에 있으므로 서비스롤로 조회해 매핑
  const admin = createAdminClient();
  const { data: userList } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const emailById: Record<string, string> = Object.fromEntries(
    (userList?.users ?? []).map((u) => [u.id, u.email ?? ""]),
  );

  return (
    <main className="mx-auto w-full max-w-2xl px-5 py-8">
      <PageHeader title="직원 관리" subtitle="직원 계정 생성·권한 관리" />
      <StaffClient
        profiles={(profiles as Profile[]) ?? []}
        branches={(branches as Branch[]) ?? []}
        emailById={emailById}
        meId={me.profile.id}
      />
    </main>
  );
}
