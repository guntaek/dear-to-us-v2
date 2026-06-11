"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Branch } from "@/lib/types";

const inputCls = "input";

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
        <button onClick={addBranch} disabled={busy} className="btn-primary mt-2">
          {busy ? "추가 중…" : "지점 추가"}
        </button>
      </section>

      {/* 목록 */}
      <section className="space-y-2">
        {initial.map((b) => (
          <BranchRow key={b.id} branch={b} onDone={() => router.refresh()} />
        ))}
      </section>
    </div>
  );
}

function BranchRow({ branch, onDone }: { branch: Branch; onDone: () => void }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(branch.name);
  const [address, setAddress] = useState(branch.address ?? "");
  const [phone, setPhone] = useState(branch.phone ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setError(null);
    if (!name.trim()) return setError("지점명을 입력하세요.");
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("branches")
      .update({
        name: name.trim(),
        address: address.trim() || null,
        phone: phone.trim() || null,
      })
      .eq("id", branch.id);
    setBusy(false);
    if (error) return setError(error.message);
    setEditing(false);
    onDone();
  }

  async function toggleActive() {
    const supabase = createClient();
    const { error } = await supabase
      .from("branches")
      .update({ is_active: !branch.is_active })
      .eq("id", branch.id);
    if (error) return alert("변경 실패: " + error.message);
    onDone();
  }

  function cancel() {
    setName(branch.name);
    setAddress(branch.address ?? "");
    setPhone(branch.phone ?? "");
    setError(null);
    setEditing(false);
  }

  if (editing) {
    return (
      <div className="card space-y-2 p-4">
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input className={inputCls} placeholder="지점명*" value={name} onChange={(e) => setName(e.target.value)} />
          <input className={inputCls} placeholder="주소" value={address} onChange={(e) => setAddress(e.target.value)} />
          <input className={inputCls} placeholder="연락처" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2">
          <button onClick={save} disabled={busy} className="btn-primary px-4 py-1.5">
            {busy ? "저장 중…" : "저장"}
          </button>
          <button onClick={cancel} disabled={busy} className="btn-ghost px-4 py-1.5">
            취소
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="card flex items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="truncate font-medium text-ink">{branch.name}</span>
          {!branch.is_active && <span className="badge bg-line text-muted">비활성</span>}
        </div>
        <div className="mt-0.5 truncate text-xs text-muted">
          {branch.address || "주소 -"} · {branch.phone || "연락처 -"}
        </div>
      </div>
      <div className="flex shrink-0 gap-2">
        <button onClick={() => setEditing(true)} className="btn-ghost px-3 py-1.5">
          수정
        </button>
        <button onClick={toggleActive} className="btn-ghost px-3 py-1.5">
          {branch.is_active ? "비활성화" : "활성화"}
        </button>
      </div>
    </div>
  );
}
