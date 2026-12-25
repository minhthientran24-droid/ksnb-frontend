import { useEffect, useState } from "react";
import Link from "next/link";
import { lcnbTlSummary, lcnbTlDownload, lcnbTlDoiChieu } from "../lib/api";

// "Xử lý LCNB Thanh Lý" (chốt 25/12) — ở Tải lên dữ liệu. Số chuyển = số lượng THỰC TẾ của phiếu Kiểm kê kho thanh lý Hoàn tất (đồng bộ từ EHO)
// TRỪ Xuất khác XUẤT TAY (Mã giao dịch bắt đầu "GRIR") của kho đó từ 5 ngày trước khi phiếu Hoàn tất trở về sau; "FLC-IC…" là hệ thống xử lý kiểm kê nên không trừ,
// chia 2 miền theo Tỉnh của shop (Huế trở ra = Miền Bắc, Đà Nẵng trở vào = Miền Nam), xuất theo mẫu LCNB.
const pad = (n) => String(n).padStart(2, "0");
const vn = (n) => Number(n || 0).toLocaleString("vi-VN");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const inputStyle = { padding: "8px 10px", border: "1.5px solid var(--border)", borderRadius: 8, fontSize: 13, background: "#FAFBFD" };
const lbl = { fontSize: 11.5, fontWeight: 600, color: "var(--text-600)", display: "block", marginBottom: 5 };
const MIEN = [
  { key: "bac", ten: "Miền Bắc", moTa: "Huế trở ra" },
  { key: "nam", ten: "Miền Nam", moTa: "Đà Nẵng trở vào Cà Mau" },
];

