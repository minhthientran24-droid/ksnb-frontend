import { useEffect, useRef, useState } from "react";
import { getEhoAllshop } from "../lib/api";

// Tab "Theo dõi Kiểm kê All shop" của menu "Đồng bộ EHO" (chốt 10/12) — phiếu Kiểm kê All shop (mọi trạng thái, mọi kho, từ 01/12/2026) đồng bộ từ EHO
// bằng nút "Đồng bộ dữ liệu EHO" ở Trang chủ. Hiện chỉ xem/lọc; các rule theo dõi sẽ bổ sung sau. (Các cột tổng giá trị/chênh lệch trong danh sách EHO
// luôn = 0 nên không hiển thị; backend vẫn lưu.)
const STATUS_COLOR = { 0: ["#FFF4D6", "#8a5a00"], 1: ["#EDE7FB", "#5B3FA8"], 2: ["#E6F6E1", "#2f6b1a"], 4: ["#E3F0FF", "#1B5FB5"] };
function fmtDT(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : "-";
}
function fmtD(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "-";
}
// Thời điểm đồng bộ là giờ UTC có múi giờ (khác các giờ của phiếu — giờ Việt Nam không kèm múi giờ) -> đổi sang giờ máy người xem
function fmtSync(iso) {
  const d = iso ? new Date(iso) : null;
  return !d || Number.isNaN(d.getTime()) ? "-" : d.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}
const lbl = { fontSize: 11.5, fontWeight: 600, color: "var(--text-600)", display: "block", marginBottom: 5 };
const EMPTY = { q: "", status: "", whs: "", from: "", to: "" };

