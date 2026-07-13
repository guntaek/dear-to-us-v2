-- =====================================================================
-- 0010_my_sales_amounts.sql
--   my_sales 가 금액도 함께 반환하도록 변경.
--   본인이 등록한 '개별' 건만 보는 것이라(합산 통계 아님) 금액 노출 허용.
--   여전히 staff_id = 본인 조건이므로 남의 매출은 볼 수 없다.
-- =====================================================================

-- 반환 컬럼 구조가 바뀌므로 먼저 DROP
drop function if exists public.my_sales(date, date);

create or replace function public.my_sales(
  p_from date default current_date,
  p_to   date default current_date
)
returns table (
  id                  uuid,
  sold_at             date,
  class_time          time,
  payment_method      public.payment_method,
  memo                text,
  amount              integer,
  custom_order_amount integer,
  reservation_amount  integer,
  as_amount           integer,
  created_at          timestamptz
)
language sql security definer
set search_path = public
as $$
  select s.id, s.sold_at, s.class_time, s.payment_method, s.memo,
         s.amount, s.custom_order_amount, s.reservation_amount, s.as_amount, s.created_at
  from public.sales s
  where s.staff_id = auth.uid()
    and s.sold_at between p_from and p_to
  order by s.sold_at desc, s.created_at desc
$$;

revoke all on function public.my_sales(date, date) from public;
grant execute on function public.my_sales(date, date) to authenticated;