export default function LcnbThanhLyCard() {
  const [open, setOpen] = useState(false);
  const [tu, setTu] = useState(() => { const d = new Date(); return ymd(new Date(d.getFullYear(), d.getMonth(), 1)); });
  const [den, setDen] = useState(() => ymd(new Date()));
  const [sum, setSum] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState(null); // {ok, text}

  useEffect(() => {
    if (!open || !tu || !den || tu > den) return undefined;
    let dung = false;
    setLoading(true);
    setSum(null);
    lcnbTlSummary({ tu_ngay: tu, den_ngay: den })
      .then((r) => { if (!dung) setSum(r); })
      .catch((e) => { if (!dung) setMsg({ ok: false, text: e.message || "Không tải được số liệu" }); })
      .finally(() => { if (!dung) setLoading(false); });
    return () => { dung = true; };
  }, [open, tu, den]);

  async function doiChieu(m) {
    setBusy(`dc-${m.key}`);
    setMsg(null);
    try {
      await lcnbTlDoiChieu({ mien: m.key, tu_ngay: tu, den_ngay: den });
    } catch (e) {
      setMsg({ ok: false, text: "❌ " + (e.message || "Tải thất bại") });
    } finally {
      setBusy("");
    }
  }

  async function tai(m) {
    setBusy(m.key);
    setMsg(null);
    try {
      const r = await lcnbTlDownload({ mien: m.key, tu_ngay: tu, den_ngay: den });
      setMsg({ ok: true, text: `✅ Đã tải LCNB Thanh Lý ${m.ten}: ${vn(r.soDong)} dòng${r.soPhan > 1 ? `, ${r.soPhan} file (mỗi file tối đa 500 dòng) trong 1 file .zip` : ""}.` });
    } catch (e) {
      setMsg({ ok: false, text: "❌ " + (e.message || "Tải thất bại") });
    } finally {
      setBusy("");
    }
  }

  const sai = tu && den && tu > den;
  return (
    <div className="card">
      <div className="card-head" onClick={() => setOpen((v) => !v)} style={{ cursor: "pointer", userSelect: "none" }} title={open ? "Bấm để thu gọn" : "Bấm để mở"}>
        <h3>{open ? "▼" : "▶"} Xử lý LCNB Thanh Lý</h3>
        <span className="note">Từ phiếu Kiểm kê kho thanh lý trên EHO</span>
      </div>
      <div className="card-body" style={{ padding: "16px 20px", display: open ? undefined : "none" }}>
        <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 12 }}>
          Chỉ lấy phiếu kiểm kê <strong>kho thanh lý</strong> của shop có trạng thái <strong>Hoàn tất</strong>. Số lượng = <strong>thực tế kiểm kê trừ đi Xuất khác xuất tay</strong> (mã giao dịch bắt đầu <strong>GRIR</strong>) cùng mã sản phẩm trên kho thanh lý, tính từ <strong>5 ngày trước khi phiếu Hoàn tất</strong> trở về sau (dòng đã xuất hết thì không đưa vào).
          Mỗi shop lấy phiếu Hoàn tất mới nhất trong khoảng ngày chọn. Dữ liệu lấy ở <Link href="/xknk-eho">Đồng bộ EHO → Chi tiết kiểm kê All kho</Link>.
        </p>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end", marginBottom: 14 }}>
          <div><label style={lbl}>Phiếu hoàn tất từ ngày</label><input type="date" value={tu} onChange={(e) => { setTu(e.target.value); setMsg(null); }} style={inputStyle} /></div>
          <div><label style={lbl}>Đến ngày</label><input type="date" value={den} onChange={(e) => { setDen(e.target.value); setMsg(null); }} style={inputStyle} /></div>
          {sai && <span style={{ fontSize: 12.5, color: "var(--danger)" }}>Từ ngày phải trước hoặc bằng Đến ngày.</span>}
        </div>
        <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
          {MIEN.map((m) => {
            const s = sum?.mien?.[m.key];
            return (
              <div key={m.key} style={{ flex: "1 1 260px", border: "1px solid var(--border)", borderRadius: 10, padding: "12px 14px" }}>
                <div style={{ fontWeight: 800, color: "var(--navy-900)" }}>Kho {m.ten} {s && <span style={{ fontWeight: 400, fontSize: 12, color: "var(--text-400)" }}>({s.kho_nhan})</span>}</div>
                <div style={{ fontSize: 12, color: "var(--text-600)", margin: "2px 0 8px" }}>Shop từ {m.moTa}</div>
                <div style={{ fontSize: 13, marginBottom: 8 }}>
                  {loading || !s ? <span style={{ color: "var(--text-400)" }}>{loading ? "Đang tính..." : "-"}</span> : <><b>{vn(s.phieu)}</b> phiếu · <b>{vn(s.dong)}</b> dòng</>}
                  {s && s.dong_bi_tru > 0 && (
                    <div style={{ fontSize: 12.5, color: "var(--text-600)" }}>
                      Đã trừ xuất khác ở {vn(s.dong_bi_tru)} dòng (trong đó {vn(s.dong_het)} dòng xuất hết).{" "}
                      <button type="button" onClick={() => doiChieu(m)} disabled={!!busy} style={{ background: "none", border: "none", padding: 0, color: "var(--blue-accent, #2F6FED)", cursor: "pointer", fontSize: 12.5, textDecoration: "underline" }}>
                        {busy === `dc-${m.key}` ? "Đang tạo..." : "Tải bảng đối chiếu"}
                      </button>
                    </div>
                  )}
                  {s && s.chua_lay > 0 && <div style={{ color: "#8a5a00", fontSize: 12.5 }}>⚠️ Còn {vn(s.chua_lay)} phiếu chưa lấy chi tiết từ EHO — đồng bộ xong mới tải được.</div>}
                  {s && s.chua_ma_gd > 0 && <div style={{ color: "#8a5a00", fontSize: 12.5 }}>⚠️ Còn {vn(s.chua_ma_gd)} dòng xuất khác chưa có Mã giao dịch — <a href="/downloads/EHO-Agent-Setup-2.8.zip" download style={{ fontWeight: 700 }}>cài EHO Agent 2.8</a> rồi đồng bộ lại Xuất khác từ ngày {sum?.can_dong_bo_tu ? sum.can_dong_bo_tu.split("-").reverse().join("/") : "trước phiếu đầu tiên 5 ngày"} mới tải được.</div>}
                </div>
                <button type="button" className="upload-btn" disabled={!!busy || loading || sai || !s || !s.dong || s.chua_lay > 0 || s.chua_ma_gd > 0} onClick={() => tai(m)}
                  style={{ opacity: !s || !s.dong || s.chua_lay > 0 || s.chua_ma_gd > 0 ? 0.5 : 1 }}>
                  {busy === m.key ? "Đang tạo file..." : `📥 Tải LCNB ${m.ten}`}
                </button>
              </div>
            );
          })}
        </div>
        {sum && (
          <div style={{ marginTop: 10, fontSize: 12.5, color: sum.phieu_sau_dong_bo_xuat_khac > 0 ? "#8a5a00" : "var(--text-600)" }}>
            Xuất khác đã đồng bộ tới: <b>{sum.xuat_khac_dong_bo ? new Date(sum.xuat_khac_dong_bo).toLocaleString("vi-VN") : "chưa đồng bộ"}</b>. Bấm "Đồng bộ dữ liệu EHO" ở Trang chủ ngay trước khi tải để trừ đủ.
            {sum.phieu_sau_dong_bo_xuat_khac > 0 && <> ⚠️ {vn(sum.phieu_sau_dong_bo_xuat_khac)} phiếu hoàn tất sau lần đồng bộ này nên chưa trừ được xuất khác.</>}
            {sum.khac_don_vi > 0 && <> ⚠️ {vn(sum.khac_don_vi)} dòng xuất khác khác đơn vị tính, chưa trừ được.</>}
          </div>
        )}
        {sum && sum.shop_khong_ro_kho.length > 0 && (
          <div style={{ marginTop: 10, fontSize: 12.5, color: "var(--danger)" }}>
            ⚠️ {sum.shop_khong_ro_kho.length} shop chưa xác định được miền (thiếu Tỉnh trong "Danh sách shop mở bán"), không nằm trong 2 file: {sum.shop_khong_ro_kho.slice(0, 20).join(", ")}{sum.shop_khong_ro_kho.length > 20 ? "…" : ""}
          </div>
        )}
        {sum && sum.phieu_cu_bo_qua > 0 && (
          <div style={{ marginTop: 6, fontSize: 12.5, color: "var(--text-600)" }}>Bỏ qua {vn(sum.phieu_cu_bo_qua)} phiếu cũ hơn của shop đã có phiếu mới hơn.</div>
        )}
        {msg && <div style={{ marginTop: 10, fontSize: 13, color: msg.ok ? "#3E7A2A" : "var(--danger)" }}>{msg.text}</div>}
      </div>
    </div>
  );
}
