"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Branch } from "@/lib/types";

const inputCls =
  "input";

export default function BranchesClient({ initial }: { initial: Branch[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addBranch() {
    setError(null);
    if (!name.trim()) return setError("지점명을 입력하세요.");
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.from("branches").insert({
      name: name.trim(),
      address: address.trim() || null,
      phone: phone.trim() || null,
    });
    setBusy(false);
    if (error) return setError(error.message);
    setName("");
    setAddress("");
    setPhone("");
    router.refresh();
  }

  async function toggleActive(b: Branch) {
    const supabase = createClient();
    const { error } = await supabase
      .from("branches")
      .update({ is_active: !b.is_active })
      .eq("id", b.id);
    if (error) return alert("변경 실패: " + error.message);
    router.refresh();
  }

  return (
    <div className="space-y-5">
      {/* 추가 */}
      <section className="card p-4">
        <h2 className="mb-2 text-sm font-medium text-ink/80">새 지점 추가</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input className={inputCls} placeholder="지점명*" value={name} onChange={(e) => setName(e.target.value)} />
          <input className={inputCls} placeholder="주소" value={address} onChange={(e) => setAddress(e.target.value)} />
          <input className={inputCls} placeholder="연락처" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        <button
          onClick={addBranch}
          disabled={busy}
          className="btn-primary mt-2"
        >
          {busy ? "추가 중…" : "지점 추가"}
        </button>
      </section>

      {/* 목록 */}
      <section className="space-y-2">
        {initial.map((b) => (
          <div
            key={b.id}
            className="flex items-center justify-between card p-4"
          >
            <div>
              <div className="flex items-center gap-2">
                <span className="font-medium text-ink">{b.name}</span>
                {!b.is_active && (
                  <span className="badge bg-line text-muted">
                    비활성
                  </span>
                )}
              </div>
              <div className="mt-0.5 text-xs text-muted">
                {b.address || "주소 -"} · {b.phone || "연락처 -"}
              </div>
            </div>
            <button
              onClick={() => toggleActive(b)}
              className="btn-ghost px-3 py-1.5"
            >
              {b.is_active ? "비활성화" : "활성화"}
            </button>
          </div>
        ))}
      </section>
    </div>
  );
}
