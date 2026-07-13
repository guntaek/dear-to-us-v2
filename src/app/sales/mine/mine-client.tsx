"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { PAYMENT_METHOD_LABEL, type PaymentMethod } from "@/lib/types";

type MySale = {
  id: string;
  sold_at: string;
  class_time: string | null;
  payment_method: PaymentMethod;
  memo: string | null;
  created_at: string;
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("my_sales", { p_from: from, p_to: to });
    setLoading(false);
    if (error) return setError(error.message);
    setRows((data as MySale[]) ?? []);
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
          <MyRow key={r.id} row={r} onDone={load} />
        ))}
      </section>

      <p className="text-xs text-muted">※ 매출 금액은 보안상 표시되지 않습니다.</p>
    </div>
  );
}

function MyRow({ row, onDone }: { row: MySale; onDone: () => void }) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [soldAt, setSoldAt] = useState(row.sold_at);
  const [classTime, setClassTime] = useState(row.class_time ? row.class_time.slice(0, 5) : "");
  const [payment, setPayment] = useState<PaymentMethod>(row.payment_method);
  const [memo, setMemo] = useState(row.memo ?? "");
  const [amount, setAmount] = useState("");
  const [customOrder, setCustomOrder] = useState("");
  const [reservation, setReservation] = useState("");
  const [asFee, setAsFee] = useState("");

  function resetEdit() {
    setSoldAt(row.sold_at);
    setClassTime(row.class_time ? row.class_time.slice(0, 5) : "");
    setPayment(row.payment_method);
    setMemo(row.memo ?? "");
    setAmount("");
    setCustomOrder("");
    setReservation("");
    setAsFee("");
    setError(null);
    setEditing(false);
  }

  const toNullableAmount = (v: string): number | null => {
    const d = v.replace(/[^\d]/g, "");
    return d === "" ? null : parseInt(d, 10);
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
      p_amount: toNullableAmount(amount),
      p_custom_order_amount: toNullableAmount(customOrder),
      p_reservation_amount: toNullableAmount(reservation),
      p_as_amount: toNullableAmount(asFee),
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

        {/* 금액 변경(선택) — 비워두면 기존 금액 유지, 화면엔 기존값 표시 안 함 */}
        <div className="rounded-lg bg-bg p-3">
          <p className="mb-1 text-xs text-muted">금액은 변경할 때만 입력하세요. 비워두면 그대로 유지됩니다.</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input inputMode="numeric" value={amount} onChange={(e) => setAmount(withCommas(e.target.value))} placeholder="클래스 비용" className={amountCls} />
            <input inputMode="numeric" value={customOrder} onChange={(e) => setCustomOrder(withCommas(e.target.value))} placeholder="주문 제작 비용" className={amountCls} />
            <input inputMode="numeric" value={reservation} onChange={(e) => setReservation(withCommas(e.target.value))} placeholder="예약 신청 비용" className={amountCls} />
            <input inputMode="numeric" value={asFee} onChange={(e) => setAsFee(withCommas(e.target.value))} placeholder="A/S 비용" className={amountCls} />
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
          {PAYMENT_METHOD_LABEL[row.payment_method]}
          {row.memo ? ` · ${row.memo}` : ""}
        </div>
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
