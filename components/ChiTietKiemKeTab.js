import { useEffect, useRef, useState } from "react";
import { chiTietStatus, chiTietRows, chiTietExport } from "../lib/api";
import { agentCall } from "../lib/ehoAgent";
import { launchEhoAgent } from "../lib/ehoAgentLaunch";
import { dongBoChiTiet, agentCuHon, CHI_TIET_MIN_AGENT, KHO_THANH_LY } from "../lib/ehoChiTiet";

// Tab "Chi tiết kiểm kê All kho" của menu "Đồng bộ EHO" (chốt 25/12) — từng dòng sản phẩm của phiếu Kiểm kê All shop Hoàn tất.
// Đồng bộ kho thanh lý trước; các loại kho khác chọn ở ô "Loại kho" rồi bấm Đồng bộ khi rảnh.
const vn = (n) => (n === null || n === undefined ? "-" : Number(n).toLocaleString("vi-VN", { maximumFractionDigits: 3 }));
function fmtDT(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}` : "-";
}
function fmtD(iso) {
  const m = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : "-";
}
const lbl = { fontSize: 11.5, fontWeight: 600, color: "var(--text-600)", display: "block", marginBottom: 5 };
const EMPTY = { q: "", sp: "", loai_dong: "", tu_ngay: "", den_ngay: "" };
const AGENT_ZIP = "/downloads/EHO-Agent-Setup-2.8.zip";

export default function ChiTietKiemKeTab() {
  const [loaiKho, setLoaiKho] = useState(KHO_THANH_LY);
  const [st, setSt] = useState(null); // {loai_kho: [...], dong_bo_lan_cuoi}
  const [form, setForm] = useState(EMPTY);
  const [applied, setApplied] = useState(EMPTY);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const [data, setData] = useState({ total: 0, rows: [] });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [sync, setSync] = useState(null); // {phieu, dong, conLai} khi đang đồng bộ
  const [msg, setMsg] = useState(null); // {type, text, agent?}
  const [exporting, setExporting] = useState(false);
  const [tick, setTick] = useState(0);
  const reqId = useRef(0);
  const cancel = useRef(false);
  const alive = useRef(true);

  const loadStatus = () => chiTietStatus().then((r) => { if (alive.current) setSt(r); }).catch(() => {});
  useEffect(() => {
    alive.current = true;
    loadStatus();
    return () => { alive.current = false; cancel.current = true; };
  }, []);

  useEffect(() => {
    const id = ++reqId.current;
    setLoading(true);
    setError("");
    chiTietRows({ ...applied, loai_kho: loaiKho, skip: (page - 1) * pageSize, limit: pageSize })
      .then((r) => { if (id === reqId.current) setData(r); })
      .catch((e) => { if (id === reqId.current) setError(e.message || "Không tải được dữ liệu"); })
      .finally(() => { if (id === reqId.current) setLoading(false); });
  }, [applied, page, pageSize, loaiKho, tick]);

  const dsKho = st?.loai_kho || [];
  const tong = dsKho.filter((k) => !loaiKho || k.ten === loaiKho).reduce((a, k) => ({ tong_phieu: a.tong_phieu + k.tong_phieu, da_lay: a.da_lay + k.da_lay, so_dong: a.so_dong + k.so_dong }), { tong_phieu: 0, da_lay: 0, so_dong: 0 });
  const conThieu = tong.tong_phieu - tong.da_lay;

  async function handleSync() {
    setMsg(null);
    if (!loaiKho && !window.confirm(`Lấy chi tiết TẤT CẢ loại kho: còn ${vn(conThieu)} phiếu, kho hàng thường rất nhiều dòng nên sẽ chạy lâu (có thể hàng giờ). Tiếp tục?`)) return;
    // 1) Agent + đăng nhập EHO
    let ping;
    try {
      ping = await agentCall("/ping", { timeoutMs: 4000 });
    } catch (e) {
      launchEhoAgent();
      setMsg({ type: "warn", text: "Chưa thấy EHO Agent trên máy này — em vừa gọi khởi động, đợi vài giây rồi bấm Đồng bộ lại. Máy chưa cài thì tải file cài.", agent: true });
      return;
    }
    if (agentCuHon(ping?.version, CHI_TIET_MIN_AGENT)) {
      setMsg({ type: "err", text: `EHO Agent trên máy này là bản ${ping?.version || "cũ"}, cần bản ${CHI_TIET_MIN_AGENT} trở lên. Tải file cài, giải nén, bấm đúp Cai-dat-EHO-Agent.bat.`, agent: true });
      return;
    }
    const s = await agentCall("/status", { timeoutMs: 8000 }).catch(() => null);
    if (!s?.logged_in) {
      await agentCall("/open", { method: "POST", timeoutMs: 90000 }).catch(() => {});
      setMsg({ type: "warn", text: "Đã mở cửa sổ EHO — đăng nhập (tài khoản, mật khẩu, OTP) trong cửa sổ đó, xong bấm Đồng bộ lại." });
      return;
    }
    // 2) Lấy chi tiết theo đợt
    cancel.current = false;
    setSync({ phieu: 0, dong: 0, conLai: conThieu });
    try {
      const r = await dongBoChiTiet({ loaiKho, onProgress: (p) => alive.current && setSync(p), isCancelled: () => cancel.current });
      setMsg({ type: r.conLai ? "warn" : "ok", text: `Đã lấy thêm ${vn(r.phieu)} phiếu (${vn(r.dong)} dòng)${r.conLai ? `, còn ${vn(r.conLai)} phiếu — bấm Đồng bộ lần nữa để lấy tiếp` : ""}.` });
    } catch (e) {
      setMsg({ type: "err", text: e.message === "login" ? "Phiên đăng nhập EHO đã hết hạn — bấm Đồng bộ lại để mở cửa sổ đăng nhập. Phần đã lấy được giữ nguyên." : (e.name === "AbortError" ? "Quá thời gian chờ EHO." : e.message || "Đồng bộ lỗi") });
    } finally {
      if (alive.current) { setSync(null); loadStatus(); setTick((t) => t + 1); }
    }
  }

  async function handleExport() {
    setExporting(true);
    setMsg(null);
    try {
      await chiTietExport({ ...applied, loai_kho: loaiKho });
      setMsg({ type: "ok", text: "Đã xuất Excel kết quả đang lọc." });
    } catch (e) {
      setMsg({ type: "err", text: e.message || "Xuất Excel thất bại" });
    } finally {
      setExporting(false);
    }
  }

  const setK = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const search = () => { setPage(1); setApplied({ ...form }); };
  const reset = () => { setForm(EMPTY); setPage(1); setApplied(EMPTY); };
  const totalPages = Math.max(1, Math.ceil((data.total || 0) / pageSize));
  const pageNums = [];
  for (let p = Math.max(1, page - 2); p <= Math.min(totalPages, page + 2); p++) pageNums.push(p);
  const MSG_C = { ok: ["#4C9A2A", "#2f6b1a"], warn: ["#E0A100", "#8a5a00"], err: ["var(--danger)", "var(--danger)"] };

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
        <h3>Chi tiết kiểm kê All kho</h3>
        <span style={{ fontSize: 12.5, color: "var(--text-600)" }}>
          {st ? <>Đã lấy <b>{vn(tong.da_lay)}</b>/<b>{vn(tong.tong_phieu)}</b> phiếu Hoàn tất · <b>{vn(tong.so_dong)}</b> dòng{st.dong_bo_lan_cuoi && <> · Lần cuối: <b>{new Date(st.dong_bo_lan_cuoi).toLocaleString("vi-VN")}</b></>}</> : "Đang tải..."}
        </span>
      </div>
      <div className="card-body" style={{ padding: "12px 16px" }}>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 12 }}>
          <div><label style={lbl}>Loại kho</label>
            <select className="finput" value={loaiKho} disabled={!!sync} onChange={(e) => { setLoaiKho(e.target.value); setPage(1); }} style={{ width: 260 }}>
              {!dsKho.some((k) => k.ten === KHO_THANH_LY) && <option value={KHO_THANH_LY}>{KHO_THANH_LY}</option>}
              {dsKho.map((k) => <option key={k.ten} value={k.ten}>{k.ten || "(không tên)"} ({vn(k.da_lay)}/{vn(k.tong_phieu)} phiếu)</option>)}
              <option value="">Tất cả loại kho</option>
            </select>
          </div>
          <button className="login-btn" style={{ width: "auto", padding: "8px 22px", opacity: sync ? 0.6 : 1 }} disabled={!!sync || !st} onClick={handleSync}>
            {sync ? "Đang đồng bộ..." : `🔄 Đồng bộ chi tiết${conThieu > 0 ? ` (còn ${vn(conThieu)} phiếu)` : ""}`}
          </button>
          {sync && <button className="fbtn" style={{ color: "var(--danger)" }} onClick={() => { cancel.current = true; }} title="Dừng sau đợt đang chạy; phần đã lấy được giữ nguyên">Dừng</button>}
          {sync && <span style={{ fontSize: 12.5, color: "var(--text-600)" }}>Đã lấy {vn(sync.phieu)} phiếu · {vn(sync.dong)} dòng · còn {vn(sync.conLai)} phiếu</span>}
          <span style={{ fontSize: 11.5, color: "var(--text-400)", marginLeft: "auto" }}>Phiếu mới lấy từ danh sách "Theo dõi Kiểm kê All shop" — bấm "Đồng bộ dữ liệu EHO" ở Trang chủ để cập nhật danh sách.</span>
        </div>
        {msg && (
          <div style={{ marginBottom: 12, border: "1px solid", borderColor: MSG_C[msg.type][0], color: MSG_C[msg.type][1], borderRadius: 8, padding: "8px 12px", fontSize: 13 }}>
            {msg.text}{msg.agent && <> <a href={AGENT_ZIP} download style={{ fontWeight: 700 }}>⬇️ Tải file cài EHO Agent {CHI_TIET_MIN_AGENT}</a></>}
          </div>
        )}

        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 12, padding: "12px 14px", background: "#F7FAFF", border: "1px solid var(--border)", borderRadius: 8 }}
          onKeyDown={(e) => { if (e.key === "Enter" && e.target.tagName === "INPUT") search(); }}>
          <div><label style={lbl}>Mã phiếu / Shop</label>
            <input className="finput" placeholder="ICR… / mã shop / tên shop" value={form.q} onChange={(e) => setK("q", e.target.value)} style={{ width: 210 }} />
          </div>
          <div><label style={lbl}>Sản phẩm (mã hoặc tên)</label>
            <input className="finput" placeholder="VD 00039474 (nhiều mã: dấu phẩy)" value={form.sp} onChange={(e) => setK("sp", e.target.value)} style={{ width: 230 }} />
          </div>
          <div><label style={lbl}>Chênh lệch</label>
            <select className="finput" value={form.loai_dong} onChange={(e) => setK("loai_dong", e.target.value)} style={{ width: 130 }}>
              <option value="">Tất cả</option><option value="khop">Khớp tồn</option><option value="thieu">Thiếu</option><option value="du">Dư</option>
            </select>
          </div>
          <div><label style={lbl}>Hoàn tất từ ngày</label>
            <input type="date" className="finput" value={form.tu_ngay} onChange={(e) => setK("tu_ngay", e.target.value)} />
          </div>
          <div><label style={lbl}>Đến ngày</label>
            <input type="date" className="finput" value={form.den_ngay} onChange={(e) => setK("den_ngay", e.target.value)} />
          </div>
          <button className="login-btn" style={{ width: "auto", padding: "8px 22px", opacity: loading ? 0.6 : 1 }} disabled={loading} onClick={search}>{loading ? "Đang tìm..." : "🔍 Tìm kiếm"}</button>
          <button className="fbtn" onClick={reset} disabled={loading}>Xóa</button>
          <span style={{ fontSize: 12.5, color: "var(--text-600)", marginLeft: "auto" }}>{loading ? "Đang tải..." : `${vn(data.total || 0)} dòng`}</span>
          <button className="fbtn" disabled={exporting || !(data.total > 0)} onClick={handleExport}>{exporting ? "Đang tạo file..." : "📥 Xuất Excel"}</button>
        </div>

        {error && <div className="placeholder-box" style={{ color: "var(--danger)" }}>{error}</div>}

        <div style={{ overflowX: "auto" }}>
          <table style={{ minWidth: 1500, fontSize: 12.5 }}>
            <thead>
              <tr>
                {["STT", "Mã phiếu", "Ngày hoàn tất", "Shop", "Kho", "Sản phẩm", "Đơn vị", "Tồn kho", "Thực tế", "Chênh lệch", "Đơn giá", "Số lô - HSD"].map((h) => (
                  <th key={h} style={{ fontSize: 10.5, paddingTop: 8, paddingBottom: 8 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 && !loading && (
                <tr><td colSpan={12} style={{ textAlign: "center", color: "var(--text-400)" }}>{tong.da_lay ? "Không có dòng nào khớp." : "Chưa có dữ liệu chi tiết — bấm \"Đồng bộ chi tiết\"."}</td></tr>
              )}
              {data.rows.map((r, i) => (
                <tr key={r.line_id}>
                  <td>{(page - 1) * pageSize + i + 1}</td>
                  <td style={{ whiteSpace: "nowrap", color: "var(--blue-accent, #2F6FED)", fontWeight: 600 }}>{r.code}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtDT(r.ngay_hoan_tat)}</td>
                  <td style={{ textAlign: "left" }}>{r.shop_code}{r.shop_name ? ` - ${r.shop_name}` : ""}</td>
                  <td style={{ textAlign: "left" }}>{r.whs_name || r.whs_code || "-"}</td>
                  <td style={{ textAlign: "left" }}>{r.sku}{r.item_name ? ` - ${r.item_name}` : ""}</td>
                  <td>{r.unit_name || "-"}</td>
                  <td style={{ textAlign: "right" }}>{vn(r.system_qty)}</td>
                  <td style={{ textAlign: "right", fontWeight: 700 }}>{vn(r.actual_qty)}</td>
                  <td style={{ textAlign: "right", fontWeight: 600, color: r.diff_qty < 0 ? "var(--danger)" : r.diff_qty > 0 ? "#2f6b1a" : "var(--text-400)" }}>{vn(r.diff_qty)}</td>
                  <td style={{ textAlign: "right" }}>{vn(r.price)}</td>
                  <td>{[r.lot_number, r.expired_date ? fmtD(r.expired_date) : ""].filter(Boolean).join(" - ") || "-"}</td>
                </tr>
              ))}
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
