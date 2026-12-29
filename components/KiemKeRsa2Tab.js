import { useEffect, useState } from "react";
import { getShopGpp, getPhieuRsa2, taoPhieuRsa2, khoaPhieuRsa2, xoaPhieuRsa2, getDongRsa2, taiExcelRsa2 } from "../lib/api";
import { fmtDate } from "./TruyThuCards";
import { chuSoLuong } from "../lib/quyCach";

// "Hỗ Trợ GPP" > "Kiểm kê - RSA2" (chốt 28/12): tạo phiếu theo shop -> gửi link cho người kiểm (không cần đăng nhập) -> xem / tải số liệu.
const linkCua = (p) => `${window.location.origin}/kiem-rsa2/${p.token}`;

export default function KiemKeRsa2Tab() {
  const [rows, setRows] = useState(null);
  const [loi, setLoi] = useState("");
  const [tao, setTao] = useState(null); // popup tạo phiếu: { ma, ghiChu, shop, loi, dangLuu }
  const [xem, setXem] = useState(null); // popup số liệu: { p, rows, loi }
  const [daChep, setDaChep] = useState(null);

  const tai = () => getPhieuRsa2().then((r) => { setRows(r.rows); setLoi(""); }).catch((e) => setLoi(e.message || "Không tải được danh sách"));
  useEffect(() => { tai(); }, []);

  const ma = tao?.ma.trim() || "";
  useEffect(() => {
    setTao((x) => x && { ...x, shop: null, loi: "" });
    if (ma.length < 4) return undefined;
    let huy = false;
    const hen = setTimeout(() => {
      getShopGpp(ma)
        .then((s) => { if (!huy) setTao((x) => x && { ...x, shop: s }); })
        .catch((e) => { if (!huy) setTao((x) => x && { ...x, loi: e.message }); });
    }, 350);
    return () => { huy = true; clearTimeout(hen); };
  }, [ma]);

  async function luuPhieu(e) {
    e.preventDefault();
    if (!tao.shop || tao.dangLuu) return;
    setTao({ ...tao, dangLuu: true, loi: "" });
    try {
      await taoPhieuRsa2({ ma_shop: tao.shop.ma_shop, ghi_chu: tao.ghiChu });
      setTao(null);
      tai();
    } catch (err) {
      setTao((x) => x && { ...x, dangLuu: false, loi: err.message || "Không tạo được phiếu" });
    }
  }

  async function chep(p) {
    try {
      await navigator.clipboard.writeText(linkCua(p));
      setDaChep(p.id);
      setTimeout(() => setDaChep(null), 2000);
    } catch (e) {
      window.prompt("Chép link này:", linkCua(p));
    }
  }

  const moXem = (p) => {
    setXem({ p });
    getDongRsa2(p.id)
      .then((r) => setXem((x) => (x?.p.id === p.id ? { p, rows: r.rows } : x)))
      .catch((e) => setXem((x) => (x?.p.id === p.id ? { p, loi: e.message } : x)));
  };

  async function goi(viec) {
    try { await viec(); } catch (e) { window.alert(e.message || "Không thực hiện được"); }
    tai();
  }

  return (
    <div className="card">
      <div className="card-head gpp-dau">
        <h3>Kiểm kê - RSA2</h3>
        <div className="gpp-dau-nut">
          <button type="button" className="gpp-nut" onClick={() => setTao({ ma: "", ghiChu: "", shop: null, loi: "" })}>Tạo phiếu kiểm kê</button>
        </div>
      </div>

      {loi ? (
        <div className="gpp-trong">{loi}</div>
      ) : !rows ? (
        <div className="gpp-trong">Đang tải...</div>
      ) : !rows.length ? (
        <div className="gpp-trong">Chưa có phiếu nào. Bấm "Tạo phiếu kiểm kê" để lấy link đi kiểm.</div>
      ) : (
        <ul className="rsa-phieu">
          {rows.map((p) => (
            <li key={p.id}>
              <div className="rsa-phieu-tt">
                <div><strong>{p.ma_shop}</strong> - {p.ten_shop}{p.khoa && <span className="rsa-da-khoa">Đã khoá</span>}</div>
                <small>{p.luc_tao} · {p.nguoi_tao} · <b>{p.so_dong}</b> dòng đã kiểm{p.ghi_chu ? ` · ${p.ghi_chu}` : ""}</small>
              </div>
              <div className="gpp-tac-vu">
                <button type="button" className="gpp-chinh" onClick={() => chep(p)}>{daChep === p.id ? "Đã chép" : "Chép link"}</button>
                <a href={`/kiem-rsa2/${p.token}`} target="_blank" rel="noreferrer">Mở kiểm</a>
                <button type="button" onClick={() => moXem(p)}>Xem số liệu</button>
                <button type="button" onClick={() => goi(() => taiExcelRsa2(p.id))} disabled={!p.so_dong}>Tải Excel</button>
                {p.duoc_sua && (
                  <>
                    <button type="button" onClick={() => goi(() => khoaPhieuRsa2(p.id, !p.khoa))}>{p.khoa ? "Mở khoá" : "Khoá"}</button>
                    <button
                      type="button" className="gpp-xoa"
                      onClick={() => window.confirm(`Xoá phiếu shop ${p.ma_shop} (${p.so_dong} dòng)? Link sẽ không mở được nữa.`) && goi(() => xoaPhieuRsa2(p.id))}
                    >Xoá</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {tao && (
        <div className="gpp-nen">
          <form onSubmit={luuPhieu} className="gpp-hop" role="dialog" aria-modal="true" aria-label="Tạo phiếu kiểm kê">
            <div className="card-head gpp-hop-dau">
              <h3>Tạo phiếu kiểm kê RSA2</h3>
              <button type="button" className="gpp-dong" onClick={() => setTao(null)} aria-label="Đóng" title="Đóng">✕</button>
            </div>
            <div className="gpp-hop-than">
              <label className="gpp-nhan">Mã shop
                <input className="gpp-o" value={tao.ma} inputMode="numeric" autoFocus autoComplete="off" onChange={(e) => setTao({ ...tao, ma: e.target.value })} />
              </label>
              {tao.shop && <div className="gpp-lh-shop"><strong>{tao.shop.ma_shop}</strong> - {tao.shop.ten_shop}</div>}
              <label className="gpp-nhan">Ghi chú (không bắt buộc)
                <input className="gpp-o" value={tao.ghiChu} maxLength={200} onChange={(e) => setTao({ ...tao, ghiChu: e.target.value })} />
              </label>
              {tao.loi && <span className="gpp-loi">{tao.loi}</span>}
            </div>
            <div className="gpp-hop-chan">
              <button type="button" className="gpp-nut gpp-phu" onClick={() => setTao(null)}>Huỷ</button>
              <button type="submit" className="gpp-nut" disabled={!tao.shop || tao.dangLuu}>{tao.dangLuu ? "Đang tạo..." : "Tạo phiếu"}</button>
            </div>
          </form>
        </div>
      )}

      {xem && (
        <div className="gpp-nen" onClick={() => setXem(null)}>
          <div className="gpp-hop rsa-hop-xem" role="dialog" aria-modal="true" aria-label="Số liệu đã kiểm" onClick={(e) => e.stopPropagation()}>
            <div className="card-head gpp-hop-dau">
              <h3>{xem.p.ma_shop} - đã kiểm {xem.rows ? `(${xem.rows.length})` : ""}</h3>
              <button type="button" className="gpp-dong" onClick={() => setXem(null)} aria-label="Đóng" title="Đóng">✕</button>
            </div>
            <div className="rsa-xem">
              {xem.loi ? <span className="gpp-loi">{xem.loi}</span> : !xem.rows ? "Đang tải..." : !xem.rows.length ? "Chưa có sản phẩm nào." : (
                <table>
                  <thead><tr><th>Sản phẩm</th><th>SL</th><th>Số lô</th><th>Hạn dùng</th><th>Lúc kiểm</th></tr></thead>
                  <tbody>
                    {xem.rows.map((d) => (
                      <tr key={d.id}>
                        <td style={{ textAlign: "left" }}>{d.ma_sp} - {d.ten}</td>
                        <td><strong>{chuSoLuong(d)}</strong></td>
                        <td>{d.so_lo || "-"}</td>
                        <td>{d.han_dung ? fmtDate(d.han_dung) : "-"}</td>
                        <td>{d.luc}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
