import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import PageHeader from "@/components/page-header";
import { formatWon, monthStartStr, todayStr } from "@/lib/format";
import {
  PAYMENT_METHOD_LABEL,
  type Branch,
  type PaymentMethod,
  type Profile,
  type Sale,
} from "@/lib/types";
import SalesTable from "./sales-table";

type SearchParams = Promise<{
  from?: string;
  to?: string;
  branch?: string;
  payment?: string;
}>;

export default async function SalesPage({ searchParams }: { searchParams: SearchParams }) {
  const me = await requireAdmin();
  if (!me) redirect("/");

  const sp = await searchParams;
  const from = sp.from || monthStartStr();
  const to = sp.to || todayStr();
  const branchFilter = sp.branch || "";
  const paymentFilter = (sp.payment || "") as PaymentMethod | "";

  const supabase = await createClient();

  let query = supabase
    .from("sales")
    .select("*")
    .gte("sold_at", from)
    .lte("sold_at", to)
    .order("sold_at", { ascending: false })
    .order("created_at", { ascending: false });

  if (branchFilter) query = query.eq("branch_id", branchFilter);
  if (paymentFilter) query = query.eq("payment_method", paymentFilter);

  const [{ data: sales }, { data: branches }, { data: profiles }] = await Promise.all([
    query,
    supabase.from("branches").select("*").order("name"),
    supabase.from("profiles").select("*"),
  ]);

  const rows = (sales as Sale[]) ?? [];
  const branchList = (branches as Branch[]) ?? [];
  const branchNames: Record<string, string> = Object.fromEntries(
    branchList.map((b) => [b.id, b.name]),
  );
  const staffNames: Record<string, string> = Object.fromEntries(
    ((profiles as Profile[]) ?? []).map((p) => [p.id, p.name]),
  );

  // 집계
  const saleTotal = (r: Sale) =>
    r.amount + r.custom_order_amount + r.reservation_amount + r.as_amount;
  const total = rows.reduce((s, r) => s + saleTotal(r), 0);
  const byPayment = rows.reduce<Record<string, number>>((acc, r) => {
    acc[r.payment_method] = (acc[r.payment_method] ?? 0) + saleTotal(r);
    return acc;
  }, {});

  return (
    <main className="mx-auto w-full max-w-4xl px-5 py-8">
      <PageHeader title="매출 내역" subtitle="기간·지점·결제수단별 조회" />

      {/* 필터 (GET) */}
      <form className="card mb-4 grid grid-cols-2 gap-3 p-4 sm:grid-cols-5 sm:items-end">
        <label className="text-sm text-muted">
          시작일
          <input type="date" name="from" defaultValue={from} className="input mt-1 py-2" />
        </label>
        <label className="text-sm text-muted">
          종료일
          <input type="date" name="to" defaultValue={to} className="input mt-1 py-2" />
        </label>
        <label className="text-sm text-muted">
          지점
          <select name="branch" defaultValue={branchFilter} className="input mt-1 py-2">
            <option value="">전체</option>
            {branchList.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </label>
        <label className="text-sm text-muted">
          결제수단
          <select name="payment" defaultValue={paymentFilter} className="input mt-1 py-2">
            <option value="">전체</option>
            {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[]).map((k) => (
              <option key={k} value={k}>{PAYMENT_METHOD_LABEL[k]}</option>
            ))}
          </select>
        </label>
        <button className="btn-primary col-span-2 sm:col-span-1">조회</button>
      </form>

      {/* 집계 */}
      <section className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="card p-4">
          <div className="text-xs text-muted">총매출</div>
          <div className="mt-1 text-lg font-semibold text-ink">{formatWon(total)}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-muted">건수</div>
          <div className="mt-1 text-lg font-semibold text-ink">{rows.length}건</div>
        </div>
        {(Object.keys(PAYMENT_METHOD_LABEL) as PaymentMethod[])
          .filter((k) => byPayment[k])
          .slice(0, 2)
          .map((k) => (
            <div key={k} className="card p-4">
              <div className="text-xs text-muted">{PAYMENT_METHOD_LABEL[k]}</div>
              <div className="mt-1 text-lg font-semibold text-ink">{formatWon(byPayment[k])}</div>
            </div>
          ))}
      </section>

      <SalesTable rows={rows} branchNames={branchNames} staffNames={staffNames} />
    </main>
  );
}
