import { useEffect, useRef, useState } from "react";
import { getThemeTet, setThemeTet, themNhacTet, xoaNhacTet } from "../lib/api";
import { SU_KIEN_TET } from "./TetTheme";

// Công tắc Theme Tết ở "Tải lên dữ liệu" (chốt 25/12) — áp dụng cho MỌI người dùng web.
export default function TetThemeCard() {
  const [bat, setBat] = useState(null);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState("");
  const [nhac, setNhac] = useState([]);
  const [tienDo, setTienDo] = useState(""); // đang tải / xoá nhạc
  const chonFile = useRef(null);

  useEffect(() => { getThemeTet().then((r) => { setBat(!!r.bat); setNhac(r.nhac || []); }).catch((e) => setLoi(e.message || "Không đọc được trạng thái")); }, []);

  const baoDoi = () => window.dispatchEvent(new Event(SU_KIEN_TET));

  // Tải từng file một, theo thứ tự đã chọn = thứ tự phát
  async function themNhac(e) {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    setLoi("");
    const hong = [];
    for (let i = 0; i < files.length; i += 1) {
      setTienDo(`Đang tải ${i + 1}/${files.length}: ${files[i].name}`);
      try {
        const r = await themNhacTet(files[i]);
        setNhac(r.nhac);
      } catch (err) {
        hong.push(`${files[i].name}: ${err.message}`);
      }
    }
    setTienDo("");
    setLoi(hong.join(" · "));
    baoDoi();
  }

  async function xoaNhac(bai) {
    if (!window.confirm(`Xoá bài "${bai.ten}" khỏi nhạc nền?`)) return;
    setLoi("");
    setTienDo("Đang xoá...");
    try {
      const r = await xoaNhacTet(bai.id);
      setNhac(r.nhac);
      baoDoi();
    } catch (err) {
      setLoi(err.message || "Không xoá được");
    }
    setTienDo("");
  }

  async function doi() {
    setDang(true);
    setLoi("");
    try {
      const r = await setThemeTet(!bat);
      setBat(!!r.bat);
      baoDoi();
    } catch (e) {
      setLoi(e.message || "Không đổi được");
    } finally {
      setDang(false);
    }
  }

  return (
    <div className="card">
      <div className="card-head" style={{ flexWrap: "wrap", gap: 10 }}>
        <h3>🌸 Theme Tết 2027</h3>
        <span style={{ fontSize: 12.5, color: "var(--text-600)" }}>
          {bat === null ? "Đang kiểm tra..." : bat ? <>Đang <b style={{ color: "#2f6b1a" }}>BẬT</b> cho mọi người</> : <>Đang <b>TẮT</b></>}
        </span>
        <button className="fbtn" onClick={doi} disabled={bat === null || dang} style={{ marginLeft: "auto", fontWeight: 700 }}>
          {dang ? "Đang lưu..." : bat ? "Tắt theme Tết" : "Bật theme Tết"}
        </button>
      </div>
      <div className="card-body" style={{ padding: "10px 20px", fontSize: 12.5, color: "var(--text-600)" }}>
        Cành đào, cành mai, bánh chưng, linh vật dê, hoa rơi và nút nhạc đón năm mới. Màu giao diện giữ nguyên. Người đang mở web sẽ thấy thay đổi khi chuyển menu hoặc tải lại trang.
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginTop: 12 }}>
          <b>🎵 Nhạc nền</b>
          <button type="button" className="fbtn" onClick={() => chonFile.current?.click()} disabled={!!tienDo} style={{ fontWeight: 700 }}>
            ＋ Tải nhạc lên
          </button>
          <span>{tienDo || "mp3, m4a, aac, ogg, wav · tối đa 20 MB/file · chọn được nhiều file, phát lần lượt theo thứ tự trong danh sách"}</span>
          <input ref={chonFile} type="file" multiple accept=".mp3,.m4a,.aac,.ogg,.wav,audio/*" onChange={themNhac} style={{ display: "none" }} />
        </div>
        {nhac.length === 0 ? (
          <div style={{ marginTop: 6 }}>Đang dùng nhạc mặc định (Auld Lang Syne, không lời).</div>
        ) : (
          <ol style={{ margin: "8px 0 0", paddingLeft: 22 }}>
            {nhac.map((b) => (
              <li key={b.id} style={{ marginBottom: 4 }}>
                <span style={{ color: "var(--text-900)", fontWeight: 600 }}>{b.ten}</span> ({(b.size / 1048576).toFixed(1)} MB){" "}
                <button type="button" className="fbtn" onClick={() => xoaNhac(b)} disabled={!!tienDo} style={{ padding: "1px 8px", marginLeft: 6 }}>Xoá</button>
              </li>
            ))}
          </ol>
        )}
        {loi && <div style={{ color: "var(--danger)", marginTop: 6 }}>{loi}</div>}
      </div>
    </div>
  );
}
