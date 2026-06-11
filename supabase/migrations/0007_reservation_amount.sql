-- =====================================================================
-- 0007_reservation_amount.sql
--   + 예약 신청 비용(reservation_amount) 컬럼 추가 (선택, 기본 0)
--   + 매출 합계 = 클래스 비용 + 주문 제작 비용 + 예약 신청 비용
--   + create_sale 에 p_reservation_amount 파라미터 추가
-- =====================================================================

alter table public.sales
  add column if not exists reservation_amount integer not null default 0
  check (reservation_amount >= 0);

-- 0006 시그니처 제거
drop function if exists public.create_sale(
  integer, public.payment_method, date, time, text, uuid, integer, jsonb
);

create or replace function public.create_sale(
  p_amount               integer,                  -- 클래스 비용
  p_payment_method       public.payment_method,
  p_sold_at              date default current_date,
  p_class_time           time default null,
  p_memo                 text default null,
  p_branch_id            uuid default null,
  p_custom_order_amount  integer default 0,        -- 주문 제작 비용(선택)
  p_stock_items          jsonb default '[]'::jsonb,-- [{inventory_id, qty}, ...]
  p_reservation_amount   integer default 0         -- 예약 신청 비용(선택)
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
  v_item    jsonb;
  v_inv_id  uuid;
  v_qty     integer;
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
    (branch_id, sold_at, class_time, amount, custom_order_amount, reservation_amount, quantity, payment_method, staff_id, memo)
  values
    (v_branch, p_sold_at, p_class_time, p_amount, coalesce(p_custom_order_amount, 0), coalesce(p_reservation_amount, 0), 1, p_payment_method, v_uid, p_memo)
  returning id into v_sale_id;

  -- 여러 재고 항목 차감
  for v_item in select * from jsonb_array_elements(coalesce(p_stock_items, '[]'::jsonb))
  loop
    v_inv_id := (v_item->>'inventory_id')::uuid;
    v_qty    := greatest(1, coalesce((v_item->>'qty')::integer, 1));
    if v_inv_id is null then
      continue;
    end if;

    update public.inventory
      set quantity = quantity - v_qty
      where id = v_inv_id
        and branch_id = v_branch
        and quantity >= v_qty;

    if not found then
      raise exception '재고가 부족하거나 잘못된 재고 항목입니다.';
    end if;

    insert into public.inventory_logs (inventory_id, branch_id, change_type, change_qty, reason, staff_id)
    values (v_inv_id, v_branch, 'out', -v_qty, '판매', v_uid);
  end loop;

  return v_sale_id;
end; $$;

revoke all on function public.create_sale(integer, public.payment_method, date, time, text, uuid, integer, jsonb, integer) from public;
grant execute on function public.create_sale(integer, public.payment_method, date, time, text, uuid, integer, jsonb, integer) to authenticated;
