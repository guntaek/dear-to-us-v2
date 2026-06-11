# 1단계: DB 스키마 + RLS 설계

## 테이블 한눈에 보기

| 테이블 | 용도 | 직원(staff) 권한 | 관리자(admin) 권한 |
|--------|------|-----------------|-------------------|
| `branches` | 지점 | 자기 지점만 조회 | 전체 CRUD |
| `profiles` | 직원 계정(역할·소속지점) | 본인 정보만 조회 | 전체 CRUD |
| `sales` | 매출 | **입력만** (조회 ❌) | 전체 CRUD |
| `inventory` | 완성 반지 재고 | 자기 지점 조회·수정 | 전체 CRUD |
| `inventory_logs` | 재고 변동 이력 | 자기 지점 입력·조회 | 전체 조회 |

> 핵심: **매출 금액은 직원에게 안 보임.** DB의 RLS로 sales 테이블의 SELECT를 직원에게서 차단한다.

---

## ER 관계

```
branches (1) ──< (N) profiles      지점 1개에 직원 여러 명
branches (1) ──< (N) sales         지점 1개에 매출 여러 건
branches (1) ──< (N) inventory     지점 1개에 재고 여러 종
inventory (1) ──< (N) inventory_logs  재고 1종에 변동이력 여러 건
profiles (1) ──< (N) sales         직원 1명이 판매 여러 건 입력
```

---

## 스키마 (SQL)

```sql
-- ========== 1. 지점 ==========
create table public.branches (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  address     text,
  phone       text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ========== 2. 직원(프로필) — auth.users 확장 ==========
create type public.user_role as enum ('admin', 'staff');

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  branch_id   uuid references public.branches(id),
  role        public.user_role not null default 'staff',
  name        text not null,
  created_at  timestamptz not null default now()
);

-- ========== 3. 매출 ==========
create type public.payment_method as enum ('cash', 'card', 'transfer', 'etc');

create table public.sales (
  id              uuid primary key default gen_random_uuid(),
  branch_id       uuid not null references public.branches(id),
  sold_at         date not null default current_date,
  item_name       text not null,                 -- 상품/클래스명
  amount          integer not null check (amount >= 0),  -- 원화, 정수
  quantity        integer not null default 1 check (quantity > 0),
  payment_method  public.payment_method not null,
  staff_id        uuid not null references public.profiles(id), -- 담당 직원
  memo            text,
  created_at      timestamptz not null default now()
);

-- ========== 4. 재고(완성 반지) ==========
create table public.inventory (
  id                  uuid primary key default gen_random_uuid(),
  branch_id           uuid not null references public.branches(id),
  item_name           text not null,             -- 디자인/품목명
  ring_size           text,                      -- 사이즈 (호수, 자유 입력)
  material            text,                      -- 재질 (은/금 등)
  quantity            integer not null default 0 check (quantity >= 0),
  low_stock_threshold integer not null default 2,  -- 이 값 이하면 '소진 임박'
  note                text,
  updated_at          timestamptz not null default now()
);

-- ========== 5. 재고 변동 이력 ==========
create type public.stock_change as enum ('in', 'out', 'adjust'); -- 입고/출고/조정

create table public.inventory_logs (
  id            uuid primary key default gen_random_uuid(),
  inventory_id  uuid not null references public.inventory(id) on delete cascade,
  branch_id     uuid not null references public.branches(id),
  change_type   public.stock_change not null,
  change_qty    integer not null,               -- +입고 / -출고
  reason        text,                            -- 예: '판매', '입고', '실사조정'
  staff_id      uuid references public.profiles(id),
  created_at    timestamptz not null default now()
);
```

---

## RLS 헬퍼 함수

직원의 역할·소속 지점을 확인할 때 `profiles`를 직접 조회하면 RLS가 또 `profiles`를
검사하는 **무한 재귀**가 생긴다. 이를 피하려고 `security definer`(RLS 우회) 함수를 쓴다.

```sql
-- 현재 로그인 사용자의 역할
create or replace function public.current_role()
returns public.user_role
language sql security definer stable
set search_path = public
as $$ select role from public.profiles where id = auth.uid() $$;

-- 현재 로그인 사용자의 소속 지점
create or replace function public.current_branch_id()
returns uuid
language sql security definer stable
set search_path = public
as $$ select branch_id from public.profiles where id = auth.uid() $$;
```

---

## RLS 정책

```sql
-- 모든 테이블 RLS 켜기
alter table public.branches       enable row level security;
alter table public.profiles       enable row level security;
alter table public.sales          enable row level security;
alter table public.inventory      enable row level security;
alter table public.inventory_logs enable row level security;

-- ===== branches =====
create policy "관리자: 지점 전체" on public.branches
  for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

create policy "직원: 자기 지점만 조회" on public.branches
  for select to authenticated
  using (id = public.current_branch_id());

-- ===== profiles =====
create policy "관리자: 직원 전체" on public.profiles
  for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

create policy "본인 프로필만 조회" on public.profiles
  for select to authenticated
  using (id = auth.uid());

-- ===== sales (★ 핵심: 직원은 INSERT만, SELECT 차단) =====
create policy "관리자: 매출 전체" on public.sales
  for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

create policy "직원: 매출 입력만" on public.sales
  for insert to authenticated
  with check (
    public.current_role() = 'staff'
    and branch_id = public.current_branch_id()   -- 자기 지점에만
    and staff_id = auth.uid()                     -- 본인 명의로만
  );
-- ※ 직원용 SELECT 정책은 일부러 만들지 않는다 → 직원은 매출을 조회할 수 없음

-- ===== inventory =====
create policy "관리자: 재고 전체" on public.inventory
  for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

create policy "직원: 자기 지점 재고 조회" on public.inventory
  for select to authenticated
  using (branch_id = public.current_branch_id());

create policy "직원: 자기 지점 재고 수정" on public.inventory
  for update to authenticated
  using (branch_id = public.current_branch_id())
  with check (branch_id = public.current_branch_id());

-- ===== inventory_logs =====
create policy "관리자: 재고이력 전체" on public.inventory_logs
  for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

create policy "직원: 자기 지점 재고이력 조회" on public.inventory_logs
  for select to authenticated
  using (branch_id = public.current_branch_id());

create policy "직원: 자기 지점 재고이력 입력" on public.inventory_logs
  for insert to authenticated
  with check (branch_id = public.current_branch_id());
```

---

## 설계 메모 / 결정 포인트

1. **매출 차단 방식**: 직원에게 sales SELECT 정책을 아예 안 만든다 → RLS 기본값이
   "거부"이므로 직원 계정으로는 금액을 한 줄도 못 읽는다. 화면뿐 아니라 API·DB 레벨에서 막힘.

2. **재고 자동 차감**: 판매 입력 시 재고를 자동으로 줄일지(트리거/RPC) — 다음 단계에서
   `sale_with_stock` RPC 함수로 처리 예정. 직원은 amount는 못 보지만 재고 차감은 일어나야 함.

3. **금액 단위**: 원화라 소수점이 없어 `integer`로 저장(₩ 단위). 1억 넘으면 `bigint`로 변경.

4. **직원 가입 흐름**: 직원이 직접 회원가입 ❌. 관리자가 계정 생성 → 지점·역할 지정.
   (Supabase Auth Admin API 또는 관리자 화면에서 초대)

5. **created_at/updated_at**: inventory의 updated_at은 트리거로 자동 갱신 예정.
