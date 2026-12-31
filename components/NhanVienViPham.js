// "Nhân Viên Vi phạm" của form Ghi nhận case (chốt 31/12): nhiều người / case, bấm "+ Thêm nhân viên".
// Gõ Mã NV hoặc email rồi Tab -> tự nạp thông tin (nguồn "Thông tin nhân viên"). Không tra được thì giữ chữ đã gõ.
import { timNhanVienViPham } from "../lib/api";

let dem = 0;
const dongMoi = (them) => ({ _k: `nv${Date.now()}-${dem++}`, text: "", ...them });

export function nhanNhanVien(p) {
  if (p.ho_ten) return p.ma_nv ? `${p.ma_nv} - ${p.ho_ten}` : p.ho_ten;
  return p.ma_nv || p.email || p.text || "";
}

// Case đã lưu -> các dòng trên form (case cũ chỉ có 1 chuỗi chữ tự do).
export function rowsTuCase(c) {
  const ds = c.nhan_vien_ds || [];
  if (ds.length) return ds.map((p) => dongMoi({ ...p, text: nhanNhanVien(p) }));
  return c.nhan_vien_vi_pham ? [dongMoi({ text: c.nhan_vien_vi_pham })] : [];
}

const DONG_TRONG = { _k: "nv-dau", text: "" };

export default function NhanVienViPham({ rows, setForm }) {
  const ds = rows.length ? rows : [DONG_TRONG];

  // Luôn cập nhật theo _k trên state mới nhất: tra cứu trả về sau khi người dùng đã sang ô khác.
  const doi = (k, fn) => setForm((f) => {
    const cu = f.nhan_vien_ds.length ? f.nhan_vien_ds : [DONG_TRONG];
    return { ...f, nhan_vien_ds: cu.map((r) => (r._k === k ? fn(r) : r)) };
  });

  async function tra(r) {
    const q = r.text.trim();
    if (!q || r.ho_ten || r._tt) return;
    doi(r._k, (x) => ({ ...x, _tt: "dang" }));
    let moi;
    try {
      const res = await timNhanVienViPham(q);
      moi = res.found ? { ...res.nhan_vien, text: nhanNhanVien(res.nhan_vien) } : { _tt: "khong" };
    } catch (e) {
      moi = { _tt: "loi" };
    }
    // người dùng đã sửa ô trong lúc chờ -> bỏ kết quả cũ
    doi(r._k, (x) => (x.text.trim() === q ? { _k: x._k, text: x.text, ...moi } : x));
  }

  return (
    <div style={{ marginTop: 12 }}>
      <label style={{ fontSize: 12, fontWeight: 600, color: "var(--text-600)", display: "block", marginBottom: 5 }}>Nhân Viên Vi phạm</label>
      {ds.map((r) => (
        <div key={r._k} style={{ marginBottom: 8 }}>
          <div style={{ display: "flex", gap: 6, alignItems: "center", maxWidth: 520 }}>
            <input
              className="finput" style={{ flex: 1, minWidth: 0 }} value={r.text} placeholder="Gõ mã NV hoặc email rồi bấm Tab..."
              onChange={(e) => { const text = e.target.value; doi(r._k, (x) => ({ _k: x._k, text })); }}
              onBlur={() => tra(r)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); tra(r); } }}
            />
            {ds.length > 1 && (
              <button type="button" className="fbtn danger" title="Bỏ nhân viên này"
                onClick={() => setForm((f) => ({ ...f, nhan_vien_ds: f.nhan_vien_ds.filter((x) => x._k !== r._k) }))}>✕</button>
            )}
          </div>
          <div style={{ fontSize: 11.5, marginTop: 3, color: "var(--text-600)" }}>
            {r.ho_ten && <>✅ {[r.chuc_danh, [r.ma_shop, r.ten_shop].filter(Boolean).join(" - "), r.vung, r.email].filter(Boolean).join(" · ")}</>}
            {r._tt === "dang" && "Đang tra cứu..."}
            {r._tt === "khong" && <span style={{ color: "var(--orange)" }}>⚠️ Không thấy nhân viên này — sẽ lưu đúng chữ đã gõ.</span>}
            {r._tt === "loi" && <span style={{ color: "var(--danger)" }}>❌ Tra cứu lỗi — sẽ thử lại khi lưu.</span>}
          </div>
        </div>
      ))}
      <button type="button" className="fbtn" style={{ fontWeight: 700 }}
        onClick={() => setForm((f) => ({ ...f, nhan_vien_ds: [...(f.nhan_vien_ds.length ? f.nhan_vien_ds : [DONG_TRONG]), dongMoi()] }))}>
        + Thêm nhân viên
      </button>
    </div>
  );
}
