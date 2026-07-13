import Link from "next/link";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import PageHeader from "@/components/page-header";
import { formatWon, monthStartStr, todayStr } from "@/lib/format";
import type { Branch, InventoryItem, Sale } from "@/lib/types";

export default async function DashboardPage() {
  const me = await requireAdmin();
  if (!me) redirect("/");

  const supabase = await createClient();
  const monthStart = monthStartStr();
  const today = todayStr();

  const [{ data: monthSales }, { data: branches }, { data: inventory }] = await Promise.all([
    supabase.from("sales").select("*").gte("sold_at", monthStart).lte("sold_at", today),
    supabase.from("branches").select("*").eq("is_active", true).order("name"),
    supabase.from("inventory").select("*"),
  ]);

  const sales = (monthSales as Sale[]) ?? [];
  const branchList = (branches as Branch[]) ?? [];
  const items = (inventory as InventoryItem[]) ?? [];

  const amount = (r: Sale) =>
    r.amount + r.custom_order_amount + r.reservation_amount + r.as_amount;
  const monthTotal = sales.reduce((s, r) => s + amount(r), 0);
  const todayTotal = sales.filter((r) => r.sold_at === today).reduce((s, r) => s + amount(r), 0);

  // 지점별 이번 달 매출
  const byBranch = branchList.map((b) => ({
    branch: b,
    total: sales.filter((r) => r.branch_id === b.id).reduce((s, r) => s + amount(r), 0),
  }));
  const maxBranch = Math.max(1, ...byBranch.map((x) => x.total));
  const ranked = [...byBranch].sort((a, b) => b.total - a.total);

  // 소진 임박 재고
  const lowStock = items.filter((i) => i.quantity <= i.low_stock_threshold);
  const branchName = (id: string) => branchList.find((b) => b.id === id)?.name ?? "—";

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8">
      <PageHeader title="대시보드" subtitle="전 지점 매출 요약·재고 경고" />

      {/* 요약 카드 */}
      <section className="grid grid-cols-2 gap-3">
        <div className="card p-4">
          <div className="text-xs text-muted">오늘 매출</div>
          <div className="mt-1 text-xl font-semibold text-ink">{formatWon(todayTotal)}</div>
        </div>
        <div className="card p-4">
          <div className="text-xs text-muted">이번 달 매출</div>
          <div className="mt-1 text-xl font-semibold text-ink">{formatWon(monthTotal)}</div>
        </div>
      </section>

      {/* 지점별 비교 */}
      <section className="mt-4 card p-5">
        <h2 className="text-sm font-medium text-ink/80">지점별 매출 (이번 달)</h2>
        <div className="mt-3 space-y-3">
          {ranked.length === 0 && <p className="text-sm text-muted">활성 지점이 없습니다.</p>}
          {ranked.map(({ branch, total }, i) => (
            <div key={branch.id}>
              <div className="flex items-center justify-between text-sm">
                <span className="text-ink/80">
                  {i + 1}. {branch.name}
                </span>
                <span className="font-medium text-ink">{formatWon(total)}</span>
              </div>
              <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-line">
                <div
                  className="h-full rounded-full bg-accent"
                  style={{ width: `${(total / maxBranch) * 100}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 재고 경고 */}
      <section className="mt-4 card p-5">
        <h2 className="text-sm font-medium text-ink/80">
          소진 임박 재고 ({lowStock.length})
        </h2>
        <div className="mt-3 space-y-2">
          {lowStock.length === 0 && (
            <p className="text-sm text-muted">기준치 이하 재고가 없습니다.</p>
          )}
          {lowStock.map((i) => (
            <div
              key={i.id}
              className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-sm"
            >
              <span className="text-amber-800">
                {branchName(i.branch_id)} · {i.item_name}
                {i.ring_size ? ` (${i.ring_size})` : ""}
              </span>
              <span className="font-medium text-amber-700">남은 {i.quantity}개</span>
            </div>
          ))}
        </div>
        <Link href="/inventory" className="mt-3 inline-block text-sm text-muted hover:text-ink">
          재고 관리로 →
        </Link>
      </section>
    </main>
  );
}
