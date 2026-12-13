// Helper dùng chung cho bảng "Đã kiểm": Theo dõi kiểm kê + menu Thống kê Kiểm Kê của Guest (chốt 26/10).

// "2026-10-19" (hoặc kèm giờ) -> "19-10" — bảng Đã kiểm chỉ hiện Ngày-Tháng cho gọn (chốt 26/10).
export function fmtNgayThang(iso) {
  const m = String(iso || "").match(/^\d{4}-(\d{2})-(\d{2})/);
  return m ? `${m[2]}-${m[1]}` : (iso || "-");
}

// "2026-10-21T15:30:00" -> "21-10 15:30"; chỉ có ngày ("2026-10-21") -> "21-10" — cột Ngày chốt kiểm kê ở tab Đang kiểm.
export function fmtNgayGio(iso) {
  const m = String(iso || "").match(/^\d{4}-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!m) return iso || "-";
  return m[3] ? `${m[2]}-${m[1]} ${m[3]}:${m[4]}` : `${m[2]}-${m[1]}`;
}

export function fmtMoney(n) {
  // Giá trị null/undefined ở bảng "Đã kiểm" hiểu là 0 (chốt 27/08 lần 8)
  // — không hiện "-" nữa, hiện thẳng "0".
  const v = n === undefined || n === null ? 0 : n;
  // Chỉ lấy phần đơn vị, bỏ phần thập phân (chốt 27/08) — áp dụng chung
  // cho mọi cột tiền, kể cả "Lũy Kế" (Float, có sẵn phần lẻ từ nguồn).
  return Math.round(v).toLocaleString("vi-VN");
}

// "Ước tính truy thu" — Long Châu (chốt 27/08 lần 7):
// = Kiểm kê - Non CL + Cân tồn - Non CL + Lũy Kế
//   + (Kiểm kê - Cắt liều + Cân tồn - Cắt liều)  -- CHỈ cộng phần này khi
//     tổng cắt liều < 0; nếu > 0 thì bỏ qua, không cộng vào.
// Thành phần nào null/undefined coi là 0 (chốt 27/08 lần 8, áp dụng
// chung cho cả bảng, không riêng công thức này).
export function tinhUocTinhTruyThuLongChau(r) {
  const nonCl = (r.gia_tri_non_cl || 0) + (r.can_ton_non_cl || 0) + (r.luy_ke || 0);
  const catLieuSum = (r.gia_tri_cat_lieu || 0) + (r.can_ton_cat_lieu || 0);
  return nonCl + (catLieuSum < 0 ? catLieuSum : 0);
}

// "Ước tính truy thu" — Vaccine (chốt 29/08):
// tổng = Kiểm kê VPKM + Kiểm kê VX + Kiểm kê VTYT
// - tổng >= 0 -> truy thu = 0 (KHÔNG cộng lũy kế).
// - tổng < 0 -> cộng thêm Lũy Kế: sau khi cộng mà vẫn < 0 thì đó là giá
//   trị truy thu; còn nếu cộng lũy kế xong >= 0 thì truy thu = 0.
export function tinhUocTinhTruyThuVaccine(r) {
  const tong = (r.kiem_ke_vpkm || 0) + (r.kiem_ke_vx || 0) + (r.kiem_ke_vtyt || 0);
  if (tong >= 0) return 0;
  const sauLuyKe = tong + (r.luy_ke || 0);
  return sauLuyKe < 0 ? sauLuyKe : 0;
}

// Chốt 07/09 — "Ước tính truy thu" > 0 thì hiển thị = 0 (đây là ước tính
// SỐ TIỀN CẦN TRUY THU nên chỉ có ý nghĩa khi âm/bằng 0; dương nghĩa là
// dư, không truy thu gì cả). Nhánh Vaccine vốn đã không bao giờ ra dương
// (luôn return 0 khi >= 0), riêng nhánh Long Châu có thể ra dương —
// clamp chung ở đây cho chắc, khỏi sửa riêng từng nhánh.
export function tinhUocTinhTruyThu(r) {
  const v = r.nhom === "vaccine" ? tinhUocTinhTruyThuVaccine(r) : tinhUocTinhTruyThuLongChau(r);
  return v > 0 ? 0 : v;
}

// Số liệu bảng "Đã kiểm" — CHỈ tô đỏ + in đậm khi giá trị < -4.999.999,
// còn lại hiện bình thường (chốt 27/08 lần 14 — trước đây tô đỏ theo
// className "neg" cho mọi số âm, không phân biệt mức độ).
export const DANGER_THRESHOLD = -4999999;
export function moneyStyle(n) {
  const v = n === undefined || n === null ? 0 : n;
  return v < DANGER_THRESHOLD ? { color: "var(--danger)", fontWeight: 700 } : undefined;
}

