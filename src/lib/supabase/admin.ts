import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types";

// 서비스롤(Secret) 키 클라이언트 — RLS를 우회한다.
// 반드시 서버에서, 관리자 권한 확인 후에만 사용할 것. 절대 클라이언트로 노출 금지.
export function createAdminClient() {
  return createSupabaseClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}
