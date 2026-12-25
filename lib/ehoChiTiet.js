import { agentCall } from "./ehoAgent";
import { chiTietPending, chiTietIngest, chiTietGhiLog } from "./api";

export const CHI_TIET_MIN_AGENT = "2.7"; // bản agent có /allshop/details
export const KHO_THANH_LY = "Kho thanh lý";

export const agentCuHon = (a, b) => {
  const x = String(a || "0").split(".").map(Number), y = String(b).split(".").map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d < 0; }
  return false;
};

// Lấy chi tiết các phiếu Hoàn tất chưa lấy của 1 loại kho ("" = tất cả), theo đợt; dừng giữa chừng thì lần sau lấy tiếp.
// Ném Error("login") khi phiên EHO hết hạn. onProgress({ phieu, dong, conLai })
export async function dongBoChiTiet({ loaiKho, onProgress, isCancelled }) {
  // Kho thanh lý phiếu nhỏ; kho khác (nhất là hàng thường) mỗi phiếu hàng nghìn dòng -> đợt ít phiếu hơn
  const dot = loaiKho === KHO_THANH_LY ? 20 : 5;
  let phieu = 0, dong = 0, conLai = 0;
  try {
    while (!(isCancelled && isCancelled())) {
      const pend = await chiTietPending(loaiKho, dot);
      conLai = pend.con_lai;
      if (onProgress) onProgress({ phieu, dong, conLai });
      if (!pend.phieu.length) break;
      const res = await agentCall("/allshop/details", { method: "POST", body: { tickets: pend.phieu }, timeoutMs: 16 * 60 * 1000 });
      if (!res || !res.ok) {
        if (res && (res.error === "not_logged_in" || res.error === "no_browser")) throw new Error("login");
        throw new Error(`EHO trả lỗi (${(res && res.error) || "không rõ"})`);
      }
      if (!res.tickets.length) break; // cả đợt đều lỗi -> dừng, lần sau thử lại
      const r = await chiTietIngest(res.tickets, res.rows, loaiKho);
      phieu += r.phieu;
      dong += r.dong;
      conLai = r.con_lai;
      if (onProgress) onProgress({ phieu, dong, conLai });
    }
  } finally {
    if (phieu) await chiTietGhiLog(loaiKho, phieu, dong).catch(() => {});
  }
  return { phieu, dong, conLai };
}
