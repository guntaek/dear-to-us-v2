import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";

// 메뉴 아이콘 (간단한 라인 아이콘)
const icons: Record<string, React.ReactNode> = {
  dashboard: (
    <path d="M3 13h8V3H3v10zm10 8h8V3h-8v18zm-10 0h8v-6H3v6z" />
  ),
  sales: <path d="M3 3v18h18M7 14l4-4 3 3 5-6" />,
  newSale: <path d="M12 5v14M5 12h14" />,
  inventory: <path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />,
  branches: <path d="M3 21h18M5 21V7l7-4 7 4v14M9 9h.01M9 13h.01M9 17h.01M15 9h.01M15 13h.01M15 17h.01" />,
  staff: <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm13 10v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />,
};

function MenuIcon({ name }: { name: string }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icons[name]}
    </svg>
  );
}

export default async function HomePage() {
  const me = await getCurrentProfile();

  if (!me) {
    return (
      <main className="flex min-h-screen items-center justify-center p-8 text-muted">
        계정 정보를 불러올 수 없습니다. 관리자에게 문의하세요.
      </main>
    );
  }

  const { profile, branch } = me;
  const isAdmin = profile.role === "admin";

  const staffLinks = [
    { href: "/sales/new", icon: "newSale", title: "판매 등록", desc: "원데이 클래스·반지 판매 입력" },
    { href: "/sales/mine", icon: "sales", title: "내 판매 내역", desc: "내가 등록한 판매 확인·수정" },
    { href: "/inventory", icon: "inventory", title: "재고 관리", desc: "완성 반지 재고 조회·조정" },
  ];

  const adminLinks = [
    { href: "/dashboard", icon: "dashboard", title: "대시보드", desc: "전 지점 매출 요약·재고 경고" },
    { href: "/sales/new", icon: "newSale", title: "판매 등록", desc: "판매 입력" },
    { href: "/sales", icon: "sales", title: "매출 내역", desc: "매출 조회·통계" },
    { href: "/inventory", icon: "inventory", title: "재고 관리", desc: "완성 반지 재고" },
    { href: "/admin/branches", icon: "branches", title: "지점 관리", desc: "지점 추가·수정" },
    { href: "/admin/staff", icon: "staff", title: "직원 관리", desc: "직원 계정·권한" },
  ];

  const links = isAdmin ? adminLinks : staffLinks;

  return (
    <main className="mx-auto w-full max-w-3xl px-5 py-8">
      {/* 브랜드 헤더 */}
      <header className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-accent">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <circle cx="12" cy="14" r="6" />
              <path d="M9 8l3-5 3 5" strokeLinejoin="round" />
            </svg>
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-ink">반지 공방</h1>
            <p className="text-xs text-muted">
              {profile.name} · {isAdmin ? "관리자" : branch?.name ?? "지점 미배정"}
            </p>
          </div>
        </div>
        <form action="/auth/signout" method="post">
          <button className="btn-ghost px-3 py-2 text-sm">로그아웃</button>
        </form>
      </header>

      {/* 메뉴 카드 */}
      <section className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="card group flex items-center gap-4 p-4 transition hover:-translate-y-0.5"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent transition group-hover:bg-accent group-hover:text-white">
              <MenuIcon name={l.icon} />
            </div>
            <div className="min-w-0">
              <div className="font-medium text-ink">{l.title}</div>
              <div className="mt-0.5 truncate text-sm text-muted">{l.desc}</div>
            </div>
          </Link>
        ))}
      </section>
    </main>
  );
}
