"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Branch, InventoryItem, StockChange } from "@/lib/types";

type Props = {
  isAdmin: boolean;
  items: InventoryItem[];
  branches: Branch[];
};

const inputCls =
  "input";

type SortKey = "name" | "qtyAsc" | "qtyDesc" | "low";

// 사이즈 문자열("12-13호")에서 앞 숫자 추출해 자연 정렬
function sizeNum(s: string | null): number {
  if (!s) return Number.MAX_SAFE_INTEGER;
  const m = s.match(/\d+/);
  return m ? parseInt(m[0], 10) : Number.MAX_SAFE_INTEGER;
}
function byName(a: InventoryItem, b: InventoryItem): number {
  return (
    a.item_name.localeCompare(b.item_name, "ko") ||
    sizeNum(a.ring_size) - sizeNum(b.ring_size)
  );
}
function sortItems(items: InventoryItem[], key: SortKey): InventoryItem[] {
  const arr = [...items];
  switch (key) {
    case "qtyAsc":
      return arr.sort((a, b) => a.quantity - b.quantity || byName(a, b));
    case "qtyDesc":
      return arr.sort((a, b) => b.quantity - a.quantity || byName(a, b));
    case "low":
      return arr.sort((a, b) => {
        const la = a.quantity <= a.low_stock_threshold ? 0 : 1;
        const lb = b.quantity <= b.low_stock_threshold ? 0 : 1;
        return la - lb || a.quantity - b.quantity || byName(a, b);
      });
    default:
      return arr.sort(byName);
  }
}

export default function InventoryClient({ isAdmin, items, branches }: Props) {
  const router = useRouter();
  const [branchFilter, setBranchFilter] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("name");

  const branchName = useMemo(() => {
    const m = new Map(branches.map((b) => [b.id, b.name]));
    return (id: string) => m.get(id) ?? "—";
  }, [branches]);

  // 관리자는 지점 필터 적용, 직원은 원래 자기 지점만 옴 → 이후 정렬
  const shown = useMemo(() => {
    const filtered =
      isAdmin && branchFilter ? items.filter((i) => i.branch_id === branchFilter) : items;
    return sortItems(filtered, sortKey);
  }, [isAdmin, branchFilter, items, sortKey]);

  return (
    <div className="space-y-6">
      <AddItem isAdmin={isAdmin} branches={branches} onDone={() => router.refresh()} />

      {/* 지점 필터 (관리자 전용) */}
      {isAdmin && (
        <div>
          <label className="mb-1 block text-sm font-medium text-ink/80">지점</label>
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="input"
          >
            <option value="">전체 지점</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </div>
      )}

      <section className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-muted">재고 목록 ({shown.length})</h2>
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs text-ink outline-none focus:border-accent"
            aria-label="정렬"
          >
            <option value="name">품목명순</option>
            <option value="qtyAsc">재고 적은 순</option>
            <option value="qtyDesc">재고 많은 순</option>
            <option value="low">소진 임박 우선</option>
          </select>
        </div>
        {shown.length === 0 && (
          <p className="rounded-lg border border-dashed border-line p-6 text-center text-sm text-muted">
            {isAdmin && branchFilter ? "이 지점에 등록된 재고가 없습니다." : "등록된 재고가 없습니다. 위에서 추가하세요."}
          </p>
        )}
        {shown.map((item) => (
          <Row
            key={item.id}
            item={item}
            isAdmin={isAdmin}
            branchName={branchName(item.branch_id)}
            onDone={() => router.refresh()}
          />
        ))}
      </section>
    </div>
  );
}

