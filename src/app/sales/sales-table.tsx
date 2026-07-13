"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { formatWon } from "@/lib/format";
import { PAYMENT_METHOD_LABEL, type Sale } from "@/lib/types";

type Props = {
  rows: Sale[];
  branchNames: Record<string, string>;
  staffNames: Record<string, string>;
};

export default function SalesTable({ rows, branchNames, staffNames }: Props) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);

  async function remove(id: string) {
    if (!confirm("이 매출 기록을 삭제할까요?")) return;
    setBusyId(id);
    const supabase = createClient();
    const { error } = await supabase.from("sales").delete().eq("id", id);
    setBusyId(null);
    if (error) {
      alert("삭제 실패: " + error.message);
      return;
    }
    router.refresh();
  }

  if (rows.length === 0) {
    return (
      <p className="rounded-lg border border-dashed border-line p-8 text-center text-sm text-muted">
        해당 조건의 매출이 없습니다.
      </p>
    );
  }

  return (
    <div className="card overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs text-muted">
            <th className="px-3 py-2">날짜</th>
            <th className="px-3 py-2">수업시간</th>
            <th className="px-3 py-2">지점</th>
            <th className="px-3 py-2 text-right">금액</th>
            <th className="px-3 py-2">결제</th>
            <th className="px-3 py-2">담당</th>
            <th className="px-3 py-2"></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-b border-line last:border-0">
              <td className="whitespace-nowrap px-3 py-2 text-muted">{r.sold_at}</td>
              <td className="whitespace-nowrap px-3 py-2 text-muted">
                {r.class_time ? r.class_time.slice(0, 5) : "—"}
                {r.memo && <span className="block text-xs text-muted">{r.memo}</span>}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-muted">
                {branchNames[r.branch_id] ?? "—"}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-right font-medium text-ink">
                {formatWon(r.amount + r.custom_order_amount + r.reservation_amount + r.as_amount)}
                {(r.custom_order_amount > 0 || r.reservation_amount > 0 || r.as_amount > 0) && (
                  <span className="block text-xs font-normal text-muted">
                    {[
                      r.custom_order_amount > 0 ? `제작 ${formatWon(r.custom_order_amount)}` : null,
                      r.reservation_amount > 0 ? `예약 ${formatWon(r.reservation_amount)}` : null,
                      r.as_amount > 0 ? `A/S ${formatWon(r.as_amount)}` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                    {" 포함"}
                  </span>
                )}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-muted">
                {PAYMENT_METHOD_LABEL[r.payment_method]}
              </td>
              <td className="whitespace-nowrap px-3 py-2 text-muted">
                {staffNames[r.staff_id] ?? "—"}
              </td>
              <td className="px-3 py-2 text-right">
                <button
                  onClick={() => remove(r.id)}
                  disabled={busyId === r.id}
                  className="text-xs text-red-500 hover:text-red-700 disabled:opacity-50"
                >
                  삭제
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
