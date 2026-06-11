-- =====================================================================
-- 0003_inventory_adjust.sql
--   1) 직원이 자기 지점 재고를 신규 등록(INSERT)할 수 있게 정책 추가
--   2) 재고 입고/출고/실사조정을 이력과 함께 처리하는 adjust_stock RPC
-- =====================================================================

-- 직원: 자기 지점 재고 신규 등록 허용
create policy "staff_insert_inventory" on public.inventory
  for insert to authenticated
  with check (branch_id = public.current_branch_id());

-- 재고 조정 RPC
--   p_change_type = 'in'     → p_quantity 만큼 입고(+)
--                  = 'out'    → p_quantity 만큼 출고(-)
--                  = 'adjust' → 현재고를 p_quantity 로 맞춤(실사조정)
create or replace function public.adjust_stock(
  p_inventory_id uuid,
  p_change_type  public.stock_change,
  p_quantity     integer,
  p_reason       text default null
)
returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_uid    uuid := auth.uid();
  v_role   public.user_role := public.current_role();
  v_branch uuid;
  v_old    integer;
  v_delta  integer;
  v_new    integer;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;

  select branch_id, quantity into v_branch, v_old
  from public.inventory where id = p_inventory_id;
  if v_branch is null then
    raise exception '재고 항목을 찾을 수 없습니다.';
  end if;

  -- 권한: 관리자이거나, 해당 지점 소속 직원
  if not (v_role = 'admin' or v_branch = public.current_branch_id()) then
    raise exception '권한이 없습니다.';
  end if;

  if p_change_type = 'in' then
    v_delta := abs(p_quantity);
  elsif p_change_type = 'out' then
    v_delta := -abs(p_quantity);
  else -- 'adjust': 목표 수량으로 보정
    v_delta := p_quantity - v_old;
  end if;

  v_new := v_old + v_delta;
  if v_new < 0 then
    raise exception '재고가 부족합니다. (현재 %)', v_old;
  end if;

  update public.inventory set quantity = v_new where id = p_inventory_id;

  insert into public.inventory_logs (inventory_id, branch_id, change_type, change_qty, reason, staff_id)
  values (
    p_inventory_id, v_branch, p_change_type, v_delta,
    coalesce(
      p_reason,
      case p_change_type when 'in' then '입고' when 'out' then '출고' else '실사조정' end
    ),
    v_uid
  );
end; $$;

revoke all on function public.adjust_stock(uuid, public.stock_change, integer, text) from public;
grant execute on function public.adjust_stock(uuid, public.stock_change, integer, text) to authenticated;
