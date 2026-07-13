"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { formatWon } from "@/lib/format";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/lib/types";

type MySale = {
  id: string;
  sold_at: string;
  class_time: string | null;
  payment_method: PaymentMethod;
  memo: string | null;
  amount: number;
  custom_order_amount: number;
  reservation_amount: number;
  as_amount: number;
  created_at: string;
};

function saleTotal(r: MySale): number {
  return r.amount + r.custom_order_amount + r.reservation_amount + r.as_amount;
}

type StockUsed = {
  sale_id: string;
  item_name: string;
  ring_size: string | null;
  material: string | null;
  qty: number;
};

// 수업 시간대 슬롯 (판매 등록과 동일)
const CLASS_TIME_SLOTS = [
  "11:00", "12:00", "13:30", "14:30", "15:30", "16:30",
  "17:30", "18:30", "19:30", "20:30", "21:30",
].map((value) => {
  const [h, m] = value.split(":").map(Number);
  const ampm = h < 12 ? "오전" : "오후";
  const dh = h % 12 === 0 ? 12 : h % 12;
  return { value, label: `${ampm} ${dh}:${String(m).padStart(2, "0")}` };
});

function timeLabel(t: string | null): string {
  if (!t) return "시간 미지정";
  const [h, m] = t.split(":").map(Number);
  const ampm = h < 12 ? "오전" : "오후";
  const dh = h % 12 === 0 ? 12 : h % 12;
  return `${ampm} ${dh}:${String(m).padStart(2, "0")}`;
}

function todayStr() {
  const d = new Date();
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

function withCommas(v: string): string {
  const digits = v.replace(/[^\d]/g, "");
  return digits === "" ? "" : Number(digits).toLocaleString("ko-KR");
}

export default function MineClient() {
  const [from, setFrom] = useState(todayStr());
  const [to, setTo] = useState(todayStr());
  const [rows, setRows] = useState<MySale[]>([]);
  const [stockBySale, setStockBySale] = useState<Record<string, StockUsed[]>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const [salesRes, stockRes] = await Promise.all([
      supabase.rpc("my_sales", { p_from: from, p_to: to }),
      supabase.rpc("my_sales_stock", { p_from: from, p_to: to }),
    ]);
    setLoading(false);
    if (salesRes.error) return setError(salesRes.error.message);
    setRows((salesRes.data as MySale[]) ?? []);

    const map: Record<string, StockUsed[]> = {};
    for (const s of (stockRes.data as StockUsed[]) ?? []) {
      (map[s.sale_id] ??= []).push(s);
    }
    setStockBySale(map);
  }, [from, to]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-4">
      {/* 기간 */}
      <div className="card flex flex-wrap items-end gap-3 p-4">
        <label className="text-sm text-muted">
          시작일
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="input mt-1 py-2" />
        </label>
        <label className="text-sm text-muted">
          종료일
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="input mt-1 py-2" />
        </label>
        <button onClick={load} className="btn-ghost px-4 py-2">새로고침</button>
      </div>

      {error && <p className="text-sm text-danger">{error}</p>}

      <section className="space-y-2">
        <h2 className="text-sm font-medium text-muted">
          {loading ? "불러오는 중…" : `내 등록 (${rows.length}건)`}
        </h2>
        {!loading && rows.length === 0 && (
          <p className="rounded-lg border border-dashed border-line p-8 text-center text-sm text-muted">
            이 기간에 등록한 판매가 없습니다.
          </p>
        )}
        {rows.map((r) => (
          <MyRow key={r.id} row={r} stock={stockBySale[r.id] ?? []} onDone={load} />
        ))}
      </section>

      <p className="text-xs text-muted">※ 본인이 등록한 판매만 표시됩니다.</p>
    </div>
  );
}

