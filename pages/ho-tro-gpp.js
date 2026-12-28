import { useState } from "react";
import Layout from "../components/Layout";
import LichTaiGppTab from "../components/LichTaiGppTab";

// "Hỗ Trợ GPP" (chốt 28/12) — mở cho MỌI loại user (không phân quyền, xem Layout.js + Sidebar.js).
// Tab "Kiểm kê - RSA2" mới dựng khung; nội dung + công thức sẽ được bổ sung sau theo mô tả.
const TABS = [
  { key: "lich-tai-gpp", label: "Theo dõi lịch tái GPP" },
  { key: "kiem-ke-rsa2", label: "Kiểm kê - RSA2" },
];

export default function HoTroGppPage() {
  const [tab, setTab] = useState(TABS[0].key);
  const current = TABS.find((t) => t.key === tab);
  return (
    <Layout crumb="Hỗ Trợ GPP">
      <div className="page-head">
        <h1>Hỗ Trợ GPP</h1>
      </div>

      <div className="month-tabs">
        {TABS.map((t) => (
          <div key={t.key} className={`month-tab ${tab === t.key ? "active" : ""}`} onClick={() => setTab(t.key)}>
            {t.label}
          </div>
        ))}
      </div>

      {tab === "lich-tai-gpp" ? (
        <LichTaiGppTab />
      ) : (
        <div className="card">
          <div className="card-head"><h3>{current.label}</h3></div>
          <div className="card-body" style={{ padding: "18px 20px", color: "var(--text-600)", fontSize: 13.5 }}>
            Nội dung đang được xây dựng.
          </div>
        </div>
      )}
    </Layout>
  );
}
