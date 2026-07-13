"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import {
  PAYMENT_METHOD_LABEL,
  type Branch,
  type InventoryItem,
  type PaymentMethod,
} from "@/lib/types";

function todayStr() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

// 수업 시간대 슬롯 (고정 목록)
const CLASS_TIME_SLOTS: { value: string; label: string }[] = [
  "11:00",
  "12:00",
  "13:30",
  "14:30",
  "15:30",
  "16:30",
  "17:30",
  "18:30",
  "19:30",
  "20:30",
  "21:30",
].map((value) => {
  const [h, m] = value.split(":").map(Number);
  const ampm = h < 12 ? "오전" : "오후";
  const dh = h % 12 === 0 ? 12 : h % 12;
  return { value, label: `${ampm} ${dh}:${String(m).padStart(2, "0")}` };
});

// 숫자 입력에 천 단위 콤마 표시 / 콤마 제거 후 정수 파싱
function withCommas(v: string): string {
  const digits = v.replace(/[^\d]/g, "");
  return digits === "" ? "" : Number(digits).toLocaleString("ko-KR");
}
function parseAmount(v: string): number {
  const digits = v.replace(/[^\d]/g, "");
  return digits === "" ? 0 : parseInt(digits, 10);
}

type StockLine = { inventoryId: string; qty: string };

type Props = {
  isAdmin: boolean;
  branchName: string | null;
  branches: Branch[];
  inventory: InventoryItem[];
};

