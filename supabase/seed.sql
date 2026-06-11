-- =====================================================================
-- seed.sql — 초기 테스트 데이터
-- 주의: 직원 계정(auth.users)은 Supabase Auth 로 먼저 만들어야 한다.
--   1) Supabase Dashboard → Authentication → Add user 로 이메일/비번 생성
--   2) 생성된 user의 UUID를 복사
--   3) 아래 INSERT 의 '<ADMIN_USER_UUID>' 자리에 붙여넣고 실행
-- =====================================================================

-- 지점 2개
insert into public.branches (id, name, address, phone)
values
  ('11111111-1111-1111-1111-111111111111', '본점', '서울시 ...', '02-000-0000'),
  ('22222222-2222-2222-2222-222222222222', '2호점', '서울시 ...', '02-111-1111')
on conflict (id) do nothing;

-- 관리자 프로필 (auth.users 에 먼저 계정이 있어야 함)
-- insert into public.profiles (id, branch_id, role, name)
-- values ('<ADMIN_USER_UUID>', null, 'admin', '관리자')
-- on conflict (id) do update set role = 'admin', name = excluded.name;

-- 직원 프로필 예시
-- insert into public.profiles (id, branch_id, role, name)
-- values ('<STAFF_USER_UUID>', '11111111-1111-1111-1111-111111111111', 'staff', '김직원')
-- on conflict (id) do nothing;

-- 재고 예시
insert into public.inventory (branch_id, item_name, ring_size, material, quantity, low_stock_threshold)
values
  ('11111111-1111-1111-1111-111111111111', '심플 라인 반지', '13호', '은', 5, 2),
  ('11111111-1111-1111-1111-111111111111', '물결 반지', '15호', '은', 1, 2),
  ('22222222-2222-2222-2222-222222222222', '트위스트 반지', '17호', '14k', 3, 2);
