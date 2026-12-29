import { Fragment, useEffect, useRef, useState } from "react";
import { getShopGpp, getLichGpp, themLichGpp, suaLichGpp, xoaLichGpp, nhanLichGpp, hoanTatLichGpp, getLienHeGpp, taiExcelLichGpp, capNhatTienDoGpp, getNguoiXuLyGpp } from "../lib/api";
import { fmtDate } from "./TruyThuCards";
import { chep, EmailCopy } from "./TraCuuVer2";

// Tab "Theo dõi lịch tái GPP" (chốt 28/12). Máy chủ: backend/app/routers/ho_tro_gpp.py.
const LOAI = ["Tái GPP", "Kiểm Tra Đột Xuất", "Khác"];
const TRONG = { ma: "", loai: LOAI[0], khoang: false, ngayTu: "", ngayDen: "", nguoiId: null, nguoiChu: "" };
// Trạng thái: Lịch mới (chưa ai nhận) -> Đã nhận -> Hoàn tất. Mọi user đều xem được mọi lịch.
const TRANG_THAI = [
  { key: "moi", ten: "Lịch mới", trong: "Chưa có lịch mới nào." },
  { key: "da_nhan", ten: "Đã nhận", trong: "Chưa có lịch nào đang xử lý." },
  { key: "hoan_tat", ten: "Hoàn tất", trong: "Chưa có lịch nào hoàn tất." },
];

// Cột "Ngày đến lịch" = ngày dự kiến - hôm nay (giờ Việt Nam). Lịch nhập khoảng ngày: trong khoảng đó tính là "Hôm nay".
const homNayVn = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date()); // "2026-12-28"
const soNgay = (tu, den) => Math.round((Date.parse(den) - Date.parse(tu)) / 86400000);
// Số ngày đến lịch: > 0 còn N ngày, 0 hôm nay, < 0 đã qua.
const conNgay = (r, homNay) => {
  const con = soNgay(homNay, r.ngay_tu);
  if (con > 0) return con;
  const qua = soNgay(r.ngay_den || r.ngay_tu, homNay);
  return qua > 0 ? -qua : 0;
};
function NgayDenLich({ r, homNay }) {
  const con = conNgay(r, homNay);
  if (con < 0) return <span className="gpp-con gpp-qua">Đã qua {-con} ngày</span>;
  if (con === 0) return <span className="gpp-con gpp-gap">Hôm nay</span>;
  return <span className={con <= 2 ? "gpp-con gpp-gap" : "gpp-con"}>Còn {con} ngày</span>; // còn 2 - 1 ngày + "Hôm nay": màu đỏ
}

// 1 người liên hệ trong popup: tên + chức danh, email (chạm để copy), số điện thoại (chạm để gọi).
function NguoiLienHe({ p }) {
  return (
    <div className="gpp-nguoi">
      <div><strong>{p.ten || "—"}</strong>{p.chuc_danh && <span className="gpp-loai">{p.chuc_danh}</span>}</div>
      {p.email && <EmailCopy email={p.email} />}
      {p.sdt && <a className="ttv2-lien-he" href={`tel:${String(p.sdt).replace(/[^\d+]/g, "")}`}>📞 {p.sdt}</a>}
    </div>
  );
}

// Địa chỉ GPP của shop (file tải ở "Dữ Liệu hỗ trợ GPP") — chạm để copy nguyên văn.
function DiaChiCopy({ diaChi }) {
  const [bao, setBao] = useState("");
  const hen = useRef(null);
  useEffect(() => () => clearTimeout(hen.current), []);
  async function onClick() {
    const ok = await chep(diaChi);
    setBao(ok ? "✓" : "✕");
    clearTimeout(hen.current);
    hen.current = setTimeout(() => setBao(""), 1500);
  }
  return (
    <button type="button" className="gpp-dia-chi" onClick={onClick} title="Chạm để copy địa chỉ">
      <span className="gpp-dia-chi-bieu" aria-live="polite">{bao || "⧉"}</span>
      <span>{diaChi}</span>
    </button>
  );
}

const khongDau = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().trim();

