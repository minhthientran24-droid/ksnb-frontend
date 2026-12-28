import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import { getThongTinNhanVien, timNhanVienVer2, shopNhanVienVer2, asmNhanVienVer2, lichSuNhanVienVer2 } from "../lib/api";
import { fmtDate, fmtMoney, fmtThang, fmtHeSo, moneyStyle, REDMONEY } from "./TruyThuCards";

const so = (n) => (n || 0).toLocaleString("vi-VN");
const soDienThoai = (s) => String(s || "").replace(/[^\d+]/g, "");

function Vx() {
  return <span className="ttv2-vx">VX</span>;
}

function Goi({ sdt }) {
  return sdt ? <a className="ttv2-lien-he" href={`tel:${soDienThoai(sdt)}`}>📞 {sdt}</a> : null;
}

// Chép vào bộ nhớ tạm; cách 2 dành cho trình duyệt cũ / không cho dùng clipboard API.
async function chep(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const o = document.createElement("textarea");
    o.value = text;
    o.setAttribute("readonly", "");
    o.style.position = "fixed";
    o.style.opacity = "0";
    document.body.appendChild(o);
    o.select();
    o.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    o.remove();
    return ok;
  }
}

function EmailCopy({ email, gon }) {
  const [bao, setBao] = useState("");
  const hen = useRef(null);
  useEffect(() => () => clearTimeout(hen.current), []);
  async function onClick() {
    const ok = await chep(email);
    setBao(ok ? "✓ Đã copy" : "Không copy được");
    clearTimeout(hen.current);
    hen.current = setTimeout(() => setBao(""), 1500);
  }
  return (
    <button type="button" className="ttv2-email" onClick={onClick} title="Chạm để copy email">
      <span aria-live="polite">{bao || (gon ? <EmailGon email={email} /> : `⧉ ${email}`)}</span>
    </button>
  );
}

// Màn hình điện thoại ẩn đuôi @fpt.com cho vừa 1 dòng (chạm vẫn copy đủ email).
function EmailGon({ email }) {
  const i = email.toLowerCase().indexOf("@fpt.com");
  return i > 0 ? <>{email.slice(0, i)}<span className="ttv2-duoi">{email.slice(i)}</span></> : email;
}

// ASM / RSM / PRSM của shop: mỗi người 1 dòng (chức danh, tên, email, số điện thoại). Hẹp quá thì email + SĐT xuống cùng nhau.
function DongQuanLy({ vai, ten, email, sdt }) {
  return (
    <div className="ttv2-ql-dong">
      <span className="ttv2-vai">{vai}</span>
      <strong>{ten}</strong>
      <span className="ttv2-ql-lh">
        {email && <EmailCopy email={email} gon />}
        {sdt && <a className="ttv2-lien-he" href={`tel:${soDienThoai(sdt)}`}>{sdt}</a>}
      </span>
    </div>
  );
}

// 1 người gọn trong 2 dòng: tên + chức danh; email (chạm để copy) + số điện thoại (chạm để gọi).
function NguoiGon({ ten, chuc, quanLy, email, sdt, className = "" }) {
  return (
    <div className={`ttv2-nguoi ${className}`}>
      <div className="ttv2-dong1">
        <strong>{ten}</strong>
        {chuc && <span className={quanLy ? "ttv2-chuc ttv2-ql" : "ttv2-chuc"} title={chuc}>{chuc}</span>}
      </div>
      {(email || sdt) && (
        <div className="ttv2-dong2">
          {email && <EmailCopy email={email} />}
          <Goi sdt={sdt} />
        </div>
      )}
    </div>
  );
}

// 1 dòng shop bấm được. phu = dòng chữ phụ bên dưới.
function ShopRow({ s, phu, onOpen }) {
  return (
    <button type="button" className="ttv2-item" onClick={() => onOpen(s.ma)}>
      <span className="ttv2-item-main">
        <span className="ttv2-item-title">{s.ma} {s.vx && <Vx />}</span>
        <span className="ttv2-item-sub">{s.ten}</span>
        {phu && <span className="ttv2-item-sub ttv2-mo">{phu}</span>}
      </span>
      <span className="ttv2-arrow" aria-hidden="true">›</span>
    </button>
  );
}

