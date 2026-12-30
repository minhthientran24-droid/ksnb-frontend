import { useEffect, useRef, useState } from "react";
import { agentCall } from "../lib/ehoAgent";
import { launchEhoAgent } from "../lib/ehoAgentLaunch";
import { agentCuHon } from "../lib/ehoChiTiet";
import { getScanMeDaCo, dongBoScanMe } from "../lib/api";

// Nút "Đồng bộ Scan Me" (trong popup "Đồng bộ dữ liệu EHO" ở Trang chủ, chốt 30/12): EHO Agent trên PC này mở SSC, đọc các ticket quy trình
// "Ticket xử lý Scan me-Tách" đang Chờ phản hồi (chỉ đọc), web đăng ticket mới vào tab. Admin tự đăng nhập SSC.
const MIN_AGENT = "2.9";
const AGENT_ZIP = "/downloads/EHO-Agent-Setup-2.9.zip";
const cho = (ms) => new Promise((r) => setTimeout(r, ms));
const PHASE = {
  mo: "Đang mở SSC...",
  cho_dang_nhap: "Đăng nhập SSC trong cửa sổ vừa mở, đăng nhập xong sẽ tự chạy tiếp.",
  doc_danh_sach: "Đang đọc danh sách ticket...",
};

export default function DongBoScanMe({ onBusy }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // {type: "info" | "ok" | "err", text, agent?}
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  useEffect(() => { onBusy?.(busy); }, [busy]);

  async function run() {
    setBusy(true);
    const bao = (type, text, extra) => alive.current && setMsg({ type, text, ...extra });
    try {
      let ping = null;
      try { ping = await agentCall("/ping", { timeoutMs: 4000 }); } catch (e) { /* chưa chạy */ }
      if (!ping?.ok) {
        launchEhoAgent();
        bao("err", "Chưa thấy EHO Agent trên máy này — đang thử khởi động, vài giây sau bấm lại. Máy chưa cài thì tải file cài.", { agent: true });
        return;
      }
      if (agentCuHon(ping.version, MIN_AGENT)) {
        bao("err", `EHO Agent trên máy này là bản ${ping.version || "cũ"}, cần bản ${MIN_AGENT}. Tải file cài, giải nén, bấm đúp Cai-dat-EHO-Agent.bat.`, { agent: true });
        return;
      }
      bao("info", PHASE.mo);
      const { ticket_ids } = await getScanMeDaCo();
      const st = await agentCall("/ssc/scanme/start", { method: "POST", body: { known: ticket_ids }, timeoutMs: 30000 });
      if (st.error === "dang_tao_ticket") throw new Error("Agent đang tạo ticket SSC — chờ xong rồi đồng bộ.");
      if (st.error && st.error !== "dang_chay") throw new Error(st.error);
      let loiMang = 0;
      while (alive.current) {
        await cho(1500);
        let p;
        try {
          p = await agentCall("/ssc/scanme/progress", { timeoutMs: 8000 });
          loiMang = 0;
        } catch (e) {
          if (++loiMang > 20) throw new Error("Mất kết nối với EHO Agent.");
          continue;
        }
        if (!p.done) {
          bao("info", p.phase === "doc_ticket" ? `Đang đọc ticket ${p.index}/${p.total}...` : PHASE[p.phase] || PHASE.mo);
          continue;
        }
        if (p.error) throw new Error(p.error);
        const kq = p.tickets?.length ? await dongBoScanMe(p.tickets) : { them_moi: 0 };
        const loi = p.failed ? ` ${p.failed} ticket chưa đọc được, bấm đồng bộ lần nữa để lấy.` : "";
        bao(p.failed ? "err" : "ok", `SSC đang có ${p.cho_phan_hoi} ticket chờ phản hồi: thêm mới ${kq.them_moi}, đã có ${p.da_co}.${loi}`);
        return;
      }
    } catch (e) {
      bao("err", e.message || "Đồng bộ thất bại");
    } finally {
      if (alive.current) setBusy(false);
    }
  }

  const color = msg?.type === "ok" ? "#2f6b1a" : msg?.type === "err" ? "var(--danger)" : "var(--text-600)";
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", margin: "0 0 10px", fontSize: 13 }}>
      <button className="fbtn" disabled={busy} onClick={run} style={{ fontWeight: 700, background: "#FDECEA", borderColor: "#D92D20", color: "#B42318" }}>
        {busy ? "Đang đồng bộ..." : "Đồng bộ Scan Me"}
      </button>
      {msg && <span style={{ color }}>{msg.text}</span>}
      {msg?.agent && <a href={AGENT_ZIP} download style={{ fontWeight: 700 }}>Tải file cài EHO Agent {MIN_AGENT}</a>}
    </div>
  );
}
