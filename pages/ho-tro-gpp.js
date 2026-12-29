import { useState } from "react";
import Layout from "../components/Layout";
import LichTaiGppTab from "../components/LichTaiGppTab";
import KiemKeRsa2Tab from "../components/KiemKeRsa2Tab";
import TaiPhanMemGppTab from "../components/TaiPhanMemGppTab";

// "Hỗ Trợ GPP" (chốt 28/12) — mở cho MỌI loại user (không phân quyền, xem Layout.js + Sidebar.js).
// Tab "Kiểm kê - RSA2": tạo phiếu + link kiểm trên điện thoại (pages/kiem-rsa2/[token].js).
const TABS = [
  { key: "lich-tai-gpp", label: "Lịch tái GPP" },
  { key: "kiem-ke-rsa2", label: "Kiểm kê - RSA2" },
  { key: "tai-phan-mem", label: "Tải phần mềm" },
];

export default function HoTroGppPage() {
  const [tab, setTab] = useState(TABS[0].key);
  return (
    <Layout crumb="Hỗ Trợ GPP">
      <div className="page-head">
        <h1>Hỗ Trợ GPP</h1>
      </div>

      <div className="month-tabs gpp-muc">
        {TABS.map((t) => (
          <div key={t.key} className={`month-tab ${tab === t.key ? "active" : ""}`} onClick={() => setTab(t.key)}>
            {t.label}
          </div>
        ))}
      </div>

      {tab === "lich-tai-gpp" ? <LichTaiGppTab /> : tab === "kiem-ke-rsa2" ? <KiemKeRsa2Tab /> : <TaiPhanMemGppTab />}
    </Layout>
  );
}
