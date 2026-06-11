"use server";

import { revalidatePath } from "next/cache";
import { getCurrentProfile } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/lib/types";

type CreateInput = {
  email: string;
  password: string;
  name: string;
  role: UserRole;
  branchId: string | null;
};

export async function createStaff(input: CreateInput): Promise<{ error?: string }> {
  const me = await getCurrentProfile();
  if (!me || me.profile.role !== "admin") return { error: "권한이 없습니다." };

  if (!input.email.trim() || !input.password || !input.name.trim()) {
    return { error: "이메일·비밀번호·이름은 필수입니다." };
  }
  if (input.password.length < 6) return { error: "비밀번호는 6자 이상이어야 합니다." };
  if (input.role === "staff" && !input.branchId) {
    return { error: "직원은 소속 지점을 선택해야 합니다." };
  }

  const admin = createAdminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email: input.email.trim(),
    password: input.password,
    email_confirm: true,
  });
  if (error || !data.user) return { error: error?.message ?? "계정 생성 실패" };

  const { error: pErr } = await admin.from("profiles").insert({
    id: data.user.id,
    name: input.name.trim(),
    role: input.role,
    branch_id: input.role === "admin" ? null : input.branchId,
  });
  if (pErr) {
    // 프로필 생성 실패 시 방금 만든 auth 계정 롤백
    await admin.auth.admin.deleteUser(data.user.id);
    return { error: pErr.message };
  }

  revalidatePath("/admin/staff");
  return {};
}

export async function deleteStaff(userId: string): Promise<{ error?: string }> {
  const me = await getCurrentProfile();
  if (!me || me.profile.role !== "admin") return { error: "권한이 없습니다." };
  if (me.profile.id === userId) return { error: "본인 계정은 삭제할 수 없습니다." };

  const admin = createAdminClient();
  // profiles 는 auth.users 에 on delete cascade 라 함께 삭제됨
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) return { error: error.message };

  revalidatePath("/admin/staff");
  return {};
}
