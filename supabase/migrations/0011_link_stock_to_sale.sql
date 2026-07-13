-- =====================================================================
-- 0011_link_stock_to_sale.sql
--   판매 ↔ 재고 차감 이력 연결.
--   + inventory_logs.sale_id 추가
--   + create_sale 이 재고 차감 시 sale_id 를 기록
--   + my_sales_stock(): 본인 판매별 사용 재고 조회
--   ※ 이 마이그레이션 이후 등록된 판매부터 재고 내역이 연결됨(기존 건은 미연결).
-- =====================================================================

alter table public.inventory_logs
  add column if not exists sale_id uuid references public.sales(id) on delete set null;

create index if not exists inventory_logs_sale_idx on public.inventory_logs (sale_id);

-- ---------- create_sale: 재고 차감 이력에 sale_id 기록 ----------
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
  p_as_amount            integer default 0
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

    insert into public.inventory_logs (inventory_id, branch_id, change_type, change_qty, reason, staff_id, sale_id)
    values (v_inv_id, v_branch, 'out', -v_qty, '판매', v_uid, v_sale_id);
  end loop;

  return v_sale_id;
end; $$;

revoke all on function public.create_sale(integer, public.payment_method, date, time, text, uuid, integer, jsonb, integer, integer) from public;
grant execute on function public.create_sale(integer, public.payment_method, date, time, text, uuid, integer, jsonb, integer, integer) to authenticated;

-- ---------- 본인 판매별 사용 재고 조회 ----------
create or replace function public.my_sales_stock(
  p_from date default current_date,
  p_to   date default current_date
)
returns table (
  sale_id   uuid,
  item_name text,
  ring_size text,
  material  text,
  qty       integer
)
language sql security definer
set search_path = public
as $$
  select il.sale_id,
         coalesce(i.item_name, '(삭제된 항목)') as item_name,
         i.ring_size,
         i.material,
         (-il.change_qty) as qty
  from public.inventory_logs il
  join public.sales s on s.id = il.sale_id
  left join public.inventory i on i.id = il.inventory_id
  where s.staff_id = auth.uid()
    and s.sold_at between p_from and p_to
    and il.sale_id is not null
    and il.change_type = 'out'
  order by il.created_at
$$;

revoke all on function public.my_sales_stock(date, date) from public;
grant execute on function public.my_sales_stock(date, date) to authenticated;
