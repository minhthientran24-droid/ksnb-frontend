import { useEffect, useState } from "react";
import { getShopGpp, getLichGpp, themLichGpp, suaLichGpp, xoaLichGpp } from "../lib/api";
import { fmtDate } from "./TruyThuCards";

// Tab "Theo dõi lịch tái GPP" (chốt 28/12). Máy chủ: backend/app/routers/ho_tro_gpp.py.
const LOAI = ["Tái GPP", "Kiểm Tra Đột Xuất", "Khác"];
const TRONG = { ma: "", loai: LOAI[0], khoang: false, ngayTu: "", ngayDen: "" };

// Cột "Ngày đến lịch" = ngày dự kiến - hôm nay (giờ Việt Nam). Lịch nhập khoảng ngày: trong khoảng đó tính là "Hôm nay".
const homNayVn = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()); // "2026-12-28"
const soNgay = (tu, den) => Math.round((Date.parse(den) - Date.parse(tu)) / 86400000);
function NgayDenLich({ r, homNay }) {
  const con = soNgay(homNay, r.ngay_tu);
  if (con > 0) return <span className={con <= 2 ? "gpp-con gpp-gap" : "gpp-con"}>Còn {con} ngày</span>; // còn 2 - 1 ngày + "Hôm nay": màu đỏ
  const qua = soNgay(r.ngay_den || r.ngay_tu, homNay);
  if (qua > 0) return <span className="gpp-con gpp-qua">Đã qua {qua} ngày</span>;
  return <span className="gpp-con gpp-gap">Hôm nay</span>;
}