function CatBot({ total, shown, don }) {
  if (total <= shown) return null;
  return <div className="ttv2-card ttv2-note">Đang hiện {so(shown)}/{so(total)} {don} đầu — gõ cụ thể hơn để thu hẹp.</div>;
}

// Theo tỉnh: gom theo ASM phụ trách, trong cùng ASM shop VX lên trên (backend đã xếp).
function KetQuaTinh({ tinh, onShop }) {
  return tinh.map((t) => (
    <div key={t.ten}>
      <div className="ttv2-card">
        <div className="ttv2-title">{t.ten}</div>
        <div className="ttv2-note">
          {so(t.so_shop)} shop, trong đó {so(t.so_vx)} shop VX · {so(t.so_asm)} ASM
        </div>
      </div>
      {t.nhom.map((g) => (
        <section className="ttv2-nhom" key={g.key}>
          <div className="ttv2-nhom-head">
            <span>{g.asm ? `ASM ${g.asm}` : "Chưa có ASM"} <span className="ttv2-mo">· {so(g.shops.length)} shop</span></span>
            <Goi sdt={g.sdt} />
          </div>
          <div className="ttv2-list">
            {g.shops.map((s) => <ShopRow key={s.ma} s={s} onOpen={onShop} />)}
          </div>
        </section>
      ))}
    </div>
  ));
}

function NguoiRow({ p, onShop }) {
  return (
    <button type="button" className="ttv2-item" onClick={() => onShop(p.ma_shop)}>
      <span className="ttv2-item-main">
        <span className="ttv2-item-title">{p.ten}</span>
        <span className="ttv2-item-sub">{p.chuc_danh || "Chưa có chức danh"}</span>
        {p.email && <span className="ttv2-item-sub">{p.email}</span>}
        <span className="ttv2-item-sub ttv2-mo">{p.ma_shop} {p.vx && <Vx />} · {p.ten_shop}</span>
      </span>
      <span className="ttv2-arrow" aria-hidden="true">›</span>
    </button>
  );
}

// ASM trước, rồi quản lý, rồi nhân viên còn lại.
function KetQuaNguoi({ asm, nguoi, onShop, onAsm }) {
  const quanLy = nguoi.list.filter((p) => p.quan_ly);
  const conLai = nguoi.list.filter((p) => !p.quan_ly);
  return (
    <>
      {asm.list.length > 0 && (
        <section className="ttv2-nhom">
          <div className="ttv2-nhom-head"><span>ASM <span className="ttv2-mo">· {so(asm.total)}</span></span></div>
          <div className="ttv2-list">
            {asm.list.map((a) => (
              <button type="button" className="ttv2-item" key={a.key} onClick={() => onAsm(a.key)}>
                <span className="ttv2-item-main">
                  <span className="ttv2-item-title">{a.ten}</span>
                  <span className="ttv2-item-sub">Phụ trách {so(a.so_shop)} shop ({so(a.so_vx)} VX)</span>
                  {a.email && <span className="ttv2-item-sub">{a.email}</span>}
                  {a.sdt && <span className="ttv2-item-sub ttv2-mo">SĐT {a.sdt}</span>}
                </span>
                <span className="ttv2-arrow" aria-hidden="true">›</span>
              </button>
            ))}
          </div>
        </section>
      )}
      {quanLy.length > 0 && (
        <section className="ttv2-nhom">
          <div className="ttv2-nhom-head"><span>Quản lý <span className="ttv2-mo">· {so(nguoi.so_quan_ly)}</span></span></div>
          <div className="ttv2-list">{quanLy.map((p, i) => <NguoiRow key={`${p.ma_shop}-${p.email || p.ten}-${i}`} p={p} onShop={onShop} />)}</div>
        </section>
      )}
      {conLai.length > 0 && (
        <section className="ttv2-nhom">
          <div className="ttv2-nhom-head"><span>Nhân viên <span className="ttv2-mo">· {so(nguoi.total - (nguoi.so_quan_ly || 0))}</span></span></div>
          <div className="ttv2-list">{conLai.map((p, i) => <NguoiRow key={`${p.ma_shop}-${p.email || p.ten}-${i}`} p={p} onShop={onShop} />)}</div>
        </section>
      )}
      <CatBot total={nguoi.total} shown={nguoi.list.length} don="người" />
    </>
  );
}

