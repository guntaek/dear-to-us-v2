# 2단계: 로컬 실행 & Supabase 연결 가이드

## A. Supabase 프로젝트 준비 (둘 중 택1)

### 방법 1) Supabase 클라우드 (가장 쉬움, 무료)
1. https://supabase.com 가입 → **New project** 생성
2. **Project Settings → API** 에서 아래 3개 값 복사
   - Project URL
   - `anon` public key
   - `service_role` key (관리자 작업용, 비공개)
3. **SQL Editor** 열기 → `supabase/migrations/0001_init.sql` 전체 붙여넣고 실행
4. (선택) `supabase/seed.sql` 도 실행해 지점·재고 예시 데이터 넣기

### 방법 2) 로컬 Supabase (Docker 필요)
```bash
npm i -g supabase
supabase init
supabase start        # 로컬 Postgres + Studio 기동
supabase db reset     # migrations/ 자동 적용
```
`supabase start` 출력의 API URL / anon key 를 사용.

## B. 환경변수 설정
`.env.local.example` 을 복사해서 `.env.local` 만들고 값 채우기:
```bash
cp .env.local.example .env.local
```
```
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJ...
SUPABASE_SERVICE_ROLE_KEY=eyJ...
```

## C. 첫 관리자 계정 만들기
1. Supabase Dashboard → **Authentication → Add user** 로
   이메일/비밀번호 입력해 계정 생성
2. 생성된 user의 **UUID 복사**
3. SQL Editor 에서 실행:
   ```sql
   insert into public.profiles (id, branch_id, role, name)
   values ('<복사한_UUID>', null, 'admin', '관리자');
   ```
   → 이제 그 이메일/비번으로 로그인하면 관리자 화면이 보인다.

## D. 개발 서버 실행
```bash
npm run dev
```
→ http://localhost:3000 접속 → `/login` 으로 이동 → 위 계정으로 로그인.

## 현재까지 구현된 것
- 로그인 / 로그아웃 / 세션 보호(proxy)
- 역할별(관리자·직원) 홈 화면 분기
- DB 스키마 + RLS (매출은 직원 조회 차단)
- 판매+재고차감 RPC `create_sale`, 재고조정 RPC `adjust_stock`
- [x] 판매 등록 화면 (`/sales/new`) — 등록 후 금액 미표시
- [x] 재고 관리 화면 (`/inventory`) — 조회·입출고 조정·소진임박
- [x] 관리자 매출 내역 (`/sales`) — 필터·집계·삭제
- [x] 대시보드 (`/dashboard`) — 지점별 비교·재고 경고
- [x] 지점 관리 (`/admin/branches`)
- [x] 직원 관리 (`/admin/staff`) — 계정 생성/삭제(서비스롤)

## 적용해야 할 마이그레이션
SQL Editor 에서 순서대로 실행(아직 안 했다면):
- `0001_init.sql` (필수 — 이미 실행했을 것)
- `0002_create_sale_admin_branch.sql` (관리자 판매 등록)
- `0003_inventory_adjust.sql` (재고 조정/직원 재고추가)

## 향후 후보 (선택)
- [ ] 매출 기록 수정(현재는 삭제만), 월별 추이 그래프
- [ ] 상품 가격표(메뉴) / 예약 기능 (현재 범위 밖)
