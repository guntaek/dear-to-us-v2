-- =====================================================================
-- 0004_sales_class_time.sql
--   판매 입력 단순화:
--     + 수업 시간대(class_time) 컬럼 추가
--     - item_name(상품/클래스명) 제거 → nullable 로 변경(미사용)
--     - quantity(수량) 입력 제거 → 항상 1 로 처리, 재고도 1개씩 차감
-- =====================================================================

alter table public.sales add column if not exists class_time time;
alter table public.sales alter column item_name drop not null;

-- create_sale 재정의 (시그니처 변경: item_name/quantity 제거, class_time 추가)
drop function if exists public.create_sale(
  text, integer, integer, public.payment_method, date, text, uuid, uuid
);

create or replace function public.create_sale(
  p_amount          integer,
  p_payment_method  public.payment_method,
  p_sold_at         date default current_date,
  p_class_time      time default null,
  p_memo            text default null,
  p_inventory_id    uuid default null,
  p_branch_id       uuid default null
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

  insert into public.sales (branch_id, sold_at, class_time, amount, quantity, payment_method, staff_id, memo)
  values (v_branch, p_sold_at, p_class_time, p_amount, 1, p_payment_method, v_uid, p_memo)
  returning id into v_sale_id;

  -- 재고 지정 시 1개 차감 + 이력
  if p_inventory_id is not null then
    update public.inventory
      set quantity = quantity - 1
      where id = p_inventory_id
        and branch_id = v_branch
        and quantity >= 1;

    if not found then
      raise exception '재고가 부족하거나 잘못된 재고 항목입니다.';
    end if;

    insert into public.inventory_logs (inventory_id, branch_id, change_type, change_qty, reason, staff_id)
    values (p_inventory_id, v_branch, 'out', -1, '판매', v_uid);
  end if;

  return v_sale_id;
end; $$;

revoke all on function public.create_sale(integer, public.payment_method, date, time, text, uuid, uuid) from public;
grant execute on function public.create_sale(integer, public.payment_method, date, time, text, uuid, uuid) to authenticated;