// Ô "KSNB xử lý": gõ để tìm, CHỈ nhận tên chọn từ danh sách user của web (chữ gõ chưa khớp ai thì id = null, không lưu được).
function ChonNguoiXuLy({ ds, loiDs, chu, id, onDoi }) {
  const [mo, setMo] = useState(false);
  const [vt, setVt] = useState(0); // gợi ý đang trỏ tới bằng phím ↑ ↓
  const khung = useRef(null);
  const daChon = id ? ds?.find((p) => p.id === id) : null;
  const tu = khongDau(chu);
  const goiY = !ds ? [] : !tu || daChon?.ten === chu ? ds : ds.filter((p) => ` ${khongDau(p.ten)}`.includes(` ${tu}`) || khongDau(p.ma).startsWith(tu)); // khớp từ đầu chữ
  const chon = (p) => { onDoi(p.id, p.ten); setMo(false); };
  const go = (v) => {
    const k = khongDau(v);
    const khop = (ds || []).filter((p) => khongDau(p.ten) === k || khongDau(p.ma) === k);
    onDoi(khop.length === 1 ? khop[0].id : null, v);
    setMo(true);
    setVt(0);
  };
  const phim = (e) => {
    if (e.key === "Escape" && mo) { e.stopPropagation(); setMo(false); return; } // Esc: đóng gợi ý, chưa đóng popup
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setMo(true);
      setVt((x) => Math.max(0, Math.min(goiY.length - 1, x + (e.key === "ArrowDown" ? 1 : -1))));
    } else if (e.key === "Enter" && mo && goiY[vt] && !id) {
      e.preventDefault();
      chon(goiY[vt]);
    }
  };
  useEffect(() => { khung.current?.querySelector(".gpp-goi-y .active")?.scrollIntoView({ block: "nearest" }); }, [vt]);
  const vaoO = () => {
    setMo(true);
    setVt(0);
    // Điện thoại: đẩy ô lên đầu khung để bàn phím không che danh sách gợi ý
    if (window.matchMedia("(max-width:640px)").matches) setTimeout(() => khung.current?.scrollIntoView({ block: "start", behavior: "smooth" }), 300);
  };
  const roiO = () => { setMo(false); if (daChon) onDoi(daChon.id, daChon.ten); };

  return (
    <div className="gpp-nhan" ref={khung}>
      <span>KSNB xử lý <small>(không bắt buộc)</small></span>
      <div className="gpp-chon">
        <input type="text" className="gpp-o" value={chu} onChange={(e) => go(e.target.value)} onFocus={vaoO} onClick={() => setMo(true)} onBlur={roiO} onKeyDown={phim}
          placeholder="Gõ tên để chọn" autoComplete="off" autoCorrect="off" spellCheck={false} aria-label="KSNB xử lý" />
        {chu && <button type="button" className="gpp-chon-xoa" onMouseDown={(e) => e.preventDefault()} onClick={() => go("")} aria-label="Bỏ người xử lý" title="Bỏ người xử lý">✕</button>}
      </div>
      {mo && ds && (
        <ul className="gpp-goi-y" onMouseDown={(e) => e.preventDefault()}>
          {goiY.map((p, i) => (
            <li key={p.id}>
              <button type="button" tabIndex={-1} className={p.id === id || (!id && i === vt) ? "active" : ""} onClick={() => chon(p)}>
                <span>{p.ten}</span><small>{[p.ma !== p.ten && p.ma, p.vp].filter(Boolean).join(" · ")}</small>
              </button>
            </li>
          ))}
          {!goiY.length && <li className="gpp-goi-y-trong">Không có user nào tên này.</li>}
        </ul>
      )}
      {loiDs ? <span className="gpp-loi">{loiDs}</span> : !mo && chu.trim() && !id && <span className="gpp-loi">Chọn 1 tên trong danh sách gợi ý, hoặc xoá trống.</span>}
    </div>
  );
}

