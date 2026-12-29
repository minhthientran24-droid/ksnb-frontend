import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import QuetMaCamera, { moAmThanh } from "../../components/QuetMaCamera";
import DateSheet from "../../components/DateSheet";
import { fmtDate } from "../../components/TruyThuCards";
import { rsa2MoPhieu, rsa2TraMa, rsa2Luu, rsa2XoaDong } from "../../lib/api";
import { tachMa } from "../../lib/gs1";
import { soVn, chuSoLuong } from "../../lib/quyCach";

// Trang kiểm kê RSA2 trên điện thoại (chốt 28/12) — KHÔNG cần đăng nhập, xác thực bằng token trong link (backend/app/routers/rsa2.py).
// Quét (hoặc gõ barcode / mã SP / tên sản phẩm) -> "Mã SP - Tên SP" -> nhập số lượng, số lô, hạn dùng -> Lưu / Huỷ. Lưu xong tự mở camera quét tiếp.
const TRONG = { soLuong: "", so: {}, soLo: "", hanDung: "" }; // so: số đã gõ theo từng quy cách { Hộp: "2", ... }
// Hạn dùng trước hôm nay (giờ Việt Nam) là hết date: không cho nhập (chốt 29/12). Đúng hôm nay vẫn nhập được.
const homNayVn = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const HET_DATE = "Hàng đã hết date, không nhập được.";

const docSo = (v) => Number(String(v || "").trim().replace(",", "."));

// Ô số lượng có nút − / + : ô đang trống bấm + ra 1, không phải mở bàn phím; bấm − về tới 0 thì để trống lại
function OSoLuong({ value, onChange, inputRef, ten }) {
  const so = docSo(value) || 0;
  const buoc = (d) => { const moi = Math.round((so + d) * 1000) / 1000; onChange(moi > 0 ? String(moi).replace(".", ",") : ""); };
  return (
    <div className="rsa-tang-giam">
      <button type="button" onClick={() => buoc(-1)} disabled={so <= 0} aria-label={`Giảm ${ten}`}>−</button>
      <input ref={inputRef} value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" autoComplete="off" aria-label={`Số lượng ${ten}`} />
      <button type="button" onClick={() => buoc(1)} aria-label={`Tăng ${ten}`}>+</button>
    </div>
  );
}

