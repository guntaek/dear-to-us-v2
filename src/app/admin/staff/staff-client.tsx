"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createStaff, deleteStaff } from "./actions";
import type { Branch, Profile, UserRole } from "@/lib/types";

const inputCls =
  "input";

type Props = {
  profiles: Profile[];
  branches: Branch[];
  emailById: Record<string, string>;
  meId: string;
};

export default function StaffClient({ profiles, branches, emailById, meId }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<UserRole>("staff");
  const [branchId, setBranchId] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);

  const branchName = (id: string | null) =>
    id ? branches.find((b) => b.id === id)?.name ?? "—" : "전체(관리자)";

  function submit() {
    setError(null);
    setOk(false);
    startTransition(async () => {
      const res = await createStaff({
        email,
        password,
        name,
        role,
        branchId: role === "staff" ? branchId : null,
      });
      if (res.error) {
        setError(res.error);
        return;
      }
      setEmail("");
      setPassword("");
      setName("");
      setRole("staff");
      setBranchId("");
      setOk(true);
      router.refresh();
    });
  }

  function remove(id: string) {
    if (!confirm("이 직원 계정을 삭제할까요? (로그인 계정도 함께 삭제됩니다)")) return;
    startTransition(async () => {
      const res = await deleteStaff(id);
      if (res.error) alert("삭제 실패: " + res.error);
      else router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      {/* 직원 추가 */}
      <section className="card p-4">
        <h2 className="mb-2 text-sm font-medium text-ink/80">새 직원 추가</h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            className={inputCls}
            placeholder="이메일*"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          <input
            className={inputCls}
            placeholder="비밀번호* (6자 이상)"
            type="text"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          <input
            className={inputCls}
            placeholder="이름*"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <select
            className={inputCls}
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
          >
            <option value="staff">직원</option>
            <option value="admin">관리자</option>
          </select>
          {role === "staff" && (
            <select
              className={`${inputCls} sm:col-span-2`}
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
            >
              <option value="">소속 지점 선택*</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
        </div>
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        {ok && <p className="mt-2 text-sm text-green-700">직원 계정이 생성되었습니다.</p>}
        <button
          onClick={submit}
          disabled={pending}
          className="btn-primary mt-2"
        >
          {pending ? "처리 중…" : "직원 추가"}
        </button>
        <p className="mt-2 text-xs text-muted">
          비밀번호는 생성 후 직원에게 전달하세요. 직원은 매출 금액을 조회할 수 없습니다.
        </p>
      </section>

      {/* 직원 목록 */}
      <section className="space-y-2">
        {profiles.map((p) => (
          <div
            key={p.id}
            className="flex items-center justify-between card p-4"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-medium text-ink">{p.name}</span>
                <span
                  className={`badge ${
                    p.role === "admin" ? "bg-ink text-white" : "bg-accent-soft text-accent"
                  }`}
                >
                  {p.role === "admin" ? "관리자" : "직원"}
                </span>
              </div>
              <div className="mt-0.5 truncate text-xs text-muted">
                {emailById[p.id] || "이메일 -"} · {branchName(p.branch_id)}
              </div>
            </div>
            {p.id !== meId && (
              <button
                onClick={() => remove(p.id)}
                disabled={pending}
                className="text-xs text-danger hover:brightness-90 disabled:opacity-50"
              >
                삭제
              </button>
            )}
          </div>
        ))}
      </section>
    </div>
  );
}
