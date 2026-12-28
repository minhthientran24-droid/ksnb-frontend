import { useEffect, useRef, useState } from "react";
import { getTonKhoVx, uploadTonKhoVx } from "../lib/api";

const so = (n) => (n || 0).toLocaleString("vi-VN");
const ngayVn = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

function homNay() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// "Cập nhật tồn kho VX" (chốt 28/12) — chọn ngày rồi tải file. Tick "Cộng dồn" (mặc định): thêm vào dữ liệu ngày đó;
// bỏ tick: thay thế dữ liệu của ngày đó.
export default function TonKhoVxCard() {
  const [open, setOpen] = useState(false);
  const [ngay, setNgay] = useState(homNay);
  const [congDon, setCongDon] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }
  const [ds, setDs] = useState([]);
  const inputRef = useRef(null);

  function reload() {
    getTonKhoVx().then((r) => setDs(r.ngay || [])).catch(() => {});
  }
  useEffect(() => { reload(); }, []);

  async function onPick(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length || !ngay) return;
    const cu = ds.find((x) => x.ngay === ngay);
    if (!congDon && cu && !confirm(`THAY THẾ sẽ XÓA ${so(cu.so_dong)} dòng đang có của ngày ${ngayVn(ngay)} và ghi bằng file mới. Tiếp tục?`)) return;
    setBusy(true);
    setMsg(null);
    const xong = [];
    let tenFile = "";
    try {
      for (let i = 0; i < files.length; i++) {
        tenFile = files[i].name;
        // Chọn nhiều file ở chế độ thay thế: file đầu thay thế, các file sau cộng vào (không xoá lẫn nhau).
        const r = await uploadTonKhoVx(files[i], ngay, congDon || i > 0);
        xong.push(r);
      }
      const dong = xong.reduce((a, r) => a + r.so_dong, 0);
      const capNhat = xong.reduce((a, r) => a + r.cap_nhat, 0);
      const daXoa = xong.reduce((a, r) => a + r.da_xoa, 0);
      const lech = [...new Set(xong.flatMap((r) => r.ngay_snapshot))].filter((d) => d !== ngay);
      setMsg({
        ok: true,
        text: `✅ Ngày ${ngayVn(ngay)}: đã nạp ${so(dong)} dòng từ ${files.length} file`
          + (daXoa ? `, thay cho ${so(daXoa)} dòng cũ` : "")
          + (capNhat ? `, trong đó ${so(capNhat)} dòng đã có được cập nhật số mới` : "")
          + `. Ngày này đang có ${so(xong[xong.length - 1].tong_ngay)} dòng.`
          + (lech.length ? ` ⚠️ Lưu ý: số liệu trong file chụp ngày ${lech.map(ngayVn).join(", ")}, khác ngày bạn chọn.` : ""),
      });
    } catch (err) {
      setMsg({
        ok: false,
        text: `❌ ${tenFile}: ${err.message || "Upload thất bại"}` + (xong.length ? ` (${xong.length} file trước đó đã nạp xong)` : " — dữ liệu cũ vẫn giữ nguyên."),
      });
    } finally {
      setBusy(false);
      reload();
    }
  }

  return (
    <div className="card">
      <div className="card-head" onClick={() => setOpen((v) => !v)} style={{ cursor: "pointer", userSelect: "none" }} title={open ? "Bấm để thu gọn" : "Bấm để mở"}>
        <h3>{open ? "▼" : "▶"} 💉 Cập nhật tồn kho VX</h3>
        <span className="note">{ds.length ? `Mới nhất: ${ngayVn(ds[0].ngay)} · ${so(ds[0].so_dong)} dòng` : "Chưa có dữ liệu"}</span>
      </div>
      <div className="card-body" style={{ padding: "16px 20px", display: open ? undefined : "none" }}>
        <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 12 }}>
          File <strong>Shop_Inventory_Query</strong> (.xlsx hoặc .csv) gồm các cột <em>ma_shop, ma_kho, ma_san_pham, ten_san_pham, nganh_hang,
          product_item_code, so_lo, han_su_dung, don_vi_nho_nhat, ton_kho, da_giu, di_duong, ngay_snapshot</em>. Chọn được nhiều file một lần.
        </p>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", alignItems: "center", marginBottom: 12, fontSize: 13 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <strong>Ngày dữ liệu</strong>
            <input type="date" value={ngay} onChange={(e) => setNgay(e.target.value)} disabled={busy}
              style={{ padding: "7px 10px", border: "1.5px solid var(--border)", borderRadius: 8, fontSize: 13 }} />
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 7, cursor: "pointer" }}>
            <input type="checkbox" checked={congDon} onChange={(e) => setCongDon(e.target.checked)} disabled={busy} style={{ width: 16, height: 16 }} />
            <strong>Cộng dồn</strong>
          </label>
        </div>
        <div style={{ fontSize: 12.5, marginBottom: 12, color: congDon ? "var(--text-600)" : "var(--danger)" }}>
          {congDon
            ? "Thêm vào dữ liệu của ngày đã chọn; dòng đã có (cùng kho, mã item, lô) được cập nhật số mới, không nhân đôi."
            : "THAY THẾ: xóa toàn bộ dữ liệu của ngày đã chọn rồi ghi bằng file mới. Ngày khác giữ nguyên."}
        </div>
        <input ref={inputRef} type="file" accept=".xlsx,.csv" multiple onChange={onPick} disabled={busy} style={{ display: "none" }} />
        <button type="button" className="upload-btn" disabled={busy || !ngay} onClick={() => inputRef.current?.click()}>
          📤 {busy ? "Đang xử lý..." : "Cập nhật tồn kho VX"}
        </button>
        {msg && (
          <div style={{ marginTop: 14, borderRadius: 8, padding: "12px 16px", fontSize: 13, background: msg.ok ? "#EAF6E5" : "#FDEAEA", color: msg.ok ? "#33691E" : "var(--danger)" }}>
            {msg.text}
          </div>
        )}
        {ds.length > 0 && (
          <div style={{ marginTop: 16, maxHeight: 280, overflow: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
              <thead>
                <tr style={{ background: "#FAFAFA" }}>
                  {["Ngày dữ liệu", "Số shop", "Số dòng", "Lần cập nhật gần nhất"].map((t) => (
                    <th key={t} style={{ padding: "8px 10px", textAlign: "left", borderBottom: "1px solid var(--border)", color: "var(--text-600)" }}>{t}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ds.map((x) => (
                  <tr key={x.ngay}>
                    {[
                      ngayVn(x.ngay), so(x.so_shop), so(x.so_dong),
                      `${x.uploaded_at ? new Date(x.uploaded_at).toLocaleString("vi-VN") : ""}${x.uploaded_by ? ` · ${x.uploaded_by}` : ""} · ${x.filename}`,
                    ].map((v, i) => (
                      <td key={i} style={{ padding: "7px 10px", borderBottom: "1px solid var(--border)", wordBreak: i === 3 ? "break-all" : undefined }}>{v}</td>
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
