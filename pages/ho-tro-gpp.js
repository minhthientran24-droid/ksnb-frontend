import Layout from "../components/Layout";

// "Hỗ Trợ GPP" (chốt 28/12) — mở cho MỌI loại user (không phân quyền, xem Layout.js + Sidebar.js).
// Mới dựng khung; các công thức sẽ được bổ sung sau theo mô tả.
export default function HoTroGppPage() {
  return (
    <Layout crumb="Hỗ Trợ GPP">
      <div className="card">
        <div className="card-head"><h3>💊 Hỗ Trợ GPP</h3></div>
        <div className="card-body" style={{ padding: "18px 20px", color: "var(--text-600)", fontSize: 13.5 }}>
          Nội dung đang được xây dựng.
        </div>
      </div>
    </Layout>
  );
}