// Sort bấm-vào-tiêu-đề cho toàn bộ cột bảng "Đã kiểm" (chốt 27/08 lần 10)
// — mỗi cột khai báo cách lấy giá trị để so sánh + kiểu dữ liệu (text
// sort A→Z/Z→A, number sort tăng/giảm dần). Null/undefined coi là 0
// (number) hoặc chuỗi rỗng (text) — nhất quán với quy tắc "null hiểu là
// 0" đã chốt cho cả bảng.
export const SORT_COLUMNS = {
  vung: { type: "text", get: (r) => r.vung },
  ten_shop: { type: "text", get: (r) => r.ten_shop },
  ngay_kiem_ke: { type: "text", get: (r) => r.ngay_kiem_ke },
  ngay_gui: { type: "text", get: (r) => r.ngay_gui },
  ngay_chot_kiem_ke: { type: "text", get: (r) => r.ngay_chot_kiem_ke },
  gia_tri_non_cl: { type: "number", get: (r) => r.gia_tri_non_cl },
  can_ton_non_cl: { type: "number", get: (r) => r.can_ton_non_cl },
  gia_tri_cat_lieu: { type: "number", get: (r) => r.gia_tri_cat_lieu },
  can_ton_cat_lieu: { type: "number", get: (r) => r.can_ton_cat_lieu },
  // 3 cột riêng cho nhóm Vaccine (chốt 29/08) — lấy từ C12/C13/C14 sheet
  // "Tổng hợp BCKS" lúc gửi mail BCKS, xem gui_mail_bcks.py.
  kiem_ke_vx: { type: "number", get: (r) => r.kiem_ke_vx },
  kiem_ke_vtyt: { type: "number", get: (r) => r.kiem_ke_vtyt },
  kiem_ke_vpkm: { type: "number", get: (r) => r.kiem_ke_vpkm },
  luy_ke: { type: "number", get: (r) => r.luy_ke },
  uoc_tinh_truy_thu: { type: "number", get: (r) => tinhUocTinhTruyThu(r) },
  truy_thu_thanh_ly: { type: "number", get: (r) => r.truy_thu_thanh_ly },
  nv_kiem_ke: { type: "text", get: (r) => r.nv_kiem_ke },
};

export function sortDaKiemRows(rows, sortKey, sortDir) {
  const col = SORT_COLUMNS[sortKey];
  if (!col) return rows;
  const mul = sortDir === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    if (col.type === "number") {
      const va = col.get(a) || 0;
      const vb = col.get(b) || 0;
      return (va - vb) * mul;
    }
    const va = String(col.get(a) || "");
    const vb = String(col.get(b) || "");
    return va.localeCompare(vb, "vi") * mul;
  });
}


// ---- Kỳ MỚI từ 12/2026 (chốt 13/12) — dùng chung Theo dõi kiểm kê (Đã kiểm) + Thống kê Kiểm Kê của Guest ----
// Các kỳ trước 12/2026 (08..11/2026) giữ nguyên giao diện + dữ liệu bản cũ (công thức tinhUocTinhTruyThu ở trên).
export const KY_MOI_TU = "2026-12";
export const laKyMoi = (period) => !!period && String(period) >= KY_MOI_TU;

// Gắn số liệu data "Ver T12" (kết quả /ket-qua-kiem-ke-t12/da-kiem) vào từng dòng theo Mã shop (5 số); shop/tháng không có trong data -> null (ô để trống).
// Các cột chưa có rule (VX/VTYT/VPKM) để trống.
//  "Tổng giá trị kiểm kê" = Kiểm kê Non CL + Cân tồn Non CL + Truy thu thanh lý + (Kiểm kê Cắt liều + Cân tồn Cắt liều, chỉ tính khi < 0)
//  "Ước tính truy thu" = Tổng giá trị kiểm kê + Lũy kế (nhóm Long Châu)
export function ganSoLieuT12(rows, t12Da, nhom) {
  return rows.map((r) => {
    const o = (nhom === "long_chau" && t12Da && t12Da.shops && t12Da.shops[String(r.ma_shop || "").trim().padStart(5, "0")]) || {};
    const out = {
      ...r,
      gia_tri_non_cl: o.gia_tri_non_cl ?? null, can_ton_non_cl: o.can_ton_non_cl ?? null,
      gia_tri_cat_lieu: o.gia_tri_cat_lieu ?? null, can_ton_cat_lieu: o.can_ton_cat_lieu ?? null,
      luy_ke: o.luy_ke ?? null, truy_thu_thanh_ly: o.truy_thu_thanh_ly ?? null,
      kiem_ke_vx: null, kiem_ke_vtyt: null, kiem_ke_vpkm: null,
    };
    const k = ["gia_tri_non_cl", "can_ton_non_cl", "gia_tri_cat_lieu", "can_ton_cat_lieu", "luy_ke", "truy_thu_thanh_ly"];
    if (nhom === "long_chau" && k.some((x) => out[x] != null)) {
      const n = (x) => out[x] ?? 0;
      out.tong_gia_tri_kk = n("gia_tri_non_cl") + n("can_ton_non_cl") + n("truy_thu_thanh_ly") + Math.min(0, n("gia_tri_cat_lieu") + n("can_ton_cat_lieu"));
      out.uoc_tinh_truy_thu = out.tong_gia_tri_kk + n("luy_ke");
    } else {
      out.tong_gia_tri_kk = null;
      out.uoc_tinh_truy_thu = null;
    }
    return out;
  });
}

export const DK_CLEARED_KEYS_MOI = ["kiem_ke_vx", "kiem_ke_vtyt", "kiem_ke_vpkm"]; // chưa có rule -> không sắp xếp theo giá trị
// Sắp xếp bảng kỳ mới: cột Ước tính truy thu / Tổng giá trị kiểm kê theo giá trị mới; cột chưa có rule không sắp xếp
export function sortDaKiemRowsMoi(rows, sortKey, sortDir) {
  if (DK_CLEARED_KEYS_MOI.includes(sortKey)) return rows;
  if (sortKey === "uoc_tinh_truy_thu" || sortKey === "tong_gia_tri_kk") {
    return [...rows].sort((a, b) => ((a[sortKey] || 0) - (b[sortKey] || 0)) * (sortDir === "desc" ? -1 : 1));
  }
  return sortDaKiemRows(rows, sortKey, sortDir);
}