function MyRow({ row, stock, onDone }: { row: MySale; stock: StockUsed[]; onDone: () => void }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const initAmount = (n: number) => (n ? withCommas(String(n)) : "");

  const [soldAt, setSoldAt] = useState(row.sold_at);
  const [classTime, setClassTime] = useState(row.class_time ? row.class_time.slice(0, 5) : "");
  const [payment, setPayment] = useState<PaymentMethod>(row.payment_method);
  const [memo, setMemo] = useState(row.memo ?? "");
  const [amount, setAmount] = useState(initAmount(row.amount));
  const [customOrder, setCustomOrder] = useState(initAmount(row.custom_order_amount));
  const [reservation, setReservation] = useState(initAmount(row.reservation_amount));
  const [asFee, setAsFee] = useState(initAmount(row.as_amount));

  function resetEdit() {
    setSoldAt(row.sold_at);
    setClassTime(row.class_time ? row.class_time.slice(0, 5) : "");
    setPayment(row.payment_method);
    setMemo(row.memo ?? "");
    setAmount(initAmount(row.amount));
    setCustomOrder(initAmount(row.custom_order_amount));
    setReservation(initAmount(row.reservation_amount));
    setAsFee(initAmount(row.as_amount));
    setError(null);
    setEditing(false);
  }

  const toNum = (v: string): number => {
    const d = v.replace(/[^\d]/g, "");
    return d === "" ? 0 : parseInt(d, 10);
  };

  async function save() {
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.rpc("update_my_sale", {
      p_sale_id: row.id,
      p_sold_at: soldAt,
      p_class_time: classTime || null,
      p_payment_method: payment,
      p_memo: memo.trim() || null,
      p_amount: toNum(amount),
      p_custom_order_amount: toNum(customOrder),
      p_reservation_amount: toNum(reservation),
      p_as_amount: toNum(asFee),
    });
    setBusy(false);
    if (error) return setError(error.message);
    setEditing(false);
    onDone();
  }

  async function remove() {
    if (!confirm("이 판매 기록을 삭제할까요?")) return;
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.rpc("delete_my_sale", { p_sale_id: row.id });
    setBusy(false);
    if (error) return alert("삭제 실패: " + error.message);
    onDone();
  }

  const amountCls = "input mt-1";

  if (editing) {
    return (
      <div className="card space-y-3 p-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="text-sm text-ink/80">
            판매일
            <input type="date" value={soldAt} onChange={(e) => setSoldAt(e.target.value)} className="input mt-1" />
          </label>
          <label className="text-sm text-ink/80">
            수업 시간대
            <select value={classTime} onChange={(e) => setClassTime(e.target.value)} className="input mt-1">
              <option value="">시간 선택</option>
              {CLASS_TIME_SLOTS.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          </label>
        </div>
        <label className="block text-sm text-ink/80">
          결제수단
          <select value={payment} onChange={(e) => setPayment(e.target.value as PaymentMethod)} className="input mt-1">
            {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((k) => (
              <option key={k} value={k}>{PAYMENT_METHOD_LABEL[k]}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm text-ink/80">
          메모
          <textarea value={memo} onChange={(e) => setMemo(e.target.value)} rows={2} className="input mt-1" />
        </label>

        {/* 금액 (등록 시 입력값이 채워져 있음, 수정 가능) */}
        <div className="rounded-lg bg-bg p-3">
          <p className="mb-2 text-xs text-muted">금액 (₩) — 비워두면 0으로 처리</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <label className="text-xs text-muted">
              클래스 비용
              <input inputMode="numeric" value={amount} onChange={(e) => setAmount(withCommas(e.target.value))} className={amountCls} />
            </label>
            <label className="text-xs text-muted">
              주문 제작 비용
              <input inputMode="numeric" value={customOrder} onChange={(e) => setCustomOrder(withCommas(e.target.value))} className={amountCls} />
            </label>
            <label className="text-xs text-muted">
              예약 신청 비용
              <input inputMode="numeric" value={reservation} onChange={(e) => setReservation(withCommas(e.target.value))} className={amountCls} />
            </label>
            <label className="text-xs text-muted">
              A/S 비용
              <input inputMode="numeric" value={asFee} onChange={(e) => setAsFee(withCommas(e.target.value))} className={amountCls} />
            </label>
          </div>
        </div>

        {error && <p className="text-sm text-danger">{error}</p>}
        <div className="flex gap-2">
          <button onClick={save} disabled={busy} className="btn-primary px-4 py-1.5">
            {busy ? "저장 중…" : "저장"}
          </button>
          <button onClick={resetEdit} disabled={busy} className="btn-ghost px-4 py-1.5">취소</button>
        </div>
      </div>
    );
  }

  return (
    <div className="card flex items-center justify-between gap-3 p-4">
      <div className="min-w-0">
        <div className="font-medium text-ink">
          {row.sold_at} · {timeLabel(row.class_time)}
        </div>
        <div className="mt-0.5 truncate text-xs text-muted">
          {PAYMENT_METHOD_LABEL[row.payment_method]} · {formatWon(saleTotal(row))}
          {row.memo ? ` · ${row.memo}` : ""}
        </div>
        {stock.length > 0 && (
          <div className="mt-1 text-xs text-accent">
            사용 재고:{" "}
            {stock
              .map((s) => `${s.item_name}${s.ring_size ? ` ${s.ring_size}` : ""} ×${s.qty}`)
              .join(", ")}
          </div>
        )}
      </div>
      <div className="flex shrink-0 gap-2">
        <button onClick={() => setEditing(true)} className="btn-ghost px-3 py-1.5">수정</button>
        <button onClick={remove} disabled={busy} className="text-xs text-danger hover:brightness-90 disabled:opacity-50">
          삭제
        </button>
      </div>
    </div>
  );
}
