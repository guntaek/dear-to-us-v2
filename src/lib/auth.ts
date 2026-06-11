import { createClient } from "@/lib/supabase/server";
import type { Profile, Branch } from "@/lib/types";

// 현재 로그인 사용자의 프로필 + 소속 지점을 조회 (서버 전용)
export async function getCurrentProfile(): Promise<
  { profile: Profile; branch: Branch | null } | null
> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();
  if (!profile) return null;

  let branch: Branch | null = null;
  if (profile.branch_id) {
    const { data } = await supabase
      .from("branches")
      .select("*")
      .eq("id", profile.branch_id)
      .single();
    branch = data ?? null;
  }

  return { profile, branch };
}

// 관리자만 통과. 아니면 null 반환 (페이지에서 redirect 처리)
export async function requireAdmin() {
  const me = await getCurrentProfile();
  if (!me || me.profile.role !== "admin") return null;
  return me;
}
