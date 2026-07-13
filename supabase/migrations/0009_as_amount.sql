-- =====================================================================
-- 0009_as_amount.sql
--   + A/S 비용(as_amount) 컬럼 추가 (선택, 기본 0)
--   + 매출 합계 = 클래스 + 주문제작 + 예약신청 + A/S
--   + create_sale, update_my_sale 에 A/S 파라미터 추가
-- =====================================================================

alter table public.sales
  add column if not exists as_amount integer not null default 0
  check (as_amount >= 0);

-- ---------- create_sale 재정의 (0007 시그니처 제거) ----------
drop function if exists public.create_sale(
  integer, public.payment_method, date, time, text, uuid, integer, jsonb, integer
);

create or replace function public.create_sale(
  p_amount               integer,
  p_payment_method       public.payment_method,
  p_sold_at              date default current_date,
  p_class_time           time default null,
  p_memo                 text default null,
  p_branch_id            uuid default null,
  p_custom_order_amount  integer default 0,
  p_stock_items          jsonb default '[]'::jsonb,
  p_reservation_amount   integer default 0,
  p_as_amount            integer default 0          -- A/S 비용(선택)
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
    (branch_id, sold_at, class_time, amount, custom_order_amount, reservation_amount, as_amount, quantity, payment_method, staff_id, memo)
  values
    (v_branch, p_sold_at, p_class_time, p_amount, coalesce(p_custom_order_amount, 0), coalesce(p_reservation_amount, 0), coalesce(p_as_amount, 0), 1, p_payment_method, v_uid, p_memo)
  returning id into v_sale_id;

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

revoke all on function public.create_sale(integer, public.payment_method, date, time, text, uuid, integer, jsonb, integer, integer) from public;
grant execute on function public.create_sale(integer, public.payment_method, date, time, text, uuid, integer, jsonb, integer, integer) to authenticated;

-- ---------- update_my_sale 재정의 (0008 시그니처 제거) ----------
drop function if exists public.update_my_sale(
  uuid, date, time, public.payment_method, text, integer, integer, integer
);

create or replace function public.update_my_sale(
  p_sale_id             uuid,
  p_sold_at             date,
  p_class_time          time,
  p_payment_method      public.payment_method,
  p_memo                text,
  p_amount              integer default null,
  p_custom_order_amount integer default null,
  p_reservation_amount  integer default null,
  p_as_amount           integer default null
)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  update public.sales set
    sold_at             = p_sold_at,
    class_time          = p_class_time,
    payment_method      = p_payment_method,
    memo                = p_memo,
    amount              = coalesce(p_amount, amount),
    custom_order_amount = coalesce(p_custom_order_amount, custom_order_amount),
    reservation_amount  = coalesce(p_reservation_amount, reservation_amount),
    as_amount           = coalesce(p_as_amount, as_amount)
  where id = p_sale_id and staff_id = auth.uid();
  if not found then
    raise exception '본인이 등록한 판매만 수정할 수 있습니다.';
  end if;
end; $$;

revoke all on function public.update_my_sale(uuid, date, time, public.payment_method, text, integer, integer, integer, integer) from public;
grant execute on function public.update_my_sale(uuid, date, time, public.payment_method, text, integer, integer, integer, integer) to authenticated;
