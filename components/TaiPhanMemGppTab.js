import { useEffect, useState } from "react";
import { getPhanMemGpp, taiFileGpp } from "../lib/api";

// Tab "Tải phần mềm" (chốt 29/12) — file do admin tải lên ở "Tải lên dữ liệu" > "Dữ Liệu hỗ trợ GPP".
const PHAN_MEM = [
  { o: "rc4_v6", ten: "Nhiệt kế RC4 – V6.4.4" },
  { o: "rc4_v8", ten: "Nhiệt kế RC4 – V8.0.7.7" },
];

export default function TaiPhanMemGppTab() {
  const [files, setFiles] = useState(null);
  const [loi, setLoi] = useState("");

  useEffect(() => {
    getPhanMemGpp().then(setFiles).catch((e) => setLoi(e.message || "Không tải được danh sách phần mềm"));
  }, []);

  async function taiVe(o) {
    setLoi("");
    try {
      await taiFileGpp(o);
    } catch (e) {
      setLoi(e.message || "Tải về thất bại");
    }
  }

  return (
    <div className="card">
      <div className="card-head">
        <h3>Tải phần mềm</h3>
      </div>
      <div className="card-body" style={{ padding: "4px 16px 14px" }}>
        {PHAN_MEM.map(({ o, ten }) => {
          const f = files?.[o];
          return (
            <div key={o} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, padding: "14px 0", borderBottom: "1px solid var(--border)" }}>
              <div style={{ flex: "1 1 200px", minWidth: 0 }}>
                <div style={{ fontSize: 14.5, fontWeight: 700 }}>{ten}</div>
                <div style={{ fontSize: 12.5, color: "var(--text-600)", wordBreak: "break-word" }}>
                  {f ? `${f.filename} · ${(f.size / 1048576).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB` : files ? "Chưa có file" : loi ? "" : "Đang tải..."}
                </div>
              </div>
              <button type="button" className="gpp-nut" style={{ minHeight: 40 }} disabled={!f} onClick={() => taiVe(o)}>📥 Tải về</button>
            </div>
          );
        })}
        {loi && <div style={{ marginTop: 12, fontSize: 13, color: "var(--danger)" }}>{loi}</div>}
      </div>
    </div>
  );
}
