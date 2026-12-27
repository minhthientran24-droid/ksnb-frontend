// Popup "Cảnh báo shop sắp/đã trễ hạn kiểm kê" — chỉ hiện khi vào menu Theo dõi kiểm kê (chốt 27/12;
// trước đó hiện ở trang chủ sau khi đăng nhập). Mỗi lần vào menu, nếu còn shop sắp/đã trễ hạn thì hiện.
import { useEffect, useState } from "react";
import { getDangKiem } from "../lib/api";

// Số ngày kiểm = Hôm nay - Ngày kiểm, trừ các ngày Chủ nhật rơi vào khoảng
// đó — copy y hệt hàm cùng tên bên pages/theo-doi-kiem-ke.js (chốt 08/09)
// để tính đúng "Số ngày kiểm" cho popup cảnh báo trễ hạn.
function daysBetween(todayStr, dateStr) {
  if (!todayStr || !dateStr) return null;
  const a = new Date(`${todayStr}T00:00:00`);
  const b = new Date(`${dateStr}T00:00:00`);
  if (isNaN(a) || isNaN(b)) return null;
  const rawDays = Math.round((a - b) / 86400000);
  if (rawDays <= 0) return rawDays;
  let sundays = 0;
  const cursor = new Date(b);
  for (let i = 0; i < rawDays; i++) {
    cursor.setDate(cursor.getDate() + 1);
    if (cursor.getDay() === 0) sundays++;
  }
  return rawDays - sundays;
}

// Cùng ngưỡng "Sắp trễ hạn"/"Đã trễ hạn" đang dùng ở tab "Đang kiểm"
// (theo-doi-kiem-ke.js::llvStatusText) — chốt 08/09.
function urgencyOf(soNgayKiem) {
  if (soNgayKiem == null) return null;
  if (soNgayKiem > 5) return "da_tre_han";
  if (soNgayKiem === 4 || soNgayKiem === 5) return "sap_tre_han";
  return null;
}

const overlayStyle = {
  position: "fixed", inset: 0, background: "rgba(10,20,40,0.45)",
  display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 20,
};
const modalStyle = {
  // Chốt 08/09 lần 2 — tăng bề ngang +70% (560 -> 952) theo yêu cầu anh.
  // display:flex/column + maxHeight cố định (không phải overflow ở đây
  // nữa, chốt 08/09 lần 3) để tiêu đề + 2 nút LUÔN hiện, chỉ phần bảng
  // shop bên trong cuộn riêng khi danh sách dài.
  background: "#fff", borderRadius: 12, padding: "24px 26px", width: 952, maxWidth: "100%",
  maxHeight: "90vh", display: "flex", flexDirection: "column", boxShadow: "0 24px 60px rgba(0,0,0,0.3)",
};

export default function CanhBaoTreHan({ onDongY }) {
  const [shops, setShops] = useState([]);

  useEffect(() => {
    getDangKiem()
      .then((data) => {
        setShops(
          (data?.rows || [])
            .map((r) => {
              const soNgayKiem = daysBetween(data.date, r.ngay_kiem);
              return { ...r, _soNgayKiem: soNgayKiem, _urgency: urgencyOf(soNgayKiem) };
            })
            .filter((r) => r._urgency)
            .sort((a, b) => b._soNgayKiem - a._soNgayKiem)
        );
      })
      .catch(() => {});
  }, []);

  if (shops.length === 0) return null;
  return (
    <TreHanModal
      shops={shops}
      onTat={() => setShops([])}
      onDongY={() => { setShops([]); onDongY(); }}
    />
  );
}

function TreHanModal({ shops, onTat, onDongY }) {
  return (
    <div style={overlayStyle} onClick={onTat}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 14, marginBottom: 14, flexShrink: 0 }}>
          <h3 style={{ color: "var(--danger)", fontSize: 16.5, fontWeight: 800, margin: 0 }}>
            ⚠️ Cảnh báo shop sắp/đã trễ hạn kiểm kê
          </h3>
          <button type="button" className="login-btn" style={{ width: "auto", flexShrink: 0, margin: 0, padding: "9px 26px" }} onClick={onTat}>Đóng</button>
        </div>
        {/* Chỉ khối bảng này cuộn riêng (chốt 08/09 lần 3) — minHeight:0 bắt
            buộc để flexbox cho phép con cuộn thay vì tự giãn theo nội dung. */}
        <div style={{ border: "1px solid var(--border)", borderRadius: 8, overflow: "auto", minHeight: 0, flex: "0 1 auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12.5 }}>
            <thead>
              <tr style={{ background: "#FAFAFA" }}>
                <th style={thStyle}>Mã shop</th>
                <th style={{ ...thStyle, textAlign: "left" }}>Tên shop</th>
                <th style={thStyle}>Vùng</th>
                <th style={thStyle}>Ngày kiểm</th>
                <th style={thStyle}>Số ngày kiểm</th>
                <th style={thStyle}>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {shops.map((r) => (
                <tr key={r.id} style={{ color: "var(--danger)", fontWeight: r._urgency === "da_tre_han" ? 700 : undefined }}>
                  <td style={tdStyle}>{r.ma_shop}</td>
                  <td style={{ ...tdStyle, textAlign: "left" }}>{r.ten_shop || "-"}</td>
                  <td style={tdStyle}>{r.vung || "-"}</td>
                  <td style={tdStyle}>{r.ngay_kiem || "-"}</td>
                  <td style={tdStyle}>{r._soNgayKiem}</td>
                  <td style={tdStyle}>{r._urgency === "da_tre_han" ? "Đã trễ hạn" : (r.ngay_chot_kiem_ke ? "Sắp trễ hạn - Shop đã chốt kiểm kê" : "Sắp trễ hạn")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 18, flexShrink: 0 }}>
          <button onClick={onDongY} style={saveBtnStyle}>Đồng ý — vào Đang kiểm</button>
        </div>
      </div>
    </div>
  );
}

const thStyle = { padding: "8px 10px", textAlign: "center", fontWeight: 700, color: "var(--text-600)", borderBottom: "1px solid var(--border)" };
const tdStyle = { padding: "7px 10px", textAlign: "center", borderBottom: "1px solid var(--border)" };

const saveBtnStyle = {
  padding: "9px 20px", borderRadius: 8, border: "none", background: "#4C9A2A",
  color: "#fff", fontSize: 13.5, fontWeight: 700, cursor: "pointer",
};
