-- =====================================================================
-- 0001_init.sql
-- 원데이 클래스 반지 공방 매출/재고 시스템 초기 스키마
-- 설계 문서: docs/01-schema-and-rls.md
-- =====================================================================

-- ========== ENUM 타입 ==========
create type public.user_role      as enum ('admin', 'staff');
create type public.payment_method as enum ('cash', 'card', 'transfer', 'etc');
create type public.stock_change   as enum ('in', 'out', 'adjust');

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
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  branch_id   uuid references public.branches(id),
  role        public.user_role not null default 'staff',
  name        text not null,
  created_at  timestamptz not null default now()
);

-- ========== 3. 매출 ==========
create table public.sales (
  id              uuid primary key default gen_random_uuid(),
  branch_id       uuid not null references public.branches(id),
  sold_at         date not null default current_date,
  item_name       text not null,
  amount          integer not null check (amount >= 0),
  quantity        integer not null default 1 check (quantity > 0),
  payment_method  public.payment_method not null,
  staff_id        uuid not null references public.profiles(id),
  memo            text,
  created_at      timestamptz not null default now()
);
create index sales_branch_sold_at_idx on public.sales (branch_id, sold_at);

-- ========== 4. 재고(완성 반지) ==========
create table public.inventory (
  id                  uuid primary key default gen_random_uuid(),
  branch_id           uuid not null references public.branches(id),
  item_name           text not null,
  ring_size           text,
  material            text,
  quantity            integer not null default 0 check (quantity >= 0),
  low_stock_threshold integer not null default 2,
  note                text,
  updated_at          timestamptz not null default now()
);
create index inventory_branch_idx on public.inventory (branch_id);

-- ========== 5. 재고 변동 이력 ==========
create table public.inventory_logs (
  id            uuid primary key default gen_random_uuid(),
  inventory_id  uuid not null references public.inventory(id) on delete cascade,
  branch_id     uuid not null references public.branches(id),
  change_type   public.stock_change not null,
  change_qty    integer not null,
  reason        text,
  staff_id      uuid references public.profiles(id),
  created_at    timestamptz not null default now()
);
create index inventory_logs_inventory_idx on public.inventory_logs (inventory_id);

-- =====================================================================
-- updated_at 자동 갱신 트리거 (inventory)
-- =====================================================================
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end; $$;

create trigger inventory_touch_updated_at
  before update on public.inventory
  for each row execute function public.touch_updated_at();

-- =====================================================================
-- RLS 헬퍼 함수 (security definer 로 profiles RLS 재귀 회피)
-- =====================================================================
create or replace function public.current_role()
returns public.user_role
language sql security definer stable
set search_path = public
as $$ select role from public.profiles where id = auth.uid() $$;

create or replace function public.current_branch_id()
returns uuid
language sql security definer stable
set search_path = public
as $$ select branch_id from public.profiles where id = auth.uid() $$;

-- =====================================================================
-- RLS 활성화
-- =====================================================================
alter table public.branches       enable row level security;
alter table public.profiles       enable row level security;
alter table public.sales          enable row level security;
alter table public.inventory      enable row level security;
alter table public.inventory_logs enable row level security;

-- ===== branches =====
create policy "admin_all_branches" on public.branches
  for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

create policy "staff_select_own_branch" on public.branches
  for select to authenticated
  using (id = public.current_branch_id());

-- ===== profiles =====
create policy "admin_all_profiles" on public.profiles
  for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

create policy "self_select_profile" on public.profiles
  for select to authenticated
  using (id = auth.uid());

-- ===== sales  (★ 직원은 INSERT만, SELECT 정책 없음 → 조회 불가) =====
create policy "admin_all_sales" on public.sales
  for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

create policy "staff_insert_sales" on public.sales
  for insert to authenticated
  with check (
    public.current_role() = 'staff'
    and branch_id = public.current_branch_id()
    and staff_id  = auth.uid()
  );

-- ===== inventory =====
create policy "admin_all_inventory" on public.inventory
  for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

create policy "staff_select_inventory" on public.inventory
  for select to authenticated
  using (branch_id = public.current_branch_id());

create policy "staff_update_inventory" on public.inventory
  for update to authenticated
  using (branch_id = public.current_branch_id())
  with check (branch_id = public.current_branch_id());

-- ===== inventory_logs =====
create policy "admin_all_inventory_logs" on public.inventory_logs
  for all to authenticated
  using (public.current_role() = 'admin')
  with check (public.current_role() = 'admin');

create policy "staff_select_inventory_logs" on public.inventory_logs
  for select to authenticated
  using (branch_id = public.current_branch_id());

create policy "staff_insert_inventory_logs" on public.inventory_logs
  for insert to authenticated
  with check (branch_id = public.current_branch_id());

-- =====================================================================
-- 판매 + 재고 차감을 한 트랜잭션으로 처리하는 RPC
--   직원은 amount(매출)를 조회할 수 없지만, 판매 시 재고는 차감되어야 한다.
--   inventory_item_id 가 주어지면 해당 재고를 quantity 만큼 차감하고 이력 기록.
--   security definer 로 실행해 RLS 우회 없이도 재고 차감/이력이 일관되게 처리됨.
-- =====================================================================
create or replace function public.create_sale(
  p_item_name       text,
  p_amount          integer,
  p_quantity        integer,
  p_payment_method  public.payment_method,
  p_sold_at         date default current_date,
  p_memo            text default null,
  p_inventory_id    uuid default null
)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  v_uid       uuid := auth.uid();
  v_branch    uuid := public.current_branch_id();
  v_sale_id   uuid;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;
  if v_branch is null then
    raise exception '소속 지점이 없는 계정입니다.';
  end if;

  -- 매출 기록
  insert into public.sales (branch_id, sold_at, item_name, amount, quantity, payment_method, staff_id, memo)
  values (v_branch, p_sold_at, p_item_name, p_amount, p_quantity, p_payment_method, v_uid, p_memo)
  returning id into v_sale_id;

  -- 재고가 지정된 경우 차감 + 이력
  if p_inventory_id is not null then
    update public.inventory
      set quantity = quantity - p_quantity
      where id = p_inventory_id
        and branch_id = v_branch
        and quantity >= p_quantity;

    if not found then
      raise exception '재고가 부족하거나 잘못된 재고 항목입니다.';
    end if;

    insert into public.inventory_logs (inventory_id, branch_id, change_type, change_qty, reason, staff_id)
    values (p_inventory_id, v_branch, 'out', -p_quantity, '판매', v_uid);
  end if;

  return v_sale_id;
end; $$;

revoke all on function public.create_sale from public;
grant execute on function public.create_sale to authenticated;