export default function KiemRsa2Page() {
  const router = useRouter();
  const token = typeof router.query.token === "string" ? router.query.token : null;
  const [phieu, setPhieu] = useState(null);
  const [loiTai, setLoiTai] = useState("");
  const [quet, setQuet] = useState(false);
  const [chonNgay, setChonNgay] = useState(false); // bảng 3 bánh xe chọn hạn dùng
  const [go, setGo] = useState("");
  const [dsChon, setDsChon] = useState([]); // tìm theo tên, hoặc 1 mã ra nhiều sản phẩm thì chọn
  const [conNua, setConNua] = useState(false);
  const [sp, setSp] = useState(null);
  const [f, setF] = useState(TRONG);
  const [loi, setLoi] = useState("");
  const [bao, setBao] = useState("");
  const [dangTra, setDangTra] = useState(false);
  const [dangLuu, setDangLuu] = useState(false);
  const oSoLuong = useRef(null);
  const maVuaQuet = useRef("");
  const lanTim = useRef(0); // chỉ nhận kết quả của lần tìm mới nhất

  const tai = () => rsa2MoPhieu(token).then((p) => { setPhieu(p); setLoiTai(""); }).catch((e) => setLoiTai(e.message || "Không mở được phiếu"));
  useEffect(() => { if (token) tai(); }, [token]);

  const lamMoi = () => { lanTim.current += 1; setSp(null); setChonNgay(false); setDsChon([]); setF(TRONG); setGo(""); setLoi(""); setDangTra(false); };

  // Chỉ máy tính mới tự đưa con trỏ vào ô số lượng; điện thoại mà tự vào ô là bàn phím bật lên che nút +
  const vaoOSoLuong = () => { if (window.matchMedia("(pointer:fine)").matches) oSoLuong.current?.focus(); };

  const chonSp = (x, them) => {
    lanTim.current += 1;
    setSp(x);
    setDsChon([]);
    setGo("");
    setLoi("");
    setF({ ...TRONG, soLo: them.soLo || "", hanDung: them.hanDung || "" });
    document.activeElement?.blur(); // đang gõ ở ô tìm thì đóng bàn phím
    setTimeout(vaoOSoLuong, 80);
  };

  async function tra(chuoi) {
    const { ma, soLo, hanDung } = tachMa(chuoi);
    if (!ma) return;
    lamMoi();
    setBao("");
    setDangTra(true);
    const lan = lanTim.current;
    try {
      const r = await rsa2TraMa(token, ma);
      if (lan !== lanTim.current) return;
      if (!r.items.length) { setLoi(`Không tìm thấy "${ma}" trong danh mục Barcode sản phẩm.`); setGo(ma); }
      else if (r.items.length === 1 && !r.theo_ten) chonSp(r.items[0], { soLo, hanDung });
      else {
        setDsChon(r.items.map((x) => ({ ...x, soLo, hanDung })));
        setConNua(r.con_nua);
        if (r.theo_ten) setGo(ma);
      }
    } catch (e) {
      if (lan !== lanTim.current) return;
      setLoi(e.message || "Không tra được");
      setGo(ma);
    }
    setDangTra(false);
  }

  // Gõ tên sản phẩm thì hiện gợi ý ngay, không cần bấm Tìm (gõ số thì vẫn bấm Tìm)
  const goTen = (v) => {
    setGo(v);
    lanTim.current += 1;
    setDsChon([]);
    setLoi("");
    setDangTra(false);
  };
  useEffect(() => {
    const chuoi = go.trim();
    if (chuoi.length < 3 || !/\p{L}/u.test(chuoi)) return undefined;
    const hen = setTimeout(async () => {
      const lan = lanTim.current;
      try {
        const r = await rsa2TraMa(token, chuoi);
        if (lan !== lanTim.current) return;
        setSp(null);
        setBao("");
        setDsChon(r.items.map((x) => ({ ...x, soLo: "", hanDung: "" })));
        setConNua(r.con_nua);
        setLoi(r.items.length ? "" : `Không tìm thấy "${chuoi}" trong danh mục Barcode sản phẩm.`);
      } catch (e) {
        if (lan === lanTim.current) setLoi(e.message || "Không tra được");
      }
    }, 400);
    return () => clearTimeout(hen);
  }, [go, token]);

  const homNay = homNayVn();
  const hetDate = !!f.hanDung && f.hanDung < homNay; // QR trên hộp có thể điền sẵn hạn đã qua

  // Sản phẩm có quy cách thì mỗi quy cách 1 ô; quét trúng barcode của đơn vị nào thì con trỏ vào sẵn ô đó
  const quy = sp?.quy_cach || [];
  const oUuTien = quy.find((q) => q.dvt.toLowerCase() === (sp.dvt || "").toLowerCase()) || quy[0];
  const tongQuyDoi = Math.round(quy.reduce((t, q) => t + (docSo(f.so[q.dvt]) || 0) * q.ty_le, 0) * 1000) / 1000;

  async function luu(e) {
    e.preventDefault();
    moAmThanh(); // lưu xong camera tự mở, cần mở âm thanh ngay lúc chạm
    if (!sp || dangLuu) return;
    if (hetDate) { setLoi(HET_DATE); return; }
    const nhap = {};
    if (quy.length) {
      const chiTiet = [];
      for (const q of quy) {
        const n = docSo(f.so[q.dvt]);
        if (!Number.isFinite(n) || n < 0) { setLoi(`Số lượng ${q.dvt} không hợp lệ.`); return; }
        if (n > 0) chiTiet.push({ dvt: q.dvt, so_luong: n });
      }
      if (!chiTiet.length) { setLoi("Nhập số lượng cho ít nhất 1 quy cách."); vaoOSoLuong(); return; }
      nhap.chi_tiet = chiTiet;
    } else {
      const so = docSo(f.soLuong);
      if (!Number.isFinite(so) || so <= 0) { setLoi("Nhập số lượng lớn hơn 0."); vaoOSoLuong(); return; }
      nhap.so_luong = so;
    }
    setDangLuu(true);
    setLoi("");
    try {
      const d = await rsa2Luu(token, { ma_sp: sp.ma_sp, barcode: sp.barcode, ...nhap, so_lo: f.soLo, han_dung: f.hanDung || null });
      setBao(`Đã lưu: ${sp.ma_sp} - ${sp.ten} · SL ${chuSoLuong(d)}`);
      lamMoi();
      tai();
      setQuet(true); // quét sản phẩm tiếp theo luôn
    } catch (err) {
      setLoi(err.message || "Không lưu được, thử lại.");
    }
    setDangLuu(false);
  }

  async function xoa(d) {
    if (!window.confirm(`Xoá dòng này?\n${d.ma_sp} - ${d.ten}\nSố lượng ${chuSoLuong(d)}`)) return;
    try { await rsa2XoaDong(token, d.id); } catch (e) { setLoi(e.message || "Không xoá được"); }
    tai();
  }

  const doi = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  return (
    <div className="rsa-trang">
      <Head>
        <title>Kiểm kê RSA2</title>
        <meta name="robots" content="noindex,nofollow" />
      </Head>
      {loiTai && !phieu ? (
        <div className="rsa-khoi rsa-loi">{loiTai}</div>
      ) : !phieu ? (
        <div className="rsa-khoi">Đang mở phiếu...</div>
      ) : (
        <>
          <header className="rsa-dau">
            <h1>Kiểm kê RSA2</h1>
            <div><strong>{phieu.ma_shop}</strong> - {phieu.ten_shop}</div>
            {phieu.ghi_chu && <small>{phieu.ghi_chu}</small>}
          </header>

          {phieu.khoa ? (
            <div className="rsa-khoi">Phiếu đã khoá, chỉ xem lại số đã kiểm.</div>
          ) : (
            <>
              <form className="rsa-khoi" onSubmit={(e) => { e.preventDefault(); tra(go); }}>
                <label className="rsa-tim-nhan" htmlFor="rsa-tim">Tìm sản phẩm (mã hoặc tên)</label>
                <div className="rsa-go">
                  <input id="rsa-tim" value={go} onChange={(e) => goTen(e.target.value)} placeholder="Gõ mã hoặc tên..." autoComplete="off" autoCapitalize="none" enterKeyHint="search" />
                  <button type="button" className="rsa-nut-cam" onClick={() => { moAmThanh(); setBao(""); setLoi(""); maVuaQuet.current = ""; setQuet(true); }} title="Quét barcode / QR bằng camera" aria-label="Quét barcode / QR bằng camera">📷</button>
                  <button type="submit" className="rsa-nut-tim" disabled={dangTra || !go.trim()}>{dangTra ? "..." : "Tìm"}</button>
                </div>
              </form>
              {bao && <div className="rsa-bao" role="status">{bao}</div>}
              {loi && <div className="rsa-loi">{loi}</div>}

              {dsChon.length > 0 && (
                <div className="rsa-khoi">
                  Chọn sản phẩm:
                  {dsChon.map((x) => (
                    <button key={x.ma_sp} type="button" className="rsa-chon" onClick={() => chonSp(x, x)}>{x.ma_sp} - {x.ten}</button>
                  ))}
                  {conNua && <small className="rsa-them">Còn nữa, gõ thêm chữ để thu gọn.</small>}
                </div>
              )}

              {sp && (
                <form className="rsa-khoi rsa-form" onSubmit={luu}>
                  <div className="rsa-sp">
                    <strong>{sp.ma_sp} - {sp.ten}</strong>
                    <small>{[sp.barcode && `Barcode ${sp.barcode}`, !quy.length && sp.dvt && `ĐVT: ${sp.dvt}`].filter(Boolean).join(" · ")}</small>
                  </div>
                  {quy.length ? (
                    <div className="rsa-o">Số lượng
                      <div className="rsa-quy">
                        {quy.map((q) => (
                          // rsa-uu: tô đơn vị của đúng barcode vừa quét
                          <div key={`${sp.ma_sp}-${q.dvt}`} className={quy.length > 1 && sp.barcode && q === oUuTien ? "rsa-quy-dong rsa-uu" : "rsa-quy-dong"}>
                            <span>{q.dvt}{q.ty_le !== 1 && <small>= {soVn(q.ty_le)} {q.dvt_goc}</small>}</span>
                            <OSoLuong ten={q.dvt} inputRef={q === oUuTien ? oSoLuong : null} value={f.so[q.dvt] || ""} onChange={(v) => setF((x) => ({ ...x, so: { ...x.so, [q.dvt]: v } }))} />
                          </div>
                        ))}
                      </div>
                      {quy.length > 1 && <div className="rsa-tong" aria-live="polite">Tổng: <b>{soVn(tongQuyDoi)}</b> {quy[0].dvt_goc}</div>}
                    </div>
                  ) : (
                    <div className="rsa-o">Số lượng
                      <OSoLuong ten={sp.dvt || ""} inputRef={oSoLuong} value={f.soLuong} onChange={(v) => setF((x) => ({ ...x, soLuong: v }))} />
                    </div>
                  )}
                  <label>Số lô
                    <input value={f.soLo} onChange={doi("soLo")} autoCapitalize="characters" autoComplete="off" maxLength={50} />
                  </label>
                  <div className="rsa-o">Hạn dùng
                    <button type="button" className={f.hanDung ? "rsa-date" : "rsa-date rsa-date-trong"} onClick={() => { document.activeElement?.blur(); setChonNgay(true); }}>
                      {f.hanDung ? fmtDate(f.hanDung) : "Chọn date"}
                    </button>
                  </div>
                  {hetDate && <div className="rsa-loi" role="alert">{HET_DATE}</div>}
                  <div className="rsa-nut">
                    <button type="button" className="rsa-huy" onClick={lamMoi}>Huỷ</button>
                    <button type="submit" className="rsa-luu" disabled={dangLuu || hetDate}>{dangLuu ? "Đang lưu..." : "Lưu"}</button>
                  </div>
                </form>
              )}
            </>
          )}

          <section className="rsa-ds">
            <h2>Đã kiểm ({phieu.rows.length})</h2>
            {!phieu.rows.length && <p>Chưa có sản phẩm nào.</p>}
            {phieu.rows.map((d) => (
              <article key={d.id}>
                <div>
                  <strong>{d.ma_sp} - {d.ten}</strong>
                  <span>SL: <b>{chuSoLuong(d)}</b>{d.so_lo ? ` · Lô ${d.so_lo}` : ""}{d.han_dung ? ` · HSD ${fmtDate(d.han_dung)}` : ""}</span>
                  <small>{d.luc}</small>
                </div>
                {!phieu.khoa && <button type="button" onClick={() => xoa(d)}>Xoá</button>}
              </article>
            ))}
          </section>
        </>
      )}
      {chonNgay && <DateSheet value={f.hanDung} min={homNay} onClose={() => setChonNgay(false)} onPick={(v) => { setF((x) => ({ ...x, hanDung: v })); setChonNgay(false); }} />}
      {quet && (
        <QuetMaCamera
          bao={bao} boQua={maVuaQuet.current}
          onDoc={(t) => { maVuaQuet.current = t; setQuet(false); tra(t); }}
          onDong={() => setQuet(false)}
        />
      )}
    </div>
  );
}
