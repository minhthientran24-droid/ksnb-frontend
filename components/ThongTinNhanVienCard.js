import { useEffect, useRef, useState } from "react";
import { getThongTinNhanVien, uploadThongTinNhanVien, downloadThongTinNhanVien, getThongTinRsm, uploadThongTinRsm, downloadThongTinRsm } from "../lib/api";

const so = (n) => (n || 0).toLocaleString("vi-VN");

// File RSM / PRSM theo Vùng (chốt 27/12) — nút upload thứ 2 trong thẻ, upload = THAY THẾ file cũ.
function RsmPrsmUpload() {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }
  const [info, setInfo] = useState(null);
  const inputRef = useRef(null);

  function reload() {
    getThongTinRsm().then((r) => setInfo(r.file)).catch(() => {});
  }
  useEffect(() => { reload(); }, []);

  async function onPick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (info && !confirm(`Upload "${file.name}" sẽ XÓA file đang dùng (${info.filename}) và thay bằng file mới. Tiếp tục?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await uploadThongTinRsm(file);
      const thieu = r.vung_thieu?.length ? ` Chưa có RSM/PRSM cho vùng: ${r.vung_thieu.join(", ")}.` : "";
      setMsg({ ok: true, text: `✅ Đã cập nhật RSM/PRSM: ${so(r.so_dong)} dòng.${thieu}` });
      reload();
    } catch (err) {
      setMsg({ ok: false, text: `❌ ${err.message || "Upload thất bại"}${info ? " — dữ liệu cũ vẫn giữ nguyên." : ""}` });
    } finally {
      setBusy(false);
    }
  }

  async function onDownload() {
    try { await downloadThongTinRsm(info.filename); } catch (err) { alert(err.message || "Tải file thất bại"); }
  }

  return (
    <div style={{ marginTop: 20, paddingTop: 16, borderTop: "1px solid var(--border)" }}>
      <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 12 }}>
        <strong>RSM / PRSM theo vùng</strong> (.csv hoặc .xlsx) gồm các cột <em>Vùng phụ trách, Tên RSM, Email RSM, Tên PRSM, Email PRSM</em>.
        Hiện ở thông tin shop theo vùng của shop. Upload file mới sẽ <strong>thay thế hoàn toàn</strong> file cũ.
      </p>
      <input ref={inputRef} type="file" accept=".csv,.xlsx" onChange={onPick} disabled={busy} style={{ display: "none" }} />
      <button type="button" className="upload-btn" disabled={busy} onClick={() => inputRef.current?.click()}>
        📤 {busy ? "Đang xử lý..." : "Tải lên file RSM / PRSM"}
      </button>
      {msg && (
        <div style={{ marginTop: 14, borderRadius: 8, padding: "12px 16px", fontSize: 13, background: msg.ok ? "#EAF6E5" : "#FDEAEA", color: msg.ok ? "#33691E" : "var(--danger)" }}>
          {msg.text}
        </div>
      )}
      {info && (
        <div style={{ marginTop: 16, fontSize: 13, color: "var(--text-600)", display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
          <span>
            Đang dùng: <strong style={{ color: "var(--text-900)", wordBreak: "break-all" }}>{info.filename}</strong>
            {info.uploaded_at ? ` · ${new Date(info.uploaded_at).toLocaleString("vi-VN")}` : ""}
            {info.uploaded_by ? ` · ${info.uploaded_by}` : ""}
          </span>
          <button type="button" className="fbtn" onClick={onDownload}>📥 Tải file đang dùng</button>
        </div>
      )}
    </div>
  );
}

// "Thông tin nhân viên" (chốt 27/12) — nguồn dữ liệu riêng của tab "Tra cứu thông tin Ver2". Upload = THAY THẾ file cũ.
export default function ThongTinNhanVienCard() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }
  const [info, setInfo] = useState(null);
  const inputRef = useRef(null);

  function reload() {
    getThongTinNhanVien().then((r) => setInfo(r.file)).catch(() => {});
  }
  useEffect(() => { reload(); }, []);

  async function onPick(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (info && !confirm(`Upload "${file.name}" sẽ XÓA file đang dùng (${info.filename}, ${so(info.so_dong)} dòng) và thay bằng file mới. Tiếp tục?`)) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await uploadThongTinNhanVien(file);
      setMsg({ ok: true, text: `✅ Đã cập nhật: ${so(r.so_dong)} dòng của ${so(r.so_shop)} shop.` });
      reload();
    } catch (err) {
      setMsg({ ok: false, text: `❌ ${err.message || "Upload thất bại"}${info ? " — dữ liệu cũ vẫn giữ nguyên." : ""}` });
    } finally {
      setBusy(false);
    }
  }

  async function onDownload() {
    try { await downloadThongTinNhanVien(info.filename); } catch (err) { alert(err.message || "Tải file thất bại"); }
  }

  return (
    <div className="card">
      <div className="card-head" onClick={() => setOpen((v) => !v)} style={{ cursor: "pointer", userSelect: "none" }} title={open ? "Bấm để thu gọn" : "Bấm để mở"}>
        <h3>{open ? "▼" : "▶"} 👥 Thông tin nhân viên</h3>
        <span className="note">{info ? `${so(info.so_dong)} dòng · ${so(info.so_shop)} shop` : "Chưa có dữ liệu"}</span>
      </div>
      <div className="card-body" style={{ padding: "16px 20px", display: open ? undefined : "none" }}>
        <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 12 }}>
          Dữ liệu cho tab <strong>Tra cứu thông tin Ver2</strong> (tách riêng, không dùng chung dữ liệu cũ). File <strong>Skill_DS_NV</strong> (.xlsx)
          gồm các cột <em>stt, shop_code, shop_name, trang_thai_shop, tinh, region_name, area_name, asm_name, email_asm, sdt_asm, chuc_danh, ho_ten, email, so_dien_thoai</em>.
          Shop <em>Ngừng hoạt động</em> không hiện ở tra cứu. Upload file mới sẽ <strong>thay thế hoàn toàn</strong> file cũ.
        </p>
        <input ref={inputRef} type="file" accept=".xlsx" onChange={onPick} disabled={busy} style={{ display: "none" }} />
        <button type="button" className="upload-btn" disabled={busy} onClick={() => inputRef.current?.click()}>
          📤 {busy ? "Đang xử lý..." : "Tải lên file Thông tin nhân viên"}
        </button>
        {msg && (
          <div style={{ marginTop: 14, borderRadius: 8, padding: "12px 16px", fontSize: 13, background: msg.ok ? "#EAF6E5" : "#FDEAEA", color: msg.ok ? "#33691E" : "var(--danger)" }}>
            {msg.text}
          </div>
        )}
        {info && (
          <div style={{ marginTop: 16, fontSize: 13, color: "var(--text-600)", display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center" }}>
            <span>
              Đang dùng: <strong style={{ color: "var(--text-900)", wordBreak: "break-all" }}>{info.filename}</strong>
              {info.uploaded_at ? ` · ${new Date(info.uploaded_at).toLocaleString("vi-VN")}` : ""}
              {info.uploaded_by ? ` · ${info.uploaded_by}` : ""}
            </span>
            <button type="button" className="fbtn" onClick={onDownload}>📥 Tải file đang dùng</button>
          </div>
        )}
        <RsmPrsmUpload />
      </div>
    </div>
  );
}
