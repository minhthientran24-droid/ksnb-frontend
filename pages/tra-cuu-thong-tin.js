import { useEffect, useState } from "react";
import Layout from "../components/Layout";
import TraCuuVer2 from "../components/TraCuuVer2";
import { getUser } from "../lib/api";

// Menu "Tra cứu thông tin" — bản Ver2 thay hẳn bản cũ (chốt 27/12).
export default function TraCuuThongTinPage() {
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
    <Layout crumb="Tra cứu thông tin">
      <div className="page-head">
        <h1>🔎 Tra cứu thông tin</h1>
      </div>
      <TraCuuVer2 />
    </Layout>
  );
}
