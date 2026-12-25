import { useEffect, useState } from "react";
import { getThemeTet, setThemeTet } from "../lib/api";
import { SU_KIEN_TET } from "./TetTheme";

// Công tắc Theme Tết ở "Tải lên dữ liệu" (chốt 25/12) — áp dụng cho MỌI người dùng web.
export default function TetThemeCard() {
  const [bat, setBat] = useState(null);
  const [dang, setDang] = useState(false);
  const [loi, setLoi] = useState("");

  useEffect(() => { getThemeTet().then((r) => setBat(!!r.bat)).catch((e) => setLoi(e.message || "Không đọc được trạng thái")); }, []);

  async function doi() {
    setDang(true);
    setLoi("");
    try {
      const r = await setThemeTet(!bat);
      setBat(!!r.bat);
      window.dispatchEvent(new Event(SU_KIEN_TET));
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
        {loi && <div style={{ color: "var(--danger)", marginTop: 6 }}>{loi}</div>}
      </div>
    </div>
  );
}
