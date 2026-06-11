// 원화 포맷 (₩120,000)
export function formatWon(n: number): string {
  return "₩" + n.toLocaleString("ko-KR");
}

// YYYY-MM-DD (로컬 기준)
export function toDateStr(d: Date): string {
  const tz = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - tz).toISOString().slice(0, 10);
}

export function todayStr(): string {
  return toDateStr(new Date());
}

// 이번 달 1일
export function monthStartStr(): string {
  const d = new Date();
  return toDateStr(new Date(d.getFullYear(), d.getMonth(), 1));
}