export default function SaleForm({ isAdmin, branchName, branches, inventory }: Props) {
  const [branchId, setBranchId] = useState<string>("");
  const [soldAt, setSoldAt] = useState<string>(todayStr());
  const [classTime, setClassTime] = useState<string>("");
  const [amount, setAmount] = useState("");
  const [customOrder, setCustomOrder] = useState("");
  const [reservation, setReservation] = useState("");
  const [asFee, setAsFee] = useState("");
  const [payment, setPayment] = useState<PaymentMethod>("card");
  const [useStock, setUseStock] = useState(false);
  const [stockLines, setStockLines] = useState<StockLine[]>([{ inventoryId: "", qty: "1" }]);
  const [memo, setMemo] = useState("");

  const [loading, setLoading] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 관리자는 선택한 지점의 재고만, 직원은 (자기 지점)전체
  const stockOptions = useMemo(() => {
    if (!isAdmin) return inventory;
    if (!branchId) return [];
    return inventory.filter((i) => i.branch_id === branchId);
  }, [isAdmin, inventory, branchId]);

  function updateLine(i: number, patch: Partial<StockLine>) {
    setStockLines((lines) => lines.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  }
  function addLine() {
    setStockLines((lines) => [...lines, { inventoryId: "", qty: "1" }]);
  }
  function removeLine(i: number) {
    setStockLines((lines) => (lines.length <= 1 ? lines : lines.filter((_, idx) => idx !== i)));
  }

  function resetForm() {
    setClassTime("");
    setAmount("");
    setCustomOrder("");
    setReservation("");
    setAsFee("");
    setUseStock(false);
    setStockLines([{ inventoryId: "", qty: "1" }]);
    setMemo("");
    // 지점/날짜/결제수단은 연속 입력 편의를 위해 유지
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDone(false);

    if (isAdmin && !branchId) return setError("지점을 선택하세요.");

    const amt = parseAmount(amount);
    const custom = parseAmount(customOrder);
    const reserve = parseAmount(reservation);
    const asAmt = parseAmount(asFee);

    let stockItems: { inventory_id: string; qty: number }[] = [];
    if (useStock) {
      stockItems = stockLines
        .map((l) => ({ inventory_id: l.inventoryId, qty: parseInt(l.qty, 10) }))
        .filter((l) => l.inventory_id && !isNaN(l.qty) && l.qty >= 1);
      if (stockItems.length === 0) return setError("차감할 재고 항목과 수량을 입력하세요.");
    }

    setLoading(true);
    const supabase = createClient();
    const { error } = await supabase.rpc("create_sale", {
      p_amount: amt,
      p_payment_method: payment,
      p_sold_at: soldAt,
      p_class_time: classTime || null,
      p_memo: memo.trim() || null,
      p_branch_id: isAdmin ? branchId : null,
      p_custom_order_amount: custom,
      p_reservation_amount: reserve,
      p_as_amount: asAmt,
      p_stock_items: stockItems,
    });
    setLoading(false);

    if (error) return setError(error.message || "등록에 실패했습니다.");
    setDone(true);
    resetForm();
  }

  const inputCls = "input mt-1";

  return (
    <form onSubmit={handleSubmit} className="card space-y-4 p-5">
      {/* 지점 */}
      {isAdmin ? (
        <div>
          <label className="block text-sm font-medium text-ink/80">지점</label>
          <select
            value={branchId}
            onChange={(e) => {
              setBranchId(e.target.value);
              setStockLines([{ inventoryId: "", qty: "1" }]);
            }}
            className={inputCls}
          >
            <option value="">지점 선택</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      ) : (
        <p className="text-sm text-muted">지점: {branchName ?? "미배정"}</p>
      )}

      {/* 판매일 / 수업 시간대 */}
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium text-ink/80">판매일</label>
          <input type="date" value={soldAt} onChange={(e) => setSoldAt(e.target.value)} className={inputCls} />
        </div>
        <div>
          <label className="block text-sm font-medium text-ink/80">수업 시간대</label>
          <select value={classTime} onChange={(e) => setClassTime(e.target.value)} className={inputCls}>
            <option value="">시간 선택</option>
            {CLASS_TIME_SLOTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 클래스 비용 */}
      <div>
        <label className="block text-sm font-medium text-ink/80">클래스 비용 (₩)</label>
        <input
          type="text"
          inputMode="numeric"
          value={amount}
          onChange={(e) => setAmount(withCommas(e.target.value))}
          className={inputCls}
        />
      </div>

      {/* 주문 제작 비용 */}
      <div>
        <label className="block text-sm font-medium text-ink/80">주문 제작 비용 (₩)</label>
        <input
          type="text"
          inputMode="numeric"
          value={customOrder}
          onChange={(e) => setCustomOrder(withCommas(e.target.value))}
          className={inputCls}
        />
      </div>

      {/* 예약 신청 비용 */}
      <div>
        <label className="block text-sm font-medium text-ink/80">예약 신청 비용 (₩)</label>
        <input
          type="text"
          inputMode="numeric"
          value={reservation}
          onChange={(e) => setReservation(withCommas(e.target.value))}
          className={inputCls}
        />
      </div>

      {/* A/S 비용 */}
      <div>
        <label className="block text-sm font-medium text-ink/80">A/S 비용 (₩)</label>
        <input
          type="text"
          inputMode="numeric"
          value={asFee}
          onChange={(e) => setAsFee(withCommas(e.target.value))}
          className={inputCls}
        />
      </div>

      {/* 결제수단 */}
      <div>
        <label className="block text-sm font-medium text-ink/80">결제수단</label>
        <select value={payment} onChange={(e) => setPayment(e.target.value as PaymentMethod)} className={inputCls}>
          {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((k) => (
            <option key={k} value={k}>
              {PAYMENT_METHOD_LABEL[k]}
            </option>
          ))}
        </select>
      </div>

      {/* 재고 차감 (토글 + 여러 항목) */}
      <div className="rounded-lg bg-bg p-3">
        <label className="flex items-center gap-2 text-sm font-medium text-ink/80">
          <input
            type="checkbox"
            checked={useStock}
            onChange={(e) => {
              setUseStock(e.target.checked);
              if (e.target.checked) setStockLines([{ inventoryId: "", qty: "1" }]);
            }}
          />
          당일 수령 — 완성 반지 재고에서 차감
        </label>

        {useStock && (
          <div className="mt-2 space-y-2">
            {isAdmin && !branchId && (
              <p className="text-xs text-accent">먼저 위에서 지점을 선택하세요.</p>
            )}
            {stockLines.map((line, i) => (
              <div key={i} className="flex items-center gap-2">
                <select
                  value={line.inventoryId}
                  onChange={(e) => updateLine(i, { inventoryId: e.target.value })}
                  className="input min-w-0 flex-1"
                >
                  <option value="">반지 종류 선택</option>
                  {stockOptions.map((it) => (
                    <option key={it.id} value={it.id} disabled={it.quantity <= 0}>
                      {it.item_name}
                      {it.ring_size ? ` · ${it.ring_size}` : ""}
                      {it.material ? ` · ${it.material}` : ""} (재고 {it.quantity})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={line.qty}
                  onChange={(e) => updateLine(i, { qty: e.target.value })}
                  className="input w-16 px-2"
                  aria-label="수량"
                  title="수량"
                />
                <button
                  type="button"
                  onClick={() => removeLine(i)}
                  disabled={stockLines.length <= 1}
                  className="px-1 text-muted hover:text-danger disabled:opacity-30"
                  aria-label="행 삭제"
                >
                  ✕
                </button>
              </div>
            ))}
            <button
              type="button"
              onClick={addLine}
              className="text-sm font-medium text-accent hover:brightness-90"
            >
              + 반지 종류 추가
            </button>
          </div>
        )}
      </div>

      {/* 메모 */}
      <div>
        <label className="block text-sm font-medium text-ink/80">메모 (선택)</label>
        <textarea value={memo} onChange={(e) => setMemo(e.target.value)} rows={2} className={inputCls} />
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}
      {done && (
        <div className="flex items-center justify-between gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          <span>등록되었습니다. 계속 입력할 수 있습니다.</span>
          <Link href="/sales/mine" className="shrink-0 font-medium underline">
            내 판매 내역
          </Link>
        </div>
      )}

      <button
        type="submit"
        disabled={loading}
        className="btn-primary w-full py-3"
      >
        {loading ? "등록 중…" : "판매 등록"}
      </button>
    </form>
  );
}