export default function LichTaiGppTab() {
  const [rows, setRows] = useState(null);
  const [loi, setLoi] = useState("");
  const [mo, setMo] = useState(false);
  const [sua, setSua] = useState(null); // dòng đang sửa; null = thêm mới
  const [f, setF] = useState(TRONG);
  const [shop, setShop] = useState(null);
  const [loiShop, setLoiShop] = useState("");
  const [loiLuu, setLoiLuu] = useState("");
  const [dangLuu, setDangLuu] = useState(false);

  const tai = () => getLichGpp().then((r) => { setRows(r.rows); setLoi(""); }).catch((e) => setLoi(e.message || "Không tải được danh sách"));
  useEffect(() => { tai(); }, []);

  // Gõ mã shop -> tự nạp Tên shop / Vùng / ASM (đợi ngừng gõ 0,35s).
  const ma = f.ma.trim();
  useEffect(() => {
    setShop(null);
    setLoiShop("");
    if (sua && ma === sua.ma_shop) { // đang sửa và không đổi mã shop: dùng thông tin đã lưu
      setShop({ ma_shop: sua.ma_shop, ten_shop: sua.ten_shop, vung: sua.vung, asm: sua.asm });
      return;
    }
    if (ma.length < 4) return;
    let huy = false;
    const hen = setTimeout(() => {
      getShopGpp(ma)
        .then((s) => { if (!huy) setShop(s); })
        .catch((e) => { if (!huy) setLoiShop(e.message); });
    }, 350);
    return () => { huy = true; clearTimeout(hen); };
  }, [ma, sua]);

  const doi = (k, v) => { setF((x) => ({ ...x, [k]: v })); setLoiLuu(""); };
  const duDieuKien = shop && f.ngayTu && (!f.khoang || f.ngayDen);

  // Popup "Thêm / Sửa lịch GPP": thêm mới thì form trống, sửa thì điền sẵn; đóng bằng ✕, Huỷ hoặc phím Esc (bấm ra ngoài không đóng để khỏi mất chữ đang gõ).
  const moPopup = () => { setSua(null); setF(TRONG); setLoiLuu(""); setMo(true); };
  const moSua = (r) => {
    setSua(r);
    setF({ ma: r.ma_shop, loai: r.loai, khoang: !!r.ngay_den, ngayTu: r.ngay_tu, ngayDen: r.ngay_den || "" });
    setLoiLuu("");
    setMo(true);
  };
  const dong = () => { setMo(false); setSua(null); setF(TRONG); setLoiLuu(""); };
  useEffect(() => {
    if (!mo) return;
    const phim = (e) => { if (e.key === "Escape") dong(); };
    window.addEventListener("keydown", phim);
    document.body.style.overflow = "hidden"; // khoá cuộn trang phía sau (điện thoại hay bị cuộn theo)
    return () => { window.removeEventListener("keydown", phim); document.body.style.overflow = ""; };
  }, [mo]);

  async function luu(e) {
    e.preventDefault();
    if (!duDieuKien || dangLuu) return;
    setDangLuu(true);
    setLoiLuu("");
    try {
      const body = { ma_shop: shop.ma_shop, loai: f.loai, ngay_tu: f.ngayTu, ngay_den: f.khoang ? f.ngayDen : null };
      await (sua ? suaLichGpp(sua.id, body) : themLichGpp(body));
      await tai();
      dong();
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

  const ngayHien = (r) => `${fmtDate(r.ngay_tu)}${r.ngay_den ? ` – ${fmtDate(r.ngay_den)}` : ""}`;
  const homNay = homNayVn();
  // Nút Sửa / Xoá: chỉ người đã thêm lịch đó thấy; admin / super admin thấy ở mọi dòng.
  const nutTacVu = (r) => r.duoc_sua && (
    <div className="gpp-tac-vu">
      <button type="button" onClick={() => moSua(r)} aria-label={`Sửa lịch shop ${r.ma_shop}`} title="Sửa">✏️<span className="gpp-chu"> Sửa</span></button>
      <button type="button" className="gpp-xoa" onClick={() => xoa(r)} aria-label={`Xoá lịch shop ${r.ma_shop}`} title="Xoá">🗑️<span className="gpp-chu"> Xoá</span></button>
    </div>
  );

  return (
    <div className="card">
      <div className="card-head gpp-dau">
        <h3>Theo dõi lịch tái GPP</h3>
        <button type="button" className="gpp-nut" onClick={moPopup}>➕ Thêm lịch GPP</button>
      </div>

      {mo && (
        <div className="gpp-nen">
          <form onSubmit={luu} className="gpp-hop" role="dialog" aria-modal="true" aria-label={sua ? "Sửa lịch GPP" : "Thêm lịch GPP"}>
            <div className="card-head gpp-hop-dau">
              <h3>{sua ? "Sửa lịch GPP" : "Thêm lịch GPP"}</h3>
              <button type="button" className="gpp-dong" onClick={dong} aria-label="Đóng" title="Đóng">✕</button>
            </div>

            <div className="gpp-hop-than">
              <label className="gpp-nhan">
                Mã shop
                <input type="text" className="gpp-o" value={f.ma} onChange={(e) => doi("ma", e.target.value)} inputMode="numeric" maxLength={10} placeholder="Gõ mã shop" autoFocus={!sua} />
              </label>

              <div className="gpp-shop" aria-live="polite">
                {loiShop ? (
                  <span className="gpp-loi">{loiShop}</span>
                ) : (
                  [["Tên shop", shop?.ten_shop], ["Vùng", shop?.vung], ["ASM", shop?.asm]].map(([ten, gia]) => (
                    <div key={ten}>
                      <span>{ten}</span>
                      <strong>{gia || "—"}</strong>
                    </div>
                  ))
                )}
              </div>

              <label className="gpp-nhan">
                Loại hỗ trợ
                <select className="gpp-o" value={f.loai} onChange={(e) => doi("loai", e.target.value)}>
                  {LOAI.map((l) => <option key={l} value={l}>{l}</option>)}
                </select>
              </label>

              <div className="gpp-nhan">
                <span>Ngày dự kiến</span>
                <div className="gpp-kieu" role="group" aria-label="Kiểu nhập ngày">
                  <button type="button" className={!f.khoang ? "active" : ""} aria-pressed={!f.khoang} onClick={() => doi("khoang", false)}>Ngày chính xác</button>
                  <button type="button" className={f.khoang ? "active" : ""} aria-pressed={f.khoang} onClick={() => doi("khoang", true)}>Từ ngày – đến ngày</button>
                </div>
                {f.khoang ? (
                  <div className="gpp-khoang">
                    <label className="gpp-nhan">
                      Từ ngày
                      <input type="date" className="gpp-o" value={f.ngayTu} onChange={(e) => doi("ngayTu", e.target.value)} />
                    </label>
                    <label className="gpp-nhan">
                      Đến ngày
                      <input type="date" className="gpp-o" value={f.ngayDen} min={f.ngayTu || undefined} onChange={(e) => doi("ngayDen", e.target.value)} />
                    </label>
                  </div>
                ) : (
                  <input type="date" className="gpp-o" value={f.ngayTu} onChange={(e) => doi("ngayTu", e.target.value)} aria-label="Ngày dự kiến" />
                )}
              </div>

              {loiLuu && <span className="gpp-loi">{loiLuu}</span>}
            </div>

            <div className="gpp-hop-chan">
              <button type="button" className="gpp-nut gpp-phu" onClick={dong}>Huỷ</button>
              <button type="submit" className="gpp-nut" disabled={!duDieuKien || dangLuu}>{dangLuu ? "Đang lưu..." : "Lưu"}</button>
            </div>
          </form>
        </div>
      )}

      {loi ? (
        <div className="gpp-trong">{loi}</div>
      ) : !rows ? (
        <div className="gpp-trong">Đang tải...</div>
      ) : !rows.length ? (
        <div className="gpp-trong">Chưa có lịch nào.</div>
      ) : (
        <>
          {/* PC: bảng */}
          <div className="gpp-bang">
            <table style={{ fontSize: 13 }}>
              <thead>
                <tr>
                  <th>Vùng</th><th>Shop</th><th>ASM</th><th>Loại hỗ trợ</th><th>Ngày dự kiến</th><th>Ngày đến lịch</th><th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{r.vung}</td>
                    <td style={{ textAlign: "left", minWidth: 150 }}><strong>{r.ma_shop}</strong> - {r.ten_shop}</td>
                    <td>{r.asm}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{r.loai}</td>
                    <td>
                      <span style={{ whiteSpace: "nowrap" }}>{fmtDate(r.ngay_tu)}</span>
                      {r.ngay_den && <> <span style={{ whiteSpace: "nowrap" }}>– {fmtDate(r.ngay_den)}</span></>}
                    </td>
                    <td><NgayDenLich r={r} homNay={homNay} /></td>
                    <td>{nutTacVu(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {/* Điện thoại: mỗi lịch 1 thẻ, không phải cuộn ngang */}
          <ul className="gpp-the">
            {rows.map((r) => (
              <li key={r.id}>
                <div className="gpp-the-dong1">
                  <strong className="gpp-the-vung">{r.vung || "—"}</strong>
                  <span className="gpp-loai">{r.loai}</span>
                </div>
                <div className="gpp-the-ten"><strong>{r.ma_shop}</strong> - {r.ten_shop}</div>
                <div className="gpp-the-ngay">
                  <span>{ngayHien(r)}</span>
                  <NgayDenLich r={r} homNay={homNay} />
                </div>
                <div className="gpp-the-chan">
                  <span className="gpp-the-phu">ASM: {r.asm || "—"}</span>
                  {nutTacVu(r)}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