export default function AllshopTab() {
  const [form, setForm] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [data, setData] = useState({ total: 0, rows: [], trang_thai: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const reqId = useRef(0);

  useEffect(() => {
    const id = ++reqId.current;
    setLoading(true);
    setError("");
    getEhoAllshop({ q: applied.q, status: applied.status, whs: applied.whs, tu_ngay: applied.from, den_ngay: applied.to, skip: (page - 1) * pageSize, limit: pageSize })
      .then((r) => { if (id === reqId.current) setData(r); })
      .catch((e) => { if (id === reqId.current) setError(e.message || "Không tải được dữ liệu"); })
      .finally(() => { if (id === reqId.current) setLoading(false); });
  }, [applied, page, pageSize]);

  const setK = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const search = () => { setPage(1); setApplied({ ...form }); };
  const reset = () => { setForm(EMPTY); setPage(1); setApplied(EMPTY); };
  const totalPages = Math.max(1, Math.ceil((data.total || 0) / pageSize));
  const pageNums = [];
  for (let p = Math.max(1, page - 2); p <= Math.min(totalPages, page + 2); p++) pageNums.push(p);

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
        <h3>Theo dõi Kiểm kê All shop</h3>
        <span style={{ fontSize: 12.5, color: "var(--text-600)" }}>
          {data.tong_so_phieu ? <>Đã đồng bộ <b>{(data.tong_so_phieu || 0).toLocaleString("vi-VN")}</b> phiếu (từ 01/12/2026) · Đồng bộ lần cuối: <b>{fmtSync(data.dong_bo_lan_cuoi)}</b>{data.dong_bo_boi && <> · Người đồng bộ: <b>{data.dong_bo_boi}</b></>}</> : "Chưa có dữ liệu — bấm \"Đồng bộ dữ liệu EHO\" ở Trang chủ để kéo phiếu Kiểm kê All shop từ EHO."}
        </span>
      </div>
      <div className="card-body" style={{ padding: "12px 16px" }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 12, padding: "12px 14px", background: "#F7FAFF", border: "1px solid var(--border)", borderRadius: 8 }}
          onKeyDown={(e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") search(); }}>
          <div><label style={lbl}>Mã phiếu / Shop</label>
            <input className="finput" placeholder="ICR… / mã shop / tên shop" value={form.q} onChange={(e) => setK("q", e.target.value)} style={{ width: 230 }} />
          </div>
          <div><label style={lbl}>Trạng thái</label>
            <select className="finput" value={form.status} onChange={(e) => setK("status", e.target.value)} style={{ width: 170 }}>
              <option value="">Tất cả</option>
              {(data.trang_thai || []).map((t) => <option key={String(t.ma)} value={t.ma}>{t.ten} ({(t.so || 0).toLocaleString("vi-VN")})</option>)}
            </select>
          </div>
          <div><label style={lbl}>Kho</label>
            <input className="finput" placeholder="VD hàng thường, thanh lý..." value={form.whs} onChange={(e) => setK("whs", e.target.value)} style={{ width: 190 }} />
          </div>
          <div><label style={lbl}>Ngày tạo từ ngày</label>
            <input type="date" className="finput" min="2026-12-01" value={form.from} onChange={(e) => setK("from", e.target.value)} />
          </div>
          <div><label style={lbl}>Đến ngày</label>
            <input type="date" className="finput" value={form.to} onChange={(e) => setK("to", e.target.value)} />
          </div>
          <button className="login-btn" style={{ width: "auto", padding: "8px 22px", opacity: loading ? 0.6 : 1 }} disabled={loading} onClick={search}>{loading ? "Đang tìm..." : "🔍 Tìm kiếm"}</button>
          <button className="fbtn" onClick={reset} disabled={loading}>Xóa</button>
          <span style={{ fontSize: 12.5, color: "var(--text-600)", marginLeft: "auto" }}>{loading ? "Đang tải..." : `${(data.total || 0).toLocaleString("vi-VN")} phiếu`}</span>
        </div>

        {error && <div className="placeholder-box" style={{ color: "var(--danger)" }}>{error}</div>}

        <div style={{ overflowX: "auto" }}>
          <table style={{ minWidth: 1250, fontSize: 12.5 }}>
            <thead>
              <tr>
                {["STT", "Trạng thái", "Mã phiếu", "Shop", "Kho", "Thời hạn", "Ngày tạo", "Người tạo", "Cập nhật lần cuối", "Người cập nhật"].map((h) => (
                  <th key={h} style={{ fontSize: 10.5, paddingTop: 8, paddingBottom: 8 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 && !loading && (
                <tr><td colSpan={10} style={{ textAlign: "center", color: "var(--text-400)" }}>Không có phiếu nào khớp.</td></tr>
              )}
              {data.rows.map((r, i) => {
                const sc = STATUS_COLOR[r.status] || ["#EEF1F6", "#44506b"];
                return (
                  <tr key={r.code}>
                    <td>{(page - 1) * pageSize + i + 1}</td>
                    <td><span style={{ background: sc[0], color: sc[1], borderRadius: 10, padding: "2px 9px", fontWeight: 600, whiteSpace: "nowrap" }}>{r.status_name || "-"}</span></td>
                    <td style={{ whiteSpace: "nowrap", color: "var(--blue-accent, #2F6FED)", fontWeight: 600 }}>{r.code}</td>
                    <td style={{ textAlign: "left" }}>{r.shop_code}{r.shop_name ? ` - ${r.shop_name}` : ""}</td>
                    <td style={{ textAlign: "left" }}>{r.whs_name || r.whs_code || "-"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{fmtD(r.from_date)} - {fmtD(r.to_date)}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{fmtDT(r.creation_time)}</td>
                    <td style={{ textAlign: "left" }}>{r.created_by ? `${r.created_by} - ${r.created_by_name || ""}` : "-"}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{fmtDT(r.last_modification_time)}</td>
                    <td style={{ textAlign: "left" }}>{r.last_modification_by ? `${r.last_modification_by} - ${r.last_modification_by_name || ""}` : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div style={{ display: "flex", gap: 8, alignItems: "center", justifyContent: "flex-end", flexWrap: "wrap", marginTop: 12, fontSize: 12.5 }}>
          <span>Số dòng/trang</span>
          <select className="finput" value={pageSize} onChange={(e) => { setPageSize(Number(e.target.value)); setPage(1); }} style={{ width: 80 }}>
            {[20, 50, 100, 200].map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
          <button className="fbtn" disabled={page <= 1} onClick={() => setPage(page - 1)}>‹</button>
          {pageNums[0] > 1 && <span>…</span>}
          {pageNums.map((p) => (
            <button key={p} className="fbtn" style={p === page ? { background: "var(--navy-800)", color: "#fff" } : undefined} onClick={() => setPage(p)}>{p}</button>
          ))}
          {pageNums[pageNums.length - 1] < totalPages && <span>… {totalPages.toLocaleString("vi-VN")}</span>}
          <button className="fbtn" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>›</button>
        </div>
      </div>
    </div>
  );
}
