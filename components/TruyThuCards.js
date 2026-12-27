export function fmtDate(iso) {
  if (!iso) return "—";
  const [y, m, d] = String(iso).split("-");
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

export function fmtMoney(n) {
  if (n === null || n === undefined) return "—";
  return Math.round(n).toLocaleString("vi-VN");
}

// "2026-09" -> "09/2026"
export function fmtThang(t) {
  const [y, m] = String(t || "").split("-");
  return y && m ? `${m}/${y}` : t || "—";
}

// Hệ số: bỏ số 0 thừa, tối đa 3 số lẻ (VD 0.100671 -> 0.101, 1 -> 1).
export function fmtHeSo(n) {
  if (n === null || n === undefined) return "—";
  return String(Math.round(n * 1000) / 1000);
}

// Cùng ngưỡng tô đỏ + in đậm như bảng "Đã kiểm" ở Theo dõi kiểm kê.
export const DANGER_THRESHOLD = -4999999;
export function moneyStyle(n) {
  return n !== null && n !== undefined && n < DANGER_THRESHOLD ? { color: "var(--danger)", fontWeight: 700 } : undefined;
}

// Các số truy thu tổng (theo tháng / theo kỳ kiểm kê) luôn tô đỏ (chốt 22/10).
export const REDMONEY = { color: "var(--danger)", fontWeight: 700 };
