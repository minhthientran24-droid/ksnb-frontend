import { useEffect, useState } from "react";
import { getDuLieuGpp, taiFileGpp, uploadFileGpp } from "../lib/api";

const O_FILE = [
  { o: "dia_chi", ten: "Địa chỉ GPP", accept: ".xlsx" },
  { o: "rc4_v6", ten: "Phần mềm nhiệt kế RC4 – V6.4.4", accept: ".exe,.msi,.zip,.rar" },
  { o: "rc4_v8", ten: "Phần mềm nhiệt kế RC4 – V8.0.7.7", accept: ".exe,.msi,.zip,.rar" },
];
const mb = (n) => (n >= 1048576 ? `${(n / 1048576).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

// "Dữ Liệu hỗ trợ GPP" (chốt 29/12) — mỗi ô giữ 1 file, tải file mới thì thay file cũ.
export default function DuLieuGppCard() {
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState({});
  const [dang, setDang] = useState(null); // { o, pt }
  const [msg, setMsg] = useState(null); // { ok, text }

  function reload() {
    getDuLieuGpp().then(setFiles).catch(() => {});
  }
  useEffect(reload, []);

  async function onPick(o, e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMsg(null);
    setDang({ o, pt: 0 });
    try {
      const info = await uploadFileGpp(o, file, (pt) => setDang({ o, pt }));
      setMsg({ ok: true, text: `✅ Đã tải lên ${info.filename}${info.so_shop ? ` (${info.so_shop.toLocaleString("vi-VN")} shop)` : ""}.` });
    } catch (err) {
      setMsg({ ok: false, text: `❌ ${file.name}: ${err.message || "Tải lên thất bại"}` });
    } finally {
      setDang(null);
      reload();
    }
  }

  async function taiVe(o) {
    setMsg(null);
    try {
      await taiFileGpp(o);
    } catch (err) {
      setMsg({ ok: false, text: `❌ ${err.message || "Tải về thất bại"}` });
    }
  }

  const soCo = O_FILE.filter((x) => files[x.o]).length;
  return (
    <div className="card">
      <div className="card-head" onClick={() => setOpen((v) => !v)} style={{ cursor: "pointer", userSelect: "none" }} title={open ? "Bấm để thu gọn" : "Bấm để mở"}>
        <h3>{open ? "▼" : "▶"} 🏥 Dữ Liệu hỗ trợ GPP</h3>
        <span className="note">{soCo ? `${soCo}/${O_FILE.length} file` : "Chưa có dữ liệu"}</span>
      </div>
      <div className="card-body" style={{ padding: "16px 20px", display: open ? undefined : "none" }}>
        <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 4 }}>Mỗi mục giữ 1 file, tải file mới lên thì thay file cũ.</p>
        {O_FILE.map(({ o, ten, accept }) => {
          const f = files[o];
          return (
            <div key={o} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, padding: "12px 0", borderBottom: "1px solid var(--border)" }}>
              <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                <div style={{ fontSize: 13.5, fontWeight: 600 }}>{ten}</div>
                <div style={{ fontSize: 12, color: "var(--text-600)", wordBreak: "break-word" }}>
                  {f
                    ? `${f.filename} · ${mb(f.size)}${f.so_shop ? ` · ${f.so_shop.toLocaleString("vi-VN")} shop` : ""} · ${new Date(f.uploaded_at).toLocaleString("vi-VN")} · ${f.uploaded_by}`
                    : "Chưa có file"}
                </div>
              </div>
              <label className="upload-btn" style={{ cursor: dang ? "default" : "pointer", opacity: dang ? 0.6 : 1 }}>
                📤 {dang?.o === o ? `Đang tải lên ${dang.pt}%` : "Tải lên"}
                <input type="file" accept={accept} disabled={!!dang} onChange={(e) => onPick(o, e)} style={{ display: "none" }} />
              </label>
              <button type="button" className="upload-btn" disabled={!f || !!dang} onClick={() => taiVe(o)}>📥 Tải về</button>
            </div>
          );
        })}
        {msg && (
          <div style={{ marginTop: 14, borderRadius: 8, padding: "12px 16px", fontSize: 13, background: msg.ok ? "#EAF6E5" : "#FDEAEA", color: msg.ok ? "#33691E" : "var(--danger)" }}>
            {msg.text}
          </div>
        )}
      </div>
    </div>
  );
}
