-- =====================================================================
-- 0012_staff_delete_inventory.sql
--   직원이 자기 지점 재고 항목을 삭제할 수 있게 정책 추가.
--   (기존: 직원은 select/insert/update 만 가능, delete 불가)
-- =====================================================================

create policy "staff_delete_inventory" on public.inventory
  for delete to authenticated
  using (branch_id = public.current_branch_id());
