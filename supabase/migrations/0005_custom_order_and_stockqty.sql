-- =====================================================================
-- 0005_custom_order_and_stockqty.sql
--   + 주문 제작 비용(custom_order_amount) 컬럼 추가 (선택, 기본 0)
--   + 매출 합계 = 클래스 비용(amount) + 주문 제작 비용(custom_order_amount)
--   + 재고 차감 수량을 가변(p_stock_qty)으로 (당일 수령 반지가 여러 개일 수 있음)
-- =====================================================================

alter table public.sales
  add column if not exists custom_order_amount integer not null default 0
  check (custom_order_amount >= 0);

-- create_sale 재정의 (0004 시그니처 제거 후 재생성)
drop function if exists public.create_sale(
  integer, public.payment_method, date, time, text, uuid, uuid
);

create or replace function public.create_sale(
  p_amount               integer,                       -- 클래스 비용
  p_payment_method       public.payment_method,
  p_sold_at              date default current_date,
  p_class_time           time default null,
  p_memo                 text default null,
  p_inventory_id         uuid default null,
  p_branch_id            uuid default null,
  p_custom_order_amount  integer default 0,             -- 주문 제작 비용(선택)
  p_stock_qty            integer default 1              -- 재고 차감 수량
)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare
  v_uid     uuid := auth.uid();
  v_role    public.user_role := public.current_role();
  v_branch  uuid;
  v_sale_id uuid;
  v_qty     integer := greatest(1, coalesce(p_stock_qty, 1));
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;

  if v_role = 'admin' then
    v_branch := p_branch_id;
    if v_branch is null then
      raise exception '관리자는 지점을 선택해야 합니다.';
    end if;
  else
    v_branch := public.current_branch_id();
    if v_branch is null then
      raise exception '소속 지점이 없는 계정입니다.';
    end if;
  end if;

  insert into public.sales
    (branch_id, sold_at, class_time, amount, custom_order_amount, quantity, payment_method, staff_id, memo)
  values
    (v_branch, p_sold_at, p_class_time, p_amount, coalesce(p_custom_order_amount, 0), 1, p_payment_method, v_uid, p_memo)
  returning id into v_sale_id;

  -- 재고 지정 시 p_stock_qty 만큼 차감 + 이력
  if p_inventory_id is not null then
    update public.inventory
      set quantity = quantity - v_qty
      where id = p_inventory_id
        and branch_id = v_branch
        and quantity >= v_qty;

    if not found then
      raise exception '재고가 부족하거나 잘못된 재고 항목입니다.';
    end if;

    insert into public.inventory_logs (inventory_id, branch_id, change_type, change_qty, reason, staff_id)
    values (p_inventory_id, v_branch, 'out', -v_qty, '판매', v_uid);
  end if;

  return v_sale_id;
end; $$;

revoke all on function public.create_sale(integer, public.payment_method, date, time, text, uuid, uuid, integer, integer) from public;
grant execute on function public.create_sale(integer, public.payment_method, date, time, text, uuid, uuid, integer, integer) to authenticated;