function Row({
  item,
  isAdmin,
  branchName,
  onDone,
}: {
  item: InventoryItem;
  isAdmin: boolean;
  branchName: string;
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<StockChange>("in");
  const [qty, setQty] = useState("1");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 정보 수정용 상태
  const [editing, setEditing] = useState(false);
  const [eName, setEName] = useState(item.item_name);
  const [eSize, setESize] = useState(item.ring_size ?? "");
  const [eMaterial, setEMaterial] = useState(item.material ?? "");
  const [eThreshold, setEThreshold] = useState(String(item.low_stock_threshold));
  const [eNote, setENote] = useState(item.note ?? "");

  const low = item.quantity <= item.low_stock_threshold;

  async function saveInfo() {
    setError(null);
    if (!eName.trim()) return setError("품목명을 입력하세요.");
    const t = parseInt(eThreshold, 10);
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase
      .from("inventory")
      .update({
        item_name: eName.trim(),
        ring_size: eSize.trim() || null,
        material: eMaterial.trim() || null,
        low_stock_threshold: isNaN(t) || t < 0 ? item.low_stock_threshold : t,
        note: eNote.trim() || null,
      })
      .eq("id", item.id);
    setBusy(false);
    if (error) return setError(error.message);
    setEditing(false);
    onDone();
  }

  async function apply() {
    setError(null);
    const n = parseInt(qty, 10);
    if (isNaN(n) || n < 0) return setError("수량을 올바르게 입력하세요.");
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.rpc("adjust_stock", {
      p_inventory_id: item.id,
      p_change_type: type,
      p_quantity: n,
      p_reason: reason.trim() || null,
    });
    setBusy(false);
    if (error) return setError(error.message);
    setOpen(false);
    setQty("1");
    setReason("");
    onDone();
  }

  async function removeItem() {
    if (!confirm(`'${item.item_name}' 재고 항목을 삭제할까요? (변동 이력도 함께 삭제됩니다)`)) return;
    setError(null);
    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.from("inventory").delete().eq("id", item.id);
    setBusy(false);
    if (error) return setError(error.message);
    onDone();
  }

  return (
    <div className="card p-4">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="truncate font-medium text-ink">{item.item_name}</span>
            {low && (
              <span className="badge bg-amber-100 text-amber-700">
                소진 임박
              </span>
            )}
          </div>
          <div className="mt-0.5 text-xs text-muted">
            {isAdmin && <span>{branchName} · </span>}
            {item.ring_size || "사이즈 -"} · {item.material || "재질 -"}
            {item.note ? ` · ${item.note}` : ""}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="text-right">
            <div className={`text-lg font-semibold ${low ? "text-amber-600" : "text-ink"}`}>
              {item.quantity}
            </div>
            <div className="text-[10px] text-muted">기준 {item.low_stock_threshold}</div>
          </div>
          <button
            onClick={() => {
              setEditing((v) => !v);
              setOpen(false);
            }}
            className="btn-ghost px-3 py-1.5"
          >
            수정
          </button>
          <button
            onClick={() => {
              setOpen((v) => !v);
              setEditing(false);
            }}
            className="btn-ghost px-3 py-1.5"
          >
            조정
          </button>
        </div>
      </div>

      {editing && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <input
            className={inputCls}
            placeholder="품목명*"
            value={eName}
            onChange={(e) => setEName(e.target.value)}
          />
          <div className="flex flex-wrap gap-2">
            <input
              className={`${inputCls} min-w-[7rem] flex-1`}
              placeholder="사이즈 (예: 13호)"
              value={eSize}
              onChange={(e) => setESize(e.target.value)}
            />
            <input
              className={`${inputCls} min-w-[7rem] flex-1`}
              placeholder="재질 (예: 은, 14k)"
              value={eMaterial}
              onChange={(e) => setEMaterial(e.target.value)}
            />
          </div>
          <input
            className={inputCls}
            placeholder="비고 (선택)"
            value={eNote}
            onChange={(e) => setENote(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm text-muted">
            소진임박 기준
            <input
              type="number"
              min={0}
              className={`${inputCls} w-24`}
              value={eThreshold}
              onChange={(e) => setEThreshold(e.target.value)}
            />
          </label>
          {error && <p className="text-sm text-danger">{error}</p>}
          <div className="flex gap-2">
            <button onClick={saveInfo} disabled={busy} className="btn-primary px-4 py-1.5">
              {busy ? "저장 중…" : "저장"}
            </button>
            <button
              onClick={() => {
                setEName(item.item_name);
                setESize(item.ring_size ?? "");
                setEMaterial(item.material ?? "");
                setEThreshold(String(item.low_stock_threshold));
                setENote(item.note ?? "");
                setError(null);
                setEditing(false);
              }}
              disabled={busy}
              className="btn-ghost px-4 py-1.5"
            >
              취소
            </button>
          </div>
        </div>
      )}

      {open && (
        <div className="mt-3 space-y-2 border-t border-line pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={type}
              onChange={(e) => setType(e.target.value as StockChange)}
              className={inputCls}
            >
              <option value="in">입고 (+)</option>
              <option value="out">출고 (−)</option>
              <option value="adjust">실사조정 (목표수량)</option>
            </select>
            <input
              type="number"
              min={0}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className={`${inputCls} w-24`}
              placeholder={type === "adjust" ? "목표 수량" : "수량"}
            />
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className={`${inputCls} min-w-[8rem] flex-1`}
              placeholder="사유 (선택)"
            />
            <button
              onClick={apply}
              disabled={busy}
              className="btn-primary"
            >
              {busy ? "적용 중…" : "적용"}
            </button>
          </div>
          <div className="flex justify-end">
            <button
              onClick={removeItem}
              disabled={busy}
              className="text-xs text-danger hover:brightness-90 disabled:opacity-50"
            >
              이 재고 항목 삭제
            </button>
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      )}
    </div>
  );
}

function AddItem({
  isAdmin,
  branches,
  onDone,
}: {
  isAdmin: boolean;
  branches: Branch[];
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [branchId, setBranchId] = useState("");
  const [name, setName] = useState("");
  const [size, setSize] = useState("");
  const [material, setMaterial] = useState("");
  const [qty, setQty] = useState("0");
  const [threshold, setThreshold] = useState("2");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // 직원은 지점이 하나(자기 지점)뿐 — branches 에 그 지점만 옴
  const effectiveBranch = isAdmin ? branchId : branches[0]?.id ?? "";

  async function submit() {
    setError(null);
    if (!effectiveBranch) return setError("지점을 선택하세요.");
    if (!name.trim()) return setError("품목명을 입력하세요.");
    const q = parseInt(qty, 10);
    const t = parseInt(threshold, 10);
    if (isNaN(q) || q < 0) return setError("수량을 올바르게 입력하세요.");

    setBusy(true);
    const supabase = createClient();
    const { error } = await supabase.from("inventory").insert({
      branch_id: effectiveBranch,
      item_name: name.trim(),
      ring_size: size.trim() || null,
      material: material.trim() || null,
      quantity: q,
      low_stock_threshold: isNaN(t) ? 2 : t,
    });
    setBusy(false);
    if (error) return setError(error.message);
    setName("");
    setSize("");
    setMaterial("");
    setQty("0");
    setThreshold("2");
    setOpen(false);
    onDone();
  }

  return (
    <section className="card p-4">
      <button
        onClick={() => setOpen((v) => !v)}
        className="text-sm font-medium text-ink"
      >
        {open ? "− 새 재고 추가 닫기" : "+ 새 재고 추가"}
      </button>

      {open && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {isAdmin && (
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className={`${inputCls} sm:col-span-2`}
            >
              <option value="">지점 선택</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          )}
          <input
            className={`${inputCls} sm:col-span-2`}
            placeholder="품목명 (예: 심플 라인 반지)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className={inputCls}
            placeholder="사이즈 (예: 13호)"
            value={size}
            onChange={(e) => setSize(e.target.value)}
          />
          <input
            className={inputCls}
            placeholder="재질 (예: 은, 14k)"
            value={material}
            onChange={(e) => setMaterial(e.target.value)}
          />
          <label className="flex items-center gap-2 text-sm text-muted">
            초기수량
            <input
              type="number"
              min={0}
              className={`${inputCls} w-24`}
              value={qty}
              onChange={(e) => setQty(e.target.value)}
            />
          </label>
          <label className="flex items-center gap-2 text-sm text-muted">
            소진임박 기준
            <input
              type="number"
              min={0}
              className={`${inputCls} w-24`}
              value={threshold}
              onChange={(e) => setThreshold(e.target.value)}
            />
          </label>
          {error && <p className="text-sm text-danger sm:col-span-2">{error}</p>}
          <button
            onClick={submit}
            disabled={busy}
            className="btn-primary sm:col-span-2"
          >
            {busy ? "추가 중…" : "재고 추가"}
          </button>
        </div>
      )}
    </section>
  );
}
