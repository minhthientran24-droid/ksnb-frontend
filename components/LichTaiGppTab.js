import { useEffect, useRef, useState } from "react";
import { getShopGpp, getLichGpp, themLichGpp, xoaLichGpp } from "../lib/api";
import { fmtDate } from "./TruyThuCards";

// Tab "Theo dõi lịch tái GPP" (chốt 28/12). Máy chủ: backend/app/routers/ho_tro_gpp.py.
const LOAI = ["Tái GPP", "Kiểm Tra Đột Xuất", "Khác"];
const TRONG = { ma: "", loai: LOAI[0], khoang: false, ngayTu: "", ngayDen: "" };

export default function LichTaiGppTab() {
  const [rows, setRows] = useState(null);
  const [loi, setLoi] = useState("");
  const [mo, setMo] = useState(false);
  const [f, setF] = useState(TRONG);
  const [shop, setShop] = useState(null);
  const [loiShop, setLoiShop] = useState("");
  const [loiLuu, setLoiLuu] = useState("");
  const [dangLuu, setDangLuu] = useState(false);
  const oMa = useRef(null);

  const tai = () => getLichGpp().then((r) => { setRows(r.rows); setLoi(""); }).catch((e) => setLoi(e.message || "Không tải được danh sách"));
  useEffect(() => { tai(); }, []);

  // Gõ mã shop -> tự nạp Tên shop / Vùng / ASM (đợi ngừng gõ 0,35s).
  const ma = f.ma.trim();
  useEffect(() => {
    setShop(null);
    setLoiShop("");
    if (ma.length < 4) return;
    let huy = false;
    const hen = setTimeout(() => {
      getShopGpp(ma)
        .then((s) => { if (!huy) setShop(s); })
        .catch((e) => { if (!huy) setLoiShop(e.message); });
    }, 350);
    return () => { huy = true; clearTimeout(hen); };
  }, [ma]);

  const doi = (k, v) => { setF((x) => ({ ...x, [k]: v })); setLoiLuu(""); };
  const duDieuKien = shop && f.ngayTu && (!f.khoang || f.ngayDen);

  async function luu(e) {
    e.preventDefault();
    if (!duDieuKien || dangLuu) return;
    setDangLuu(true);
    setLoiLuu("");
    try {
      await themLichGpp({ ma_shop: shop.ma_shop, loai: f.loai, ngay_tu: f.ngayTu, ngay_den: f.khoang ? f.ngayDen : null });
      await tai();
      // Giữ form mở, xoá mã shop để nhập tiếp shop kế (loại + ngày giữ nguyên)
      setF((x) => ({ ...x, ma: "" }));
      oMa.current?.focus();
    } catch (err) {
      setLoiLuu(err.message || "Không lưu được");
    } finally {
      setDangLuu(false);
    }
  }

  async function xoa(r) {
    if (!window.confirm(`Xoá lịch "${r.loai}" của shop ${r.ma_shop} - ${r.ten_shop}?`)) return;
    try {
      await xoaLichGpp(r.id);
      await tai();
    } catch (err) {
      alert(err.message || "Không xoá được");
    }
  }

  return (
    <div className="card">
      <div className="card-head">
        <h3>Theo dõi lịch tái GPP</h3>
        <button type="button" style={mo ? nutPhu : nutChinh} onClick={() => setMo((v) => !v)}>
          {mo ? "Đóng" : "➕ Thêm lịch GPP"}
        </button>
      </div>

      {mo && (
        <form onSubmit={luu} style={{ padding: "16px 20px", borderBottom: "1px solid var(--border)", background: "#FAFBFD" }}>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
            <label style={{ ...nhan, flex: "1 1 130px", maxWidth: 200 }}>
              Mã shop
              <input ref={oMa} style={o} value={f.ma} onChange={(e) => doi("ma", e.target.value)} inputMode="numeric" maxLength={10} placeholder="Gõ mã shop" autoFocus />
            </label>
            <label style={{ ...nhan, flex: "1 1 170px", maxWidth: 240 }}>
              Loại hỗ trợ
              <select style={o} value={f.loai} onChange={(e) => doi("loai", e.target.value)}>
                {LOAI.map((l) => <option key={l} value={l}>{l}</option>)}
              </select>
            </label>
            <div style={{ ...nhan, flex: "1 1 330px", maxWidth: 420 }}>
              <span style={{ display: "flex", gap: 14, flexWrap: "wrap" }}>
                <span>Ngày dự kiến</span>
                <label style={chon}><input type="radio" checked={!f.khoang} onChange={() => doi("khoang", false)} /> Ngày chính xác</label>
                <label style={chon}><input type="radio" checked={f.khoang} onChange={() => doi("khoang", true)} /> Từ ngày – đến ngày</label>
              </span>
              <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <input type="date" style={o} value={f.ngayTu} onChange={(e) => doi("ngayTu", e.target.value)} aria-label={f.khoang ? "Từ ngày" : "Ngày dự kiến"} />
                {f.khoang && (
                  <>
                    <span>–</span>
                    <input type="date" style={o} value={f.ngayDen} min={f.ngayTu || undefined} onChange={(e) => doi("ngayDen", e.target.value)} aria-label="Đến ngày" />
                  </>
                )}
              </span>
            </div>
          </div>

          <div style={{ marginTop: 12, fontSize: 13, minHeight: 20 }} aria-live="polite">
            {shop && (
              <span style={{ color: "var(--navy-900)" }}>
                <strong>{shop.ten_shop}</strong> · Vùng: <strong>{shop.vung || "—"}</strong> · ASM: <strong>{shop.asm || "—"}</strong>
              </span>
            )}
            {loiShop && <span style={{ color: "var(--danger)" }}>{loiShop}</span>}
          </div>

          <div style={{ marginTop: 10, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
            <button type="submit" style={{ ...nutChinh, opacity: duDieuKien && !dangLuu ? 1 : 0.5 }} disabled={!duDieuKien || dangLuu}>
              {dangLuu ? "Đang lưu..." : "Lưu"}
            </button>
            {loiLuu && <span style={{ color: "var(--danger)", fontSize: 13 }}>{loiLuu}</span>}
          </div>
        </form>
      )}

      <div style={{ overflowX: "auto" }}>
        {loi ? (
          <div style={trong}>{loi}</div>
        ) : !rows ? (
          <div style={trong}>Đang tải...</div>
        ) : !rows.length ? (
          <div style={trong}>Chưa có lịch nào.</div>
        ) : (
          <table style={{ fontSize: 13 }}>
            <thead>
              <tr>
                <th>Mã shop</th><th>Tên shop</th><th>Vùng</th><th>ASM</th><th>Loại hỗ trợ</th><th>Ngày dự kiến</th><th></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.ma_shop}</strong></td>
                  <td style={{ textAlign: "left", minWidth: 220 }}>{r.ten_shop}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{r.vung}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{r.asm}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{r.loai}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtDate(r.ngay_tu)}{r.ngay_den ? ` – ${fmtDate(r.ngay_den)}` : ""}</td>
                  <td>
                    {r.duoc_xoa && (
                      <button type="button" style={nutXoa} onClick={() => xoa(r)} aria-label={`Xoá lịch shop ${r.ma_shop}`} title="Xoá lịch">✕</button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

const nutChinh = { padding: "8px 18px", borderRadius: 8, border: "none", background: "var(--navy-800)", color: "#fff", fontSize: 13, fontWeight: 700, cursor: "pointer" };
const nutPhu = { ...nutChinh, background: "#fff", color: "var(--text-600)", border: "1px solid var(--border)" };
const nutXoa = { border: "none", background: "transparent", color: "var(--danger)", fontSize: 14, fontWeight: 700, cursor: "pointer", padding: "4px 8px" };
const nhan = { display: "flex", flexDirection: "column", gap: 6, fontSize: 12.5, fontWeight: 600, color: "var(--text-600)" };
const chon = { display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 500, cursor: "pointer" };
const o = { width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid var(--border)", fontSize: 13.5, background: "#fff" };
const trong = { padding: "18px 20px", fontSize: 13.5, color: "var(--text-600)" };
