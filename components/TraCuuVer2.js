import { useEffect, useState } from "react";
import { getThongTinNhanVien } from "../lib/api";

const so = (n) => (n || 0).toLocaleString("vi-VN");

// Tab "Tra cứu thông tin Ver2" (chốt 27/12) — giao diện ưu tiên iPhone. Chỉ dùng dữ liệu "Thông tin nhân viên" upload riêng.
// Quy tắc lấy dữ liệu bổ sung sau: hiện mới có khung tìm kiếm + tình trạng dữ liệu.
export default function TraCuuVer2() {
  const [info, setInfo] = useState(undefined); // undefined = đang tải, null = chưa có file
  const [error, setError] = useState("");
  const [q, setQ] = useState("");
  const [searched, setSearched] = useState("");

  useEffect(() => {
    getThongTinNhanVien().then((r) => setInfo(r.file)).catch((e) => setError(e.message || "Không tải được dữ liệu"));
  }, []);

  function onSubmit(e) {
    e.preventDefault();
    setSearched(q.trim());
    document.activeElement?.blur(); // ẩn bàn phím iPhone để thấy kết quả
  }

  return (
    <div className="ttv2">
      <form className="ttv2-search" onSubmit={onSubmit} role="search">
        <input
          type="search"
          enterKeyHint="search"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          placeholder="Mã shop, tên shop, nhân viên"
          aria-label="Tìm kiếm"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="submit" disabled={!q.trim()}>Tìm</button>
      </form>

      {searched && (
        <div className="ttv2-card ttv2-note">
          Chưa có quy tắc lấy dữ liệu nên chưa hiện được kết quả cho “{searched}”.
        </div>
      )}

      {error && <div className="ttv2-card ttv2-note" style={{ color: "var(--danger)" }}>{error}</div>}

      {!error && info !== undefined && (
        <div className="ttv2-card">
          <div className="ttv2-title">Dữ liệu nhân viên</div>
          {info ? (
            <>
              <div className="ttv2-row"><span>Số dòng</span><strong>{so(info.so_dong)}</strong></div>
              <div className="ttv2-row"><span>Số shop</span><strong>{so(info.so_shop)}</strong></div>
              <div className="ttv2-row"><span>Cập nhật</span><strong>{info.uploaded_at ? new Date(info.uploaded_at).toLocaleString("vi-VN") : "—"}</strong></div>
            </>
          ) : (
            <div className="ttv2-note">Chưa có dữ liệu. Tải file ở menu Tải lên dữ liệu → Thông tin nhân viên.</div>
          )}
        </div>
      )}
    </div>
  );
}