// Cùng ngưỡng với @media của .ttv2-sheet trong globals.css: từ đây trở lên chi tiết nằm trong trang (PC).
const MAN_HINH_RONG = "(min-width:1024px)";

// Khung chi tiết. Điện thoại: phủ toàn trang (kiểu iPhone). PC: nằm ngay trong trang, cạnh danh sách kết quả.
// an = đang bị màn khác nằm đè (PC không chồng được nên phải ẩn); nhieuCap = đã mở sâu hơn 1 cấp.
function Sheet({ title, onClose, an, nhieuCap, children }) {
  useEffect(() => {
    const pc = window.matchMedia(MAN_HINH_RONG);
    const cu = document.body.style.overflow;
    const dat = () => { document.body.style.overflow = pc.matches ? cu : "hidden"; }; // điện thoại mới khoá cuộn trang nền
    dat();
    pc.addEventListener("change", dat);
    return () => { pc.removeEventListener("change", dat); document.body.style.overflow = cu; };
  }, []);
  return (
    <div className={an ? "ttv2-sheet ttv2-an" : "ttv2-sheet"} role="region" aria-label={title}>
      <div className="ttv2-sheet-head">
        <button type="button" onClick={onClose}>
          <span className="ttv2-mb">‹ Quay lại</span>
          <span className="ttv2-pc">{nhieuCap ? "‹ Quay lại" : "✕ Đóng"}</span>
        </button>
        <strong>{title}</strong>
      </div>
      <div className="ttv2-sheet-body">
        <div className="ttv2">{children}</div>
      </div>
    </div>
  );
}