export default function LichTaiGppTab() {
  const [rows, setRows] = useState(null);
  const [loi, setLoi] = useState("");
  const [chuaCoVp, setChuaCoVp] = useState(false); // tài khoản chưa khai VP HCM / VP HNI
  const [mo, setMo] = useState(false);
  const [sua, setSua] = useState(null); // dòng đang sửa; null = thêm mới
  const [f, setF] = useState(TRONG);
  const [shop, setShop] = useState(null);
  const [loiShop, setLoiShop] = useState("");
  const [loiLuu, setLoiLuu] = useState("");
  const [dangLuu, setDangLuu] = useState(false);
  const [tab, setTab] = useState("moi");
  const [dangGui, setDangGui] = useState(null); // id dòng đang bấm Nhận / Hoàn tất
  const [lh, setLh] = useState(null); // popup liên hệ: { id, data, loi }
  const [td, setTd] = useState(null); // popup tiến độ: { r, noiDung, loi, dangLuu }
  const [dsNguoi, setDsNguoi] = useState(null); // user KSNB để gợi ý ô "KSNB xử lý"
  const [loiNguoi, setLoiNguoi] = useState("");

  // Tab Hoàn tất chỉ tải 10 ngày gần nhất; kéo xuống cuối thì xin thêm (server trả ngay_tiep = số ngày của lần sau).
  const [kho, setKho] = useState({ tong: 0, ngayTiep: null, ngay: 10, duocTai: false, duocGan: false });
  const [dangTaiThem, setDangTaiThem] = useState(false);
  const [dangXuat, setDangXuat] = useState(false);
  const ngayXem = useRef(10);
  const lanTai = useRef(0);
  const khoaThem = useRef(false);
  const cuoi = useRef(null);

  const tai = () => {
    const lan = ++lanTai.current;
    const ngay = ngayXem.current;
    return getLichGpp(ngay).then((r) => {
      if (lan !== lanTai.current) return; // đã có lần tải mới hơn
      setRows(r.rows); setChuaCoVp(r.chua_co_vp); setLoi("");
      setKho({ tong: r.tong_hoan_tat, ngayTiep: r.ngay_tiep, ngay, duocTai: r.duoc_tai, duocGan: r.duoc_gan });
    }).catch((e) => { if (lan === lanTai.current) setLoi(e.message || "Không tải được danh sách"); });
  };
  useEffect(() => { tai(); }, []);

  const xemThem = () => {
    if (khoaThem.current || !kho.ngayTiep) return;
    khoaThem.current = true;
    setDangTaiThem(true);
    ngayXem.current = kho.ngayTiep;
    tai().finally(() => { khoaThem.current = false; setDangTaiThem(false); });
  };
  useEffect(() => {
    if (tab !== "hoan_tat" || !kho.ngayTiep) return;
    const cuon = () => { if (cuoi.current && cuoi.current.getBoundingClientRect().top <= window.innerHeight + 40) xemThem(); };
    window.addEventListener("scroll", cuon, { capture: true, passive: true });
    return () => window.removeEventListener("scroll", cuon, { capture: true });
  }, [tab, kho.ngayTiep]);

  async function xuatExcel() {
    setDangXuat(true);
    try { await taiExcelLichGpp(); } catch (e) { window.alert(e.message || "Không tải được file"); }
    setDangXuat(false);
  }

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
  const hienNguoi = kho.duocGan && sua?.trang_thai !== "hoan_tat";
  const nguoiHopLe = !hienNguoi || !f.nguoiChu.trim() || !!f.nguoiId;
  const duDieuKien = shop && f.ngayTu && (!f.khoang || f.ngayDen) && nguoiHopLe;
  const chonChinhMinh = !!dsNguoi?.find((p) => p.id === f.nguoiId)?.toi;
  useEffect(() => { // mỗi lần mở popup thì tải lại danh sách (user mới tạo / vừa khoá được cập nhật)
    if (!mo || !kho.duocGan) return;
    setLoiNguoi("");
    getNguoiXuLyGpp().then(setDsNguoi).catch((e) => setLoiNguoi(e.message || "Không tải được danh sách người xử lý"));
  }, [mo, kho.duocGan]);

  // Popup "Thêm / Sửa lịch GPP": thêm mới thì form trống, sửa thì điền sẵn; đóng bằng ✕, Huỷ hoặc phím Esc (bấm ra ngoài không đóng để khỏi mất chữ đang gõ).
  const moPopup = () => { setSua(null); setF(TRONG); setLoiLuu(""); setMo(true); };
  const moSua = (r) => {
    setSua(r);
    setF({ ma: r.ma_shop, loai: r.loai, khoang: !!r.ngay_den, ngayTu: r.ngay_tu, ngayDen: r.ngay_den || "", nguoiId: r.nguoi_nhan_id || null, nguoiChu: r.nguoi_nhan || "" });
    setLoiLuu("");
    setMo(true);
  };
  const dong = () => { setMo(false); setSua(null); setF(TRONG); setLoiLuu(""); };
  // Popup "Liên hệ shop" (bấm vào 1 dòng ở tab Đã nhận)
  const moLienHe = (r) => {
    setLh({ id: r.id });
    getLienHeGpp(r.id)
      .then((data) => setLh((x) => (x?.id === r.id ? { id: r.id, data } : x)))
      .catch((e) => setLh((x) => (x?.id === r.id ? { id: r.id, loi: e.message || "Không tải được thông tin liên hệ" } : x)));
  };
  const coPopup = mo || !!lh || !!td;
  useEffect(() => {
    if (!coPopup) return;
    const phim = (e) => { if (e.key === "Escape") { dong(); setLh(null); setTd(null); } };
    window.addEventListener("keydown", phim);
    document.body.style.overflow = "hidden"; // khoá cuộn trang phía sau (điện thoại hay bị cuộn theo)
    return () => { window.removeEventListener("keydown", phim); document.body.style.overflow = ""; };
  }, [coPopup]);

  async function luu(e) {
    e.preventDefault();
    if (!duDieuKien || dangLuu) return;
    setDangLuu(true);
    setLoiLuu("");
    try {
      const body = { ma_shop: shop.ma_shop, loai: f.loai, ngay_tu: f.ngayTu, ngay_den: f.khoang ? f.ngayDen : null };
      // Người xử lý: chỉ gửi khi có đổi, để sửa ngày không vô tình ghi đè người vừa bấm "Nhận"
      if (hienNguoi && f.nguoiId !== (sua?.nguoi_nhan_id || null)) body.nguoi_xu_ly = f.nguoiId;
      const kq = await (sua ? suaLichGpp(sua.id, body) : themLichGpp(body));
      await tai();
      setTab(kq.trang_thai); // có gán người thì lịch nằm ở tab Đã nhận, chưa gán thì Lịch mới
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

  const doiTab = (k) => { ngayXem.current = 10; setTab(k); tai(); }; // tải lại để thấy người khác vừa nhận / hoàn tất

  // Bấm Nhận / Hoàn tất (hỏi lại vì không hoàn tác được); lỗi (vd người khác vừa nhận trước) thì báo rồi tải lại.
  async function chuyen(r, goi, cauHoi) {
    if (dangGui || !window.confirm(cauHoi)) return;
    setDangGui(r.id);
    try {
      await goi(r.id);
    } catch (err) {
      alert(err.message || "Không thực hiện được");
    }
    await tai();
    setDangGui(null);
  }
  const nhan = (r) => chuyen(r, nhanLichGpp, `Nhận xử lý lịch "${r.loai}" của shop ${r.ma_shop} - ${r.ten_shop}?`);
  const hoanTat = (r) => chuyen(r, hoanTatLichGpp, `Xác nhận đã HOÀN TẤT lịch "${r.loai}" của shop ${r.ma_shop} - ${r.ten_shop}?`);

  const ngayHien = (r) => `${fmtDate(r.ngay_tu)}${r.ngay_den ? ` – ${fmtDate(r.ngay_den)}` : ""}`;
  const homNay = homNayVn();
  // Tab "Đã nhận": lịch của mình lên trên; trong mỗi nhóm (và ở "Lịch mới") ngày đến lịch ngắn nhất lên trên. "Hoàn tất": vừa xong lên trên.
  const theoNgay = (a, b) => conNgay(a, homNay) - conNgay(b, homNay) || a.ngay_tu.localeCompare(b.ngay_tu) || a.id - b.id;
  const sapXep = {
    moi: theoNgay,
    da_nhan: (a, b) => Number(b.cua_toi) - Number(a.cua_toi) || theoNgay(a, b),
    hoan_tat: (a, b) => (b.luc_hoan_tat || "").localeCompare(a.luc_hoan_tat || ""),
  };
  const trongTab = (rows || []).filter((r) => r.trang_thai === tab).sort(sapXep[tab]);

  // Nhận: mọi user. Hoàn tất: người đã nhận hoặc admin. Sửa / Xoá: người đã thêm lịch đó hoặc admin.
  async function luuTienDo(e) {
    e.preventDefault();
    if (td.dangLuu) return;
    setTd({ ...td, loi: "", dangLuu: true });
    try {
      await capNhatTienDoGpp(td.r.id, td.noiDung);
      setTd(null);
      tai();
    } catch (err) {
      setTd((x) => x && { ...x, loi: err.message || "Không lưu được tiến độ", dangLuu: false });
    }
  }

  const nutTacVu = (r) => (r.trang_thai === "moi" || r.duoc_hoan_tat || r.duoc_sua) && (
    <div className="gpp-tac-vu" onClick={(e) => e.stopPropagation()}>
      {r.trang_thai === "moi" && <button type="button" className="gpp-chinh" disabled={dangGui === r.id} onClick={() => nhan(r)}>Nhận</button>}
      {r.duoc_cap_nhat && <button type="button" className="gpp-cap-nhat" onClick={() => setTd({ r, noiDung: r.tien_do || "" })}>Cập nhật tiến độ</button>}
      {r.duoc_hoan_tat && <button type="button" className="gpp-chinh gpp-xong" disabled={dangGui === r.id} onClick={() => hoanTat(r)}>Hoàn tất</button>}
      {r.duoc_sua && (
        <>
          <button type="button" onClick={() => moSua(r)} aria-label={`Sửa lịch shop ${r.ma_shop}`} title="Sửa">Sửa</button>
          <button type="button" className="gpp-xoa" onClick={() => xoa(r)} aria-label={`Xoá lịch shop ${r.ma_shop}`} title="Xoá">Xoá</button>
        </>
      )}
    </div>
  );
  const xemLienHe = tab === "da_nhan"; // tab Đã nhận: bấm dòng để xem liên hệ, thông tin ASM chỉ hiện trong đó
  // Tab Đã nhận: chừa 1 dòng trống giữa lịch của mình (ở trên) và lịch người khác nhận
  const chiaO = (r, i) => xemLienHe && i > 0 && trongTab[i - 1].cua_toi && !r.cua_toi;
  const bamDuoc = (r) => xemLienHe && r.cua_toi; // chỉ lịch mình nhận mới mở được liên hệ
  const xongLuc = (r) => `${fmtDate(r.ngay_hoan_tat)}${r.nguoi_hoan_tat && r.nguoi_hoan_tat !== r.nguoi_nhan ? ` · ${r.nguoi_hoan_tat}` : ""}`;

  return (
    <div className="card">
      <div className="card-head gpp-dau">
        <h3>Lịch tái GPP</h3>
        <div className="gpp-dau-nut">
          {kho.duocTai && (
            <button type="button" className="gpp-nut gpp-phu" onClick={xuatExcel} disabled={dangXuat}>{dangXuat ? "Đang tải..." : "⬇ Tải Excel"}</button>
          )}
          <button type="button" className="gpp-nut" onClick={moPopup}>➕ Thêm lịch GPP</button>
        </div>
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
              {shop?.vp_khac && !chonChinhMinh && (
                <div className="gpp-luu-y">Shop này do <strong>{shop.vp_khac}</strong> hỗ trợ: lưu xong sẽ không hiện trong danh sách của bạn.</div>
              )}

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

              {hienNguoi && <ChonNguoiXuLy ds={dsNguoi} loiDs={loiNguoi} chu={f.nguoiChu} id={f.nguoiId} onDoi={(nguoiId, nguoiChu) => { setF((x) => ({ ...x, nguoiId, nguoiChu })); setLoiLuu(""); }} />}

              {loiLuu && <span className="gpp-loi">{loiLuu}</span>}
            </div>

            <div className="gpp-hop-chan">
              <button type="button" className="gpp-nut gpp-phu" onClick={dong}>Huỷ</button>
              <button type="submit" className="gpp-nut" disabled={!duDieuKien || dangLuu}>{dangLuu ? "Đang lưu..." : "Lưu"}</button>
            </div>
          </form>
        </div>
      )}

      <div className="gpp-tabs" role="tablist">
        {TRANG_THAI.map((t) => (
          <button key={t.key} type="button" role="tab" aria-selected={tab === t.key} className={`gpp-tab-${t.key}${tab === t.key ? " active" : ""}`} onClick={() => doiTab(t.key)}>
            {t.ten}{rows && <span>{t.key === "hoan_tat" ? kho.tong : rows.filter((r) => r.trang_thai === t.key).length}</span>}
          </button>
        ))}
      </div>

      {td && (
        <div className="gpp-nen">
          <form onSubmit={luuTienDo} className="gpp-hop" role="dialog" aria-modal="true" aria-label="Cập nhật tiến độ">
            <div className="card-head gpp-hop-dau">
              <h3>Cập nhật tiến độ</h3>
              <button type="button" className="gpp-dong" onClick={() => setTd(null)} aria-label="Đóng" title="Đóng">✕</button>
            </div>
            <div className="gpp-hop-than">
              <div className="gpp-lh-shop"><strong>{td.r.ma_shop}</strong> - {td.r.ten_shop}</div>
              <label className="gpp-nhan">
                Tiến độ hỗ trợ
                <textarea className="gpp-o gpp-van-ban" rows={5} maxLength={500} autoFocus value={td.noiDung} onChange={(e) => setTd({ ...td, noiDung: e.target.value })} />
              </label>
              {td.loi && <span className="gpp-loi">{td.loi}</span>}
            </div>
            <div className="gpp-hop-chan">
              <button type="button" className="gpp-nut gpp-phu" onClick={() => setTd(null)}>Huỷ</button>
              <button type="submit" className="gpp-nut" disabled={td.dangLuu}>{td.dangLuu ? "Đang lưu..." : "Lưu"}</button>
            </div>
          </form>
        </div>
      )}

      {lh && (
        <div className="gpp-nen" onClick={() => setLh(null)}>
          <div className="gpp-hop" role="dialog" aria-modal="true" aria-label="Liên hệ shop" onClick={(e) => e.stopPropagation()}>
            <div className="card-head gpp-hop-dau">
              <h3>Liên hệ shop</h3>
              <button type="button" className="gpp-dong" onClick={() => setLh(null)} aria-label="Đóng" title="Đóng">✕</button>
            </div>
            <div className="gpp-hop-than">
              {lh.loi ? (
                <span className="gpp-loi">{lh.loi}</span>
              ) : !lh.data ? (
                <span>Đang tải...</span>
              ) : (
                <>
                  <div className="gpp-lh-shop"><strong>{lh.data.ma_shop}</strong> - {lh.data.ten_shop}</div>
                  {!lh.data.co_du_lieu && <span className="gpp-loi">Shop không còn trong dữ liệu Thông tin nhân viên.</span>}
                  <section>
                    <h4>Địa chỉ GPP</h4>
                    {lh.data.dia_chi_gpp ? <DiaChiCopy key={lh.id} diaChi={lh.data.dia_chi_gpp} /> : <p>Chưa có địa chỉ GPP của shop này trong dữ liệu.</p>}
                  </section>
                  <section>
                    <h4>ASM</h4>
                    <NguoiLienHe p={lh.data.asm} />
                  </section>
                  <section>
                    <h4>Quản lý shop</h4>
                    {lh.data.thieu_quan_ly && (
                      <p>Shop chưa có Quản lý trong dữ liệu{lh.data.quan_ly.length ? " — dưới đây là Trưởng ca." : "."}</p>
                    )}
                    {lh.data.quan_ly.map((p, i) => <NguoiLienHe key={i} p={p} />)}
                  </section>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {loi ? (
        <div className="gpp-trong">{loi}</div>
      ) : !rows ? (
        <div className="gpp-trong">Đang tải...</div>
      ) : !trongTab.length ? (
        <div className="gpp-trong">
          {chuaCoVp && tab !== "hoan_tat"
            ? "Tài khoản chưa khai Khu vực làm việc (VP HCM / VP HNI) nên chưa thấy lịch ở tab này. Nhờ admin khai giúp ở mục Quản lý tài khoản."
            : tab === "hoan_tat" && kho.tong ? `Chưa có lịch nào hoàn tất trong ${kho.ngay} ngày qua.`
            : TRANG_THAI.find((t) => t.key === tab).trong}
        </div>
      ) : (
        <>
          {/* PC: bảng */}
          <div className="gpp-bang">
            <table>
              <thead>
                <tr>
                  <th>Vùng</th><th>Shop</th>{!xemLienHe && <th>ASM</th>}<th>Loại hỗ trợ</th><th>Ngày dự kiến</th>
                  {tab !== "hoan_tat" && <th>Ngày đến lịch</th>}
                  {tab !== "moi" && <th>Người nhận</th>}
                  {tab === "da_nhan" && <th>Tiến độ hỗ trợ</th>}
                  {tab === "hoan_tat" && <th>Ngày hoàn tất</th>}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {trongTab.map((r, i) => (
                  <Fragment key={r.id}>
                  {chiaO(r, i) && <tr className="gpp-ngan" aria-hidden="true"><td colSpan={8} /></tr>}
                  <tr className={bamDuoc(r) ? "gpp-bam gpp-cua-toi" : ""} onClick={bamDuoc(r) ? () => moLienHe(r) : undefined}>
                    <td style={{ whiteSpace: "nowrap" }}>{r.vung}</td>
                    <td className="gpp-cot-shop">
                      {bamDuoc(r) ? (
                        <button type="button" className="gpp-lien-ket" title="Xem liên hệ ASM / Quản lý"><strong>{r.ma_shop}</strong> - {r.ten_shop}</button>
                      ) : (
                        <><strong>{r.ma_shop}</strong> - {r.ten_shop}</>
                      )}
                    </td>
                    {!xemLienHe && <td>{r.asm}</td>}
                    <td style={{ whiteSpace: "nowrap" }}>{r.loai}</td>
                    <td>
                      <span style={{ whiteSpace: "nowrap" }}>{fmtDate(r.ngay_tu)}</span>
                      {r.ngay_den && <> <span style={{ whiteSpace: "nowrap" }}>– {fmtDate(r.ngay_den)}</span></>}
                    </td>
                    {tab !== "hoan_tat" && <td><NgayDenLich r={r} homNay={homNay} /></td>}
                    {tab !== "moi" && <td><strong>{r.nguoi_nhan}</strong></td>}
                    {tab === "da_nhan" && (
                      <td className="gpp-cot-tien-do">
                        {r.tien_do ? <><span className="gpp-tien-do">{r.tien_do}</span><small>{r.tien_do_boi} · {r.tien_do_luc}</small></> : "—"}
                      </td>
                    )}
                    {tab === "hoan_tat" && <td>{xongLuc(r)}</td>}
                    <td>{nutTacVu(r)}</td>
                  </tr>
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          {/* Điện thoại: mỗi lịch 1 thẻ, không phải cuộn ngang */}
          <ul className="gpp-the">
            {trongTab.map((r, i) => (
              <Fragment key={r.id}>
              {chiaO(r, i) && <li className="gpp-ngan" aria-hidden="true" />}
              <li className={bamDuoc(r) ? "gpp-bam gpp-cua-toi" : ""} onClick={bamDuoc(r) ? () => moLienHe(r) : undefined}>
                <div className="gpp-the-dong1">
                  <strong className="gpp-the-vung">{r.vung || "—"}</strong>
                  <span className="gpp-loai">{r.loai}</span>
                </div>
                <div className="gpp-the-ten"><strong>{r.ma_shop}</strong> - {r.ten_shop}</div>
                <div className="gpp-the-ngay">
                  <span>{ngayHien(r)}</span>
                  {tab === "hoan_tat" ? <span className="gpp-con gpp-qua">✓ {xongLuc(r)}</span> : <NgayDenLich r={r} homNay={homNay} />}
                </div>
                {tab === "da_nhan" && r.tien_do && (
                  <div className="gpp-the-tien-do">
                    <span className="gpp-tien-do"><strong>Tiến độ:</strong> {r.tien_do}</span>
                    <small>{r.tien_do_boi} · {r.tien_do_luc}</small>
                  </div>
                )}
                <div className="gpp-the-chan">
                  <span className="gpp-the-phu">
                    {!xemLienHe && <>ASM: {r.asm || "—"}{r.nguoi_nhan && <br />}</>}
                    {r.nguoi_nhan && <>Người nhận: <strong>{r.nguoi_nhan}</strong></>}
                    {bamDuoc(r) && <><br /><button type="button" className="gpp-lien-ket">Xem liên hệ ›</button></>}
                  </span>
                  {nutTacVu(r)}
                </div>
              </li>
              </Fragment>
            ))}
          </ul>
        </>
      )}

      {tab === "hoan_tat" && rows && !loi && kho.tong > 0 && (
        <div className="gpp-them" ref={cuoi}>
          <span>Đang hiện lịch hoàn tất trong {kho.ngay} ngày gần nhất</span>
          {kho.ngayTiep && (
            <button type="button" className="gpp-nut gpp-phu" onClick={xemThem} disabled={dangTaiThem}>{dangTaiThem ? "Đang tải..." : "Xem thêm ↓"}</button>
          )}
        </div>
      )}
    </div>
  );
}
