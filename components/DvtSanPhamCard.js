import { useEffect, useRef, useState } from "react";
import { downloadDvtSanPham, getDvtSanPham, getUser, uploadDvtSanPham } from "../lib/api";

const so = (n) => (n || 0).toLocaleString("vi-VN");

// "Quản lý DVT" (chốt 29/12, CHỈ super_admin) — danh mục quy đổi đơn vị tính, cộng dồn theo cặp (mã sản phẩm, đơn vị tính).
export default function DvtSanPhamCard() {
  const [laSuperAdmin, setLaSuperAdmin] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }
  const [stat, setStat] = useState(null);
  const inputRef = useRef(null);
  const [dangTai, setDangTai] = useState(false);

  function reload() {
    getDvtSanPham().then(setStat).catch(() => {});
  }
  useEffect(() => {
    if (getUser()?.role !== "super_admin") return;
    setLaSuperAdmin(true);
    reload();
  }, []);

  if (!laSuperAdmin) return null;

  async function taiVe() {
    setDangTai(true);
    try {
      await downloadDvtSanPham();
    } catch (err) {
      setMsg({ ok: false, text: `❌ ${err.message || "Tải về thất bại"}` });
    } finally {
      setDangTai(false);
    }
  }

  async function onPick(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setBusy(true);
    setMsg(null);
    const xong = [];
    let tenFile = "";
    try {
      for (const f of files) {
        tenFile = f.name;
        xong.push(await uploadDvtSanPham(f));
      }
      const tong = (k) => xong.reduce((a, r) => a + r[k], 0);
      const cuoi = xong[xong.length - 1];
      const khac = tong("so_khac_ty_le");
      setMsg({
        ok: true,
        text: `✅ Đã đọc ${so(tong("so_dong"))} dòng từ ${files.length} file, thêm mới ${so(tong("so_moi"))} dòng (${so(tong("so_sp_moi"))} mã sản phẩm mới), `
          + `${so(tong("so_dong") - tong("so_moi"))} dòng trùng hoặc thiếu dữ liệu không ghi. Tổng đang có ${so(cuoi.tong_dong)} dòng của ${so(cuoi.so_san_pham)} mã sản phẩm.`
          + (khac ? ` Lưu ý: ${so(khac)} cặp đã có nhưng tỷ lệ trong file khác, vẫn giữ số cũ (vd ${xong.flatMap((r) => r.vi_du_khac).slice(0, 5).join("; ")}).` : ""),
      });
    } catch (err) {
      setMsg({
        ok: false,
        text: `❌ ${tenFile}: ${err.message || "Upload thất bại"}` + (xong.length ? ` (${xong.length} file trước đó đã nạp xong)` : ""),
      });
    } finally {
      setBusy(false);
      reload();
    }
  }

  const lichSu = stat?.lich_su || [];
  return (
    <div className="card">
      <div className="card-head" onClick={() => setOpen((v) => !v)} style={{ cursor: "pointer", userSelect: "none" }} title={open ? "Bấm để thu gọn" : "Bấm để mở"}>
        <h3>{open ? "▼" : "▶"} ⚖️ Quản lý DVT</h3>
        <span className="note">{stat?.tong_dong ? `${so(stat.tong_dong)} dòng · ${so(stat.so_san_pham)} mã sản phẩm` : "Chưa có dữ liệu"}</span>
      </div>
      <div className="card-body" style={{ padding: "16px 20px", display: open ? undefined : "none" }}>
        <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 12 }}>
          File <strong>.xlsx</strong> hoặc <strong>.csv</strong> có cột <strong>item_code, measure_unit_name, ratio, to_measure_unit_name</strong> (kèm item_name, level,
          measure_rate_name, is_default, is_sell_default nếu có). Chọn được nhiều file. Dữ liệu cộng dồn: chỉ thêm dòng có cặp mã sản phẩm + đơn vị tính chưa có,
          <strong> không sửa, không xóa dữ liệu cũ</strong>.
        </p>
        <input ref={inputRef} type="file" accept=".xlsx,.csv" multiple onChange={onPick} disabled={busy} style={{ display: "none" }} />
        <button type="button" className="upload-btn" disabled={busy} onClick={() => inputRef.current?.click()}>
          📤 {busy ? "Đang xử lý..." : "Cập nhật đơn vị tính"}
        </button>
        <button type="button" className="upload-btn" style={{ marginLeft: 10 }} disabled={busy || dangTai || !stat?.tong_dong} onClick={taiVe}>
          📥 {dangTai ? "Đang tải..." : "Tải dữ liệu tổng hợp"}
        </button>
        {msg && (
          <div style={{ marginTop: 14, borderRadius: 8, padding: "12px 16px", fontSize: 13, background: msg.ok ? "#EAF6E5" : "#FDEAEA", color: msg.ok ? "#33691E" : "var(--danger)" }}>
            {msg.text}
          </div>
        )}
        {lichSu.length > 0 && (
          <div style={{ marginTop: 16, maxHeight: 280, overflow: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead>
                <tr style={{ background: "#FAFAFA" }}>
                  {["Thời gian", "Người up", "Số dòng trong file", "Thêm mới", "File"].map((t) => (
                    <th key={t} style={{ padding: "8px 10px", textAlign: "left", borderBottom: "1px solid var(--border)", color: "var(--text-600)" }}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lichSu.map((x) => (
                  <tr key={x.id}>
                    {[x.uploaded_at ? new Date(x.uploaded_at).toLocaleString("vi-VN") : "", x.uploaded_by, so(x.so_dong), so(x.so_moi), x.filename].map((v, i) => (
                      <td key={i} style={{ padding: "7px 10px", borderBottom: "1px solid var(--border)", wordBreak: i === 4 ? "break-all" : undefined }}>{v}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
