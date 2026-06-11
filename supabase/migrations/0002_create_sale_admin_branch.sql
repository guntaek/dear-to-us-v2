-- =====================================================================
-- 0002_create_sale_admin_branch.sql
-- create_sale RPC 보강:
--   - 직원(staff): 본인 소속 지점으로 자동 기록 (기존과 동일)
--   - 관리자(admin): 소속 지점이 없으므로 p_branch_id 로 지점을 직접 지정
-- =====================================================================

-- 0001 의 7-인자 버전 제거 (시그니처가 달라져 중복 등록되는 것을 방지)
drop function if exists public.create_sale(
  text, integer, integer, public.payment_method, date, text, uuid
);

create or replace function public.create_sale(
  p_item_name       text,
  p_amount          integer,
  p_quantity        integer,
  p_payment_method  public.payment_method,
  p_sold_at         date default current_date,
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

  -- 지점 결정: 관리자는 지정값, 직원은 본인 소속 지점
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

  -- 매출 기록 (staff_id 에는 입력자 본인 기록)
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

revoke all on function public.create_sale(text, integer, integer, public.payment_method, date, text, uuid, uuid) from public;
grant execute on function public.create_sale(text, integer, integer, public.payment_method, date, text, uuid, uuid) to authenticated;