function useTai(loader, key) {
  const [state, setState] = useState({ key: null, data: null, error: "" });
  useEffect(() => {
    let huy = false;
    loader(key)
      .then((data) => { if (!huy) setState({ key, data, error: "" }); })
      .catch((e) => { if (!huy) setState({ key, data: null, error: e.message || "Không tải được dữ liệu" }); });
    return () => { huy = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return state.key === key ? state : { data: null, error: "" };
}

// "Trên 3M" -> "Trên 3 Tháng", "Từ 1M - 3M" -> "Từ 1 - 3 Tháng"
const doiThang = (s) => String(s).replace(/(\d+)M\s*-\s*(\d+)M/, "$1 - $2 Tháng").replace(/(\d+)M\b/g, "$1 Tháng");

// Viết tắt chức vụ dài cho vừa 1 dòng điện thoại
const gonChucVu = (s) => String(s || "").replace(/quản lý/gi, "QL").replace(/nhân viên/gi, "NV");

// Truy thu thực tế theo nhân viên, 3 đợt gần nhất: đợt mới nhất mở sẵn.
function TruyThuNhanVien({ ky, onNv }) {
  const [mo, setMo] = useState({ 0: true });
  return (
    <div className="ttv2-card">
      <div className="ttv2-title">Truy thu theo nhân viên</div>
      {ky.length === 0 && <div className="ttv2-note">Shop chưa có dữ liệu truy thu thực tế.</div>}
      {ky.map((k, i) => (
        <div className="ttv2-ky" key={`${k.thang}-${k.ngay_kiem_ke}-${i}`}>
          <button type="button" aria-expanded={!!mo[i]} onClick={() => setMo((m) => ({ ...m, [i]: !m[i] }))}>
            <span className="ttv2-item-main">
              <span className="ttv2-item-title">{mo[i] ? "▼" : "▶"} Tháng {fmtThang(k.thang)}</span>
              <span className="ttv2-item-sub ttv2-mo">Kiểm kê {fmtDate(k.ngay_kiem_ke)} · {so(k.nhan_vien.length)} nhân viên</span>
            </span>
            <strong style={REDMONEY}>{fmtMoney(k.tong_truy_thu_shop)}</strong>
          </button>
          {mo[i] && k.nhan_vien.map((n, j) => (
            <div className="ttv2-nguoi ttv2-bam" key={`${n.ma_nv}-${j}`} role="button" tabIndex={0} title="Xem lịch sử truy thu"
              onClick={() => onNv(n.ma_nv)} onKeyDown={(e) => { if (e.key === "Enter") onNv(n.ma_nv); }}>
              <div className="ttv2-tt1" title={[n.ma_nv, n.ten_nv, n.chuc_danh].filter(Boolean).join(" - ")}>
                {n.ma_nv} - <b>{n.ten_nv}</b>{n.chuc_danh ? ` - ${gonChucVu(n.chuc_danh)}` : ""}
              </div>
              <div className="ttv2-tt2">
                <span>{[n.thoi_gian_lam_viec && `Thời gian làm việc: ${doiThang(n.thoi_gian_lam_viec)}`, n.he_so != null && `Hệ Số ${fmtHeSo(n.he_so)}`].filter(Boolean).join(" - ")}</span>
                <strong>{fmtMoney(n.sau_dieu_chinh)}</strong>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

// Ngày kiểm kê gần nhất + trạng thái, kèm giá trị nếu có (kỳ từ 12/2026 có thêm Tổng giá trị kiểm kê).
function KiemKeGanNhat({ kk }) {
  if (!kk) return <div className="ttv2-kk"><span>Kiểm kê gần nhất: chưa có dữ liệu</span></div>;
  const gia = [
    ["Tổng giá trị kiểm kê", kk.tong_gia_tri],
    ["Ước tính truy thu", kk.uoc_tinh],
    ["Truy thu thanh lý", kk.truy_thu_thanh_ly || null],
  ].filter(([, v]) => v !== null && v !== undefined);
  return (
    <div className="ttv2-kk">
      <div>Kiểm kê gần nhất: <strong>{fmtDate(kk.ngay)}</strong> <em className={kk.trang_thai === "Đã kiểm" ? "da" : "dang"}>{kk.trang_thai}</em></div>
      {kk.nguoi_kiem_ke && <div className="ttv2-kk-dong"><span>Người kiểm kê</span><strong>{kk.nguoi_kiem_ke}</strong></div>}
      {gia.map(([ten, v]) => (
        <div className="ttv2-kk-dong" key={ten}><span>{ten}</span><strong style={moneyStyle(v)}>{fmtMoney(v)}</strong></div>
      ))}
    </div>
  );
}

function ShopSheet({ ma, onNv, ...khung }) {
  const { data: d, error } = useTai(shopNhanVienVer2, ma);
  const [xem, setXem] = useState("nv"); // "nv" | "tt" (truy thu)
  return (
    <Sheet title={`Shop ${ma}`} {...khung}>
      {error && <div className="ttv2-card ttv2-note">{error}</div>}
      {!d && !error && <div className="ttv2-card ttv2-note">Đang tải...</div>}
      {d && (
        <>
          <div className="ttv2-card">
            <div className="ttv2-title">{d.ma} {d.vx && <Vx />}</div>
            <div className="ttv2-note" style={{ color: "var(--text-900)" }}>{[d.ten, d.tinh, d.region].filter(Boolean).join(" · ")}</div>
            <KiemKeGanNhat kk={d.kiem_ke} />
            <div className="ttv2-ql-khoi">
            <DongQuanLy vai="ASM" ten={d.asm || "Chưa có ASM"} email={d.email_asm} sdt={d.sdt_asm} />
            {(d.rsm || []).map((p, i) => <DongQuanLy key={`rsm-${i}`} vai="RSM" ten={p.ten} email={p.email} />)}
            {(d.prsm || []).map((p, i) => <DongQuanLy key={`prsm-${i}`} vai="PRSM" ten={p.ten} email={p.email} />)}
            </div>
          </div>
          {/* truy_thu = null: tài khoản không có quyền xem Truy thu thực tế */}
          {d.truy_thu && (
            <div className="seg">
              <button type="button" className={xem === "nv" ? "active" : ""} onClick={() => setXem("nv")}>Nhân viên ({so(d.nhan_vien.length)})</button>
              <button type="button" className={xem === "tt" ? "active" : ""} onClick={() => setXem("tt")}>Truy thu</button>
            </div>
          )}
          {!d.truy_thu && <div className="ttv2-nhom-head" style={{ marginTop: 16 }}><span>Nhân viên ({so(d.nhan_vien.length)})</span></div>}
          {xem === "tt" && d.truy_thu && <TruyThuNhanVien ky={d.truy_thu} onNv={onNv} />}
          <div className="ttv2-card" style={{ display: xem === "nv" ? undefined : "none" }}>
            {d.nhan_vien.length === 0 && <div className="ttv2-note">Shop chưa có nhân viên trong dữ liệu.</div>}
            {d.nhan_vien.map((p, i) => (
              <NguoiGon key={`${p.email || p.ten}-${i}`} ten={p.ten} chuc={p.chuc_danh || "Chưa có chức danh"} quanLy={p.quan_ly} email={p.email} sdt={p.sdt} />
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

// Backend đã xếp: theo tỉnh, trong tỉnh shop VX trước.
function gomTheoTinh(shops) {
  const nhom = [];
  for (const s of shops) {
    const cuoi = nhom[nhom.length - 1];
    if (cuoi && cuoi.tinh === s.tinh) cuoi.shops.push(s);
    else nhom.push({ tinh: s.tinh, shops: [s] });
  }
  return nhom;
}

function AsmSheet({ asmKey, onShop, ...khung }) {
  const { data: d, error } = useTai(asmNhanVienVer2, asmKey);
  return (
    <Sheet title="ASM phụ trách" {...khung}>
      {error && <div className="ttv2-card ttv2-note">{error}</div>}
      {!d && !error && <div className="ttv2-card ttv2-note">Đang tải...</div>}
      {d && (
        <>
          <NguoiGon className="ttv2-card" ten={d.ten} chuc={`Phụ trách ${so(d.so_shop)} shop (${so(d.so_vx)} VX)`} email={d.email} sdt={d.sdt} />
          {gomTheoTinh(d.shops).map((g) => (
            <section className="ttv2-nhom" key={g.tinh}>
              <div className="ttv2-nhom-head">
                <span>{g.tinh || "Chưa có tỉnh"} <span className="ttv2-mo">· {so(g.shops.length)} shop</span></span>
              </div>
              <div className="ttv2-list">{g.shops.map((s) => <ShopRow key={s.ma} s={s} onOpen={onShop} />)}</div>
            </section>
          ))}
        </>
      )}
    </Sheet>
  );
}

// Người khớp Tên / Mã NV trong dữ liệu truy thu (gồm cả người không còn trong danh sách hiện tại).
function KetQuaTruyThu({ tt, onNv }) {
  return (
    <>
      <div className="ttv2-list" style={{ marginTop: 12 }}>
        {tt.list.map((p) => (
          <button type="button" className="ttv2-item" key={p.ma_nv} onClick={() => onNv(p.ma_nv)}>
            <span className="ttv2-item-main">
              <span className="ttv2-item-title">{p.ma_nv} - {p.ten}</span>
              {(p.chuc_danh || p.trang_thai) && <span className="ttv2-item-sub">{[p.chuc_danh, p.trang_thai].filter(Boolean).join(" · ")}</span>}
              <span className="ttv2-item-sub ttv2-mo">
                {p.shop_gan_nhat
                  ? `Truy thu gần nhất: ${p.shop_gan_nhat.ma_shop} · ${p.shop_gan_nhat.ten_shop} (tháng ${fmtThang(p.shop_gan_nhat.thang)})`
                  : `Không có truy thu${p.cua_hang ? ` · ${p.cua_hang}` : ""}`}
              </span>
            </span>
            <span className="ttv2-arrow" aria-hidden="true">›</span>
          </button>
        ))}
      </div>
      <CatBot total={tt.total} shown={tt.list.length} don="người" />
    </>
  );
}

// Lịch sử truy thu 12 tháng của 1 nhân viên, qua các shop đã làm.
function NvSheet({ maNv, onShop, ...khung }) {
  const { data: d, error } = useTai(lichSuNhanVienVer2, maNv);
  const tt = d?.thong_tin || {};
  return (
    <Sheet title={`Mã NV ${maNv}`} {...khung}>
      {error && <div className="ttv2-card ttv2-note">{error}</div>}
      {!d && !error && <div className="ttv2-card ttv2-note">Đang tải...</div>}
      {d && (
        <>
          <div className="ttv2-card">
            <div className="ttv2-title">{d.ma_nv} - {d.ten_nv}</div>
            <div className="ttv2-note">
              {[tt.chuc_danh, [tt.ma_shop, tt.cua_hang].filter(Boolean).join(" - "), tt.vung, tt.trang_thai].filter(Boolean).join(" · ") || "Không còn trong danh sách nhân viên hiện tại"}
            </div>
            {tt.email && <div className="ttv2-dong2"><EmailCopy email={tt.email} /></div>}
          </div>
          <div className="ttv2-card">
            <div className="ttv2-title">Lịch sử truy thu (12 tháng gần nhất)</div>
            {d.records.length === 0 && <div className="ttv2-note">Không có truy thu trong 12 tháng gần nhất.</div>}
            {d.records.length > 0 && (
              <div className="ttv2-tien-tong"><span>Tổng {so(d.so_thang)} tháng</span><strong style={REDMONEY}>{fmtMoney(d.tong_sau_dieu_chinh)}</strong></div>
            )}
            {d.records.map((r, i) => (
              <div className="ttv2-nguoi ttv2-bam" key={`${r.thang}-${r.ma_shop}-${r.ngay_kiem_ke}-${i}`} role="button" tabIndex={0}
                onClick={() => onShop(r.ma_shop)} onKeyDown={(e) => { if (e.key === "Enter") onShop(r.ma_shop); }}>
                <div className="ttv2-tt1"><b>Tháng {fmtThang(r.thang)}</b> · Kiểm kê {fmtDate(r.ngay_kiem_ke)}</div>
                <div className="ttv2-tt1">{r.ma_shop}{r.ten_shop ? ` - ${r.ten_shop}` : ""}</div>
                <div className="ttv2-tt2">
                  <span>{[r.thoi_gian_lam_viec && `Thời gian làm việc: ${doiThang(r.thoi_gian_lam_viec)}`, r.he_so != null && `Hệ Số ${fmtHeSo(r.he_so)}`].filter(Boolean).join(" - ")}</span>
                  <strong>{fmtMoney(r.sau_dieu_chinh)}</strong>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

// Màn "Tra cứu thông tin" (bản Ver2, chốt 27/12) — điện thoại ưu tiên iPhone, PC hiện chi tiết cạnh danh sách; dùng chung cho menu "Tra cứu thông tin Truy thu" của Guest.
// 1 ô tìm chung: tỉnh, mã shop, tên shop, tên hoặc email nhân viên / ASM; kết quả tự phân nhóm bên dưới.
export default function TraCuuVer2() {
  const router = useRouter();
  const [info, setInfo] = useState(undefined); // undefined = đang tải, null = chưa có file
  const [error, setError] = useState("");
  const [vung, setVung] = useState(""); // chỉ Guest có: vùng được xem
  const [q, setQ] = useState("");
  const [kq, setKq] = useState(null);
  const [nhom, setNhom] = useState("");
  const [busy, setBusy] = useState(false);
  const lanTim = useRef(0);
  const phai = useRef(null); // khung chi tiết bên phải (PC)
  const daMo = useRef(0); // số màn chi tiết đã mở bằng nút bấm (để "Quay lại" lùi đúng lịch sử)

  useEffect(() => {
    getThongTinNhanVien().then((r) => { setInfo(r.file); setVung(r.vung || ""); }).catch((e) => setError(e.message || "Không tải được dữ liệu"));
  }, []);

  async function onSubmit(e) {
    e.preventDefault();
    const tu = q.trim();
    document.activeElement?.blur(); // ẩn bàn phím iPhone để thấy kết quả
    if (tu.length < 2) { setError("Gõ ít nhất 2 ký tự."); return; }
    const lan = ++lanTim.current;
    setBusy(true);
    setError("");
    try {
      const r = await timNhanVienVer2(tu);
      if (lan !== lanTim.current) return;
      setKq(r);
      setNhom("");
      if (coChiTiet) { daMo.current = 0; chuyen(khongChiTiet(), "replace"); } // tìm mới thì đóng chi tiết cũ (PC)
    } catch (err) {
      if (lan === lanTim.current) { setKq(null); setError(err.message || "Tra cứu thất bại"); }
    } finally {
      if (lan === lanTim.current) setBusy(false);
    }
  }

  const shopMo = typeof router.query.shop === "string" ? router.query.shop : "";
  const asmMo = typeof router.query.asm === "string" ? router.query.asm : "";
  const nvMo = typeof router.query.nv === "string" ? router.query.nv : "";
  const chuyen = (query, cach) => router[cach]({ pathname: router.pathname, query }, undefined, { shallow: true, scroll: false });
  const mo = (them) => { daMo.current += 1; chuyen({ ...router.query, ...them }, "push"); };
  // mở shop thì đóng màn lịch sử cá nhân đang phủ trên cùng ("Quay lại" sẽ trở về đó)
  const moShop = (ma) => { daMo.current += 1; const { nv, ...con } = router.query; chuyen({ ...con, shop: ma }, "push"); };
  const moNv = (ma) => mo({ nv: ma });
  const coChiTiet = !!(shopMo || asmMo || nvMo);
  const khongChiTiet = () => { const { shop, asm, nv, ...con } = router.query; return con; };
  // bấm ở danh sách kết quả = chọn cái mới; đang mở sẵn chi tiết (PC) thì thay luôn, không chồng thêm lịch sử
  const chon = (them) => {
    if (!coChiTiet) daMo.current += 1;
    chuyen({ ...khongChiTiet(), ...them }, coChiTiet ? "replace" : "push");
  };
  const chonShop = (ma) => chon({ shop: ma });
  const chonNv = (ma) => chon({ nv: ma });
  const chonAsm = (key) => chon({ asm: key });
  useEffect(() => { if (!coChiTiet) daMo.current = 0; }, [coChiTiet]);
  // PC: chi tiết cuộn chung với trang — đang cuộn sâu trong danh sách mà mở cái khác thì kéo về đầu khung chi tiết cho thấy.
  useEffect(() => {
    const khung = phai.current;
    if (khung && window.matchMedia(MAN_HINH_RONG).matches && khung.getBoundingClientRect().top < 62) khung.scrollIntoView();
  }, [shopMo, asmMo, nvMo]);
  const dong = () => {
    if (daMo.current > 0) { daMo.current -= 1; router.back(); return; }
    chuyen(khongChiTiet(), "replace"); // mở thẳng bằng đường link: không có lịch sử để lùi
  };

  const cacNhom = kq
    ? [
        kq.tinh.length > 0 && { key: "tinh", ten: `Tỉnh · ${so(kq.tinh[0].so_shop)}` },
        kq.shop.total > 0 && { key: "shop", ten: `Shop · ${so(kq.shop.total)}` },
        kq.asm.total + kq.nguoi.total > 0 && { key: "nguoi", ten: `ASM & NV · ${so(kq.asm.total + kq.nguoi.total)}` },
        kq.truy_thu?.total > 0 && { key: "tt", ten: `Truy thu · ${so(kq.truy_thu.total)}` },
      ].filter(Boolean)
    : [];
  const dangXem = cacNhom.some((n) => n.key === nhom) ? nhom : cacNhom[0]?.key;

  return (
    <div className={coChiTiet ? "ttv2 ttv2-goc ttv2-co-ct" : "ttv2 ttv2-goc"}>
      <form className="ttv2-search" onSubmit={onSubmit} role="search">
        <input
          type="search"
          enterKeyHint="search"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Tỉnh, shop, tên, email, Mã NV"
          aria-label="Tỉnh, mã shop, tên shop, tên, email hoặc Mã NV của nhân viên và ASM"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="submit" disabled={!q.trim() || busy}>{busy ? "..." : "Tìm"}</button>
      </form>

      <div className="ttv2-trai">
      {vung && vung !== "All" && <div className="ttv2-vung">Vùng của bạn: <strong>{vung}</strong> — chỉ tra cứu được shop và nhân viên thuộc vùng này.</div>}
      {error && <div className="ttv2-card ttv2-note" style={{ color: "var(--danger)" }}>{error}</div>}
      {kq?.canh_bao && <div className="ttv2-card ttv2-note" style={{ color: "var(--danger)", fontWeight: 700 }}>{kq.canh_bao}</div>}

      {cacNhom.length > 1 && (
        <div className="ttv2-chips">
          {cacNhom.map((n) => (
            <button type="button" key={n.key} className={n.key === dangXem ? "active" : ""} onClick={() => setNhom(n.key)}>{n.ten}</button>
          ))}
        </div>
      )}

      {kq && !kq.canh_bao && cacNhom.length === 0 && <div className="ttv2-card ttv2-note">Không tìm thấy kết quả nào cho “{kq.q}”.</div>}
      {kq?.gan_dung && <div className="ttv2-card ttv2-note">Không có kết quả đúng với “{kq.q}” — đang hiện gợi ý gần giống.</div>}
      {dangXem === "tinh" && <KetQuaTinh key={kq.q} tinh={kq.tinh} onShop={chonShop} />}
      {dangXem === "shop" && (
        <>
          <div className="ttv2-list" style={{ marginTop: 12 }}>
            {kq.shop.list.map((s) => <ShopRow key={s.ma} s={s} phu={s.tinh} onOpen={chonShop} />)}
          </div>
          <CatBot total={kq.shop.total} shown={kq.shop.list.length} don="shop" />
        </>
      )}
      {dangXem === "nguoi" && <KetQuaNguoi asm={kq.asm} nguoi={kq.nguoi} onShop={chonShop} onAsm={chonAsm} />}
      {dangXem === "tt" && <KetQuaTruyThu tt={kq.truy_thu} onNv={chonNv} />}

      {info === null && <div className="ttv2-card ttv2-note">Chưa có dữ liệu. Tải file ở menu Tải lên dữ liệu → Thông tin nhân viên.</div>}
      </div>

      {coChiTiet && (
        <div className="ttv2-phai" ref={phai}>
          {shopMo
            ? <ShopSheet key={shopMo} ma={shopMo} onClose={dong} onNv={moNv} an={!!nvMo} nhieuCap={daMo.current > 1} />
            : asmMo ? <AsmSheet asmKey={asmMo} onClose={dong} onShop={moShop} an={!!nvMo} nhieuCap={daMo.current > 1} /> : null}
          {/* phủ trên màn shop để "Quay lại" vẫn giữ đúng chỗ đang xem */}
          {nvMo && <NvSheet maNv={nvMo} onClose={dong} onShop={moShop} nhieuCap={daMo.current > 1} />}
        </div>
      )}
    </div>
  );
}
