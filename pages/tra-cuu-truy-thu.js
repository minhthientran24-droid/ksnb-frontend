import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import TraCuuVer2 from "../components/TraCuuVer2";
import { getUser } from "../lib/api";

// Menu RIÊNG của Guest Account — dùng chung màn Tra cứu thông tin (chốt 27/12); máy chủ chỉ trả dữ liệu thuộc VÙNG của Guest.
export default function TraCuuTruyThuPage() {
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (!getUser()) {
      window.location.replace("/");
      return;
    }
    setChecked(true);
  }, []);

  if (!checked) return null;

  return (
    <Layout crumb="Tra cứu thông tin Truy thu">
      <div className="page-head">
        <h1>💰 Tra cứu thông tin Truy thu</h1>
      </div>
      <TraCuuVer2 />
    </Layout>
  );
}
