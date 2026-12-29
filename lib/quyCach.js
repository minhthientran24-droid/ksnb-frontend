// Số lượng theo quy cách (Hộp / Vỉ / Viên...) của Kiểm kê RSA2. Quy đổi lấy từ "Tải lên dữ liệu" > "Quản lý DVT".
export const soVn = (n) => String(n).replace(".", ",");

// "2 Hộp + 3 Vỉ + 5 Viên"
export const chuQuyCach = (ds) => ds.map((x) => `${soVn(x.so_luong)} ${x.dvt}`).join(" + ");

// Dòng đã kiểm: liệt kê đủ các quy cách đã nhập, kèm tổng theo đơn vị gốc khi tổng khác với cái đã liệt kê
export function chuSoLuong(d) {
  const tong = `${soVn(d.so_luong)} ${d.dvt}`.trim();
  if (!d.chi_tiet?.length) return tong;
  return d.chi_tiet.length === 1 && d.chi_tiet[0].dvt === d.dvt ? tong : `${chuQuyCach(d.chi_tiet)} = ${tong}`;
}
