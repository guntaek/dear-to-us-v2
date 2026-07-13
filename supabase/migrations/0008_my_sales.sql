-- =====================================================================
-- 0008_my_sales.sql
--   직원이 '본인이 등록한 판매'를 확인·수정·삭제할 수 있게 하는 함수들.
--   ★ 금액(amount/custom_order_amount/reservation_amount)은 조회 함수에서
--      아예 제외되어 직원에게 노출되지 않는다. (컬럼 단위 차단)
-- =====================================================================

-- 1) 본인 등록 판매 목록 (금액 제외)
create or replace function public.my_sales(
  p_from date default current_date,
  p_to   date default current_date
)
returns table (
  id             uuid,
  sold_at        date,
  class_time     time,
  payment_method public.payment_method,
  memo           text,
  created_at     timestamptz
)
language sql security definer
set search_path = public
as $$
  select s.id, s.sold_at, s.class_time, s.payment_method, s.memo, s.created_at
  from public.sales s
  where s.staff_id = auth.uid()
    and s.sold_at between p_from and p_to
  order by s.sold_at desc, s.created_at desc
$$;

revoke all on function public.my_sales(date, date) from public;
grant execute on function public.my_sales(date, date) to authenticated;

-- 2) 본인 판매 삭제
create or replace function public.delete_my_sale(p_sale_id uuid)
returns void
language plpgsql security definer
set search_path = public
as $$
begin
  delete from public.sales
  where id = p_sale_id and staff_id = auth.uid();
  if not found then
    raise exception '본인이 등록한 판매만 삭제할 수 있습니다.';
  end if;
end; $$;

revoke all on function public.delete_my_sale(uuid) from public;
grant execute on function public.delete_my_sale(uuid) to authenticated;

-- 3) 본인 판매 수정
--    금액 파라미터(p_amount 등)는 null이면 기존값 유지 → 직원이 금액을
--    보지 않고도 다른 항목(날짜·시간·결제수단·메모)만 고칠 수 있다.
create or replace function public.update_my_sale(
  p_sale_id             uuid,
  p_sold_at             date,
  p_class_time          time,
  p_payment_method      public.payment_method,
  p_memo                text,
  p_amount              integer default null,
  p_custom_order_amount integer default null,
  p_reservation_amount  integer default null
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
    reservation_amount  = coalesce(p_reservation_amount, reservation_amount)
  where id = p_sale_id and staff_id = auth.uid();
  if not found then
    raise exception '본인이 등록한 판매만 수정할 수 있습니다.';
  end if;
end; $$;

revoke all on function public.update_my_sale(uuid, date, time, public.payment_method, text, integer, integer, integer) from public;
grant execute on function public.update_my_sale(uuid, date, time, public.payment_method, text, integer, integer, integer) to authenticated;
