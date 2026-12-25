import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import { duongDanNhacTet, getThemeTet } from "../lib/api";
import { taoNhacFile, taoNhacTet } from "../lib/nhacTet";
import { BanhChung, CanhHoa, DenLong, Hoa, LinhVatDe, MayVang } from "./TetHinh";

// Theme Tết 2027 (chốt 25/12): cành đào, cành mai, bánh chưng, linh vật dê, mai + đào rơi, nhạc đón năm mới. CHỈ thêm hình trang trí, KHÔNG đổi màu giao diện.
// Admin / super_admin bật tắt chung cho mọi người ở "Tải lên dữ liệu"; mỗi người vẫn tự ẩn trên máy mình được.
const NAM = 2027;
export const SU_KIEN_TET = "ksnb-theme-tet"; // báo cho theme biết admin vừa bật/tắt

const luu = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* bỏ qua */ } },
};

// Hoa/cánh rơi: vị trí, tốc độ cố định theo số thứ tự (không dùng ngẫu nhiên để không nhảy khi vẽ lại)
const ROI = Array.from({ length: 20 }, (_, i) => ({
  left: (i * 57 + 11) % 100,
  size: 13 + ((i * 7) % 12),
  dur: 11 + ((i * 5) % 12),
  delay: -((i * 3.7) % 20),
  drift: ((i % 2 ? 1 : -1) * (30 + ((i * 13) % 60))),
  loai: i % 2 ? "dao" : "mai",
  canh: i % 4 >= 2,
}));

export default function TetTheme() {
  const router = useRouter();
  const [chung, setChung] = useState(false); // admin đang bật?
  const [rieng, setRieng] = useState(true);  // máy này có muốn xem?
  const [nhac, setNhac] = useState(false); // nhạc đang kêu thật
  const may = useRef(null);
  const baiNhac = useRef([]); // nhạc admin tải lên; trống thì dùng nhạc mặc định
  const [maNhac, setMaNhac] = useState("");

  useEffect(() => {
    setRieng(luu.get("tetTat") !== "1");
    const hoi = () => getThemeTet().then((r) => {
      baiNhac.current = (r.nhac || []).map((b) => b.id);
      setMaNhac(baiNhac.current.join(","));
      setChung(!!r.bat);
    }).catch(() => {});
    hoi();
    window.addEventListener(SU_KIEN_TET, hoi);
    return () => window.removeEventListener(SU_KIEN_TET, hoi);
  }, [router.pathname]);

  const hien = chung && rieng;
  const login = router.pathname === "/login";

  // Trong web: chừa chỗ ở hai góc trên cho hai cành hoa (class chỉ đổi khoảng đệm, không đổi màu)
  useEffect(() => {
    document.body.classList.toggle("tet-on", hien && !login);
    document.body.classList.toggle("tet-login-on", hien && login); // trang đăng nhập: chừa chỗ cho tiêu đề Tết phía trên
    return () => document.body.classList.remove("tet-on", "tet-login-on");
  }, [hien, login]);

  // Nhạc TỰ BẬT (chốt 25/12), trừ khi người dùng đã bấm tắt trên máy này (tetNhac = "0")
  const muonNghe = () => luu.get("tetNhac") !== "0";
  function phat() {
    if (!may.current) {
      const keu = () => setNhac(true);
      may.current = baiNhac.current.length ? taoNhacFile(baiNhac.current.map(duongDanNhacTet), () => dung(), keu) : taoNhacTet(keu);
    }
    may.current?.play();
  }
  function dung() {
    may.current?.stop();
    may.current = null;
    setNhac(false);
  }
  // Bật theme / admin đổi danh sách nhạc -> phát (lại) theo danh sách hiện tại
  useEffect(() => {
    dung();
    if (hien && muonNghe()) phat();
  }, [hien, maNhac]);
  // Trình duyệt chặn tự phát khi chưa chạm vào trang -> phát ở cú bấm / phím đầu tiên
  useEffect(() => {
    if (!hien || nhac || !muonNghe()) return undefined;
    const go = (e) => { if (!e.target.closest?.(".tet-ctrl")) may.current?.play(); };
    const kieu = ["pointerup", "touchend", "click", "keydown"];
    kieu.forEach((k) => window.addEventListener(k, go, true));
    return () => kieu.forEach((k) => window.removeEventListener(k, go, true));
  }, [hien, nhac]);
  useEffect(() => () => may.current?.stop(), []);

  if (!chung) return null;

  const doiNhac = () => { if (nhac) { luu.set("tetNhac", "0"); dung(); } else { luu.set("tetNhac", "1"); phat(); } };
  const doiRieng = () => { luu.set("tetTat", rieng ? "1" : "0"); setRieng(!rieng); };

  return (
    <>
      {hien && login && (
        <Head>
          {/* Phông chữ thư pháp có dấu tiếng Việt cho tiêu đề Tết */}
          <link key="tet-font" rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@700&display=swap" />
        </Head>
      )}
      {hien && (
        <div className={`tet-lop ${login ? "tet-login" : "tet-trong"}`} aria-hidden="true">
          <CanhHoa loai="mai" className="tet-canh tet-canh-phai" />
          <CanhHoa loai="dao" className="tet-canh tet-canh-trai" />
          {ROI.map((r, i) => (
            <span key={i} className="tet-roi" style={{ left: `${r.left}%`, animationDuration: `${r.dur}s`, animationDelay: `${r.delay}s`, "--drift": `${r.drift}px` }}>
              <span style={{ animationDuration: `${3 + (i % 4)}s` }}>
                {r.canh ? <i className={`tet-canhhoa ${r.loai}`} style={{ width: r.size * 0.65, height: r.size * 0.9 }} /> : <Hoa loai={r.loai} size={r.size + 5} />}
              </span>
            </span>
          ))}
          <BanhChung className="tet-banh" />
          <div className="tet-dao-choi">
            <div className="tet-quay"><LinhVatDe className="tet-de" /></div>
          </div>
          {login && (
            <div className="tet-tieude">
              <DenLong className="tet-den" />
              <div className="tet-tieude-chu">
                <div className="tet-chuc1">Chúc Mừng Năm Mới</div>
                <div className="tet-hang-nam">
                  <MayVang className="tet-may" />
                  <div className="tet-nam">{NAM}</div>
                  <MayVang className="tet-may phai" />
                </div>
                <div className="tet-xuan">Xuân Đinh Mùi</div>
                <div className="tet-loi">An Khang ✦ Thịnh Vượng ✦ Vạn Sự Như Ý</div>
                {[1, 2, 3, 4, 5, 6].map((i) => <i key={i} className={`tet-lapla l${i}`}>✦</i>)}
              </div>
              <DenLong className="tet-den phai" />
            </div>
          )}
        </div>
      )}
      <div className="tet-ctrl">
        {hien && !login && <span className="tet-loichuc">🧧 Chúc mừng năm mới {NAM}</span>}
        {hien && <button type="button" onClick={doiNhac} title={nhac ? "Tắt nhạc" : "Bật nhạc đón năm mới"} aria-pressed={nhac}>{nhac ? "🔊 Tắt nhạc" : "🎵 Bật nhạc"}</button>}
        <button type="button" onClick={doiRieng} title={rieng ? "Ẩn trang trí Tết trên máy này" : "Hiện lại trang trí Tết"}>{rieng ? "✕" : "🌸"}</button>
      </div>
    </>
  );
}
