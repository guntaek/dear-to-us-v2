"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/lib/types";

// 브라우저(클라이언트 컴포넌트)에서 쓰는 Supabase 클라이언트
export function createClient() {
  return createBrowserClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
