import { useEffect, useRef, useState } from "react";

// Bảng chọn date (HSD) dùng chung cho Kiểm kê LAB và Kiểm kê RSA2. value / onPick: "yyyy-mm-dd" hoặc "".
// min (không bắt buộc): ngày trước mốc này thì không bấm "Xong" được (RSA2 chặn hàng đã hết date).

// Chốt 26/11 — chọn date bằng 3 "bánh xe" cuộn kiểu iPhone (Ngày / Tháng / Năm): nền chọn xanh dương rất nhạt, chữ mờ dần + nghiêng dần
// theo khoảng cách tới dòng giữa; Ngày và Tháng cuộn vòng (31 -> 1, tháng 12 -> tháng 1), Năm cuộn thẳng.
const ITEM_H = 36;
const WHEEL_VISIBLE = 5; // số dòng nhìn thấy (dòng giữa là dòng đang chọn)
const LOOP_REP = 5; // cột cuộn vòng: lặp danh sách 5 lần, luôn đứng ở bản giữa
function Wheel({ items, index, onIndex, loop }) {
  const ref = useRef(null);
  const timer = useRef(null);
  const raf = useRef(0);
  const n = items.length;
  const baseOf = (i) => (loop ? Math.floor(LOOP_REP / 2) * n + i : i) * ITEM_H;
  const [pos, setPos] = useState(() => baseOf(index) / ITEM_H); // vị trí cuộn hiện tại (đơn vị: dòng) — để làm mờ/nghiêng
  const list = loop ? Array.from({ length: n * LOOP_REP }, (_, k) => items[k % n]) : items;
  useEffect(() => {
    if (ref.current) { ref.current.scrollTop = baseOf(index); setPos(index + (loop ? Math.floor(LOOP_REP / 2) * n : 0)); }
  }, [index, n]);
  useEffect(() => () => { clearTimeout(timer.current); cancelAnimationFrame(raf.current); }, []);
  function onScroll() {
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => { if (ref.current) setPos(ref.current.scrollTop / ITEM_H); });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!ref.current) return;
      const g = Math.max(0, Math.min(list.length - 1, Math.round(ref.current.scrollTop / ITEM_H)));
      const v = loop ? g % n : g;
      if (loop) { ref.current.scrollTop = baseOf(v); setPos(Math.floor(LOOP_REP / 2) * n + v); } // quay về bản giữa để cuộn vòng mãi
      if (v !== index) onIndex(v);
    }, 100);
  }
  const pad = ITEM_H * Math.floor(WHEEL_VISIBLE / 2);
  return (
    <div style={{ flex: 1, minWidth: 0, textAlign: "center" }}>
      <div style={{ position: "relative", height: ITEM_H * WHEEL_VISIBLE }}>
        <div style={{ position: "absolute", left: 2, right: 2, top: pad, height: ITEM_H, borderRadius: 10, background: "#EAF2FC", pointerEvents: "none" }} />
        <div
          ref={ref} className="kkl-wheel" onScroll={onScroll}
          style={{ position: "relative", height: "100%", overflowY: "auto", overflowX: "hidden", touchAction: "pan-y", scrollSnapType: "y mandatory", WebkitOverflowScrolling: "touch", overscrollBehavior: "contain", padding: `${pad}px 0`, boxSizing: "border-box", scrollbarWidth: "none" }}
        >
          {list.map((it, i) => {
            const dist = i - pos;
            const ad = Math.abs(dist);
            if (ad > 3.2) return <div key={i} style={{ height: ITEM_H, scrollSnapAlign: "center" }} />;
            return (
              <div
                key={i} onClick={() => ref.current?.scrollTo({ top: i * ITEM_H, behavior: "smooth" })}
                style={{
                  height: ITEM_H, lineHeight: `${ITEM_H}px`, scrollSnapAlign: "center", fontSize: 20, fontWeight: 400, cursor: "pointer", userSelect: "none",
                  color: "#101828", opacity: Math.max(0.12, 1 - ad * 0.38),
                }}
              >{it}</div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
export default function DateSheet({ value, min, onPick, onClose }) {
  const now = new Date();
  const m0 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || "");
  const [y, setY] = useState(m0 ? +m0[1] : now.getFullYear());
  const [m, setM] = useState(m0 ? +m0[2] : now.getMonth() + 1);
  const [d, setD] = useState(m0 ? +m0[3] : now.getDate());
  const yFrom = Math.min(min ? +min.slice(0, 4) : 2021, y); // chốt 27/11: chọn được từ năm 2021 (có min thì từ năm của min)
  const years = Array.from({ length: Math.max(now.getFullYear() + 12, y) - yFrom + 1 }, (_, i) => yFrom + i);
  const dim = new Date(y, m, 0).getDate();
  const dd = Math.min(d, dim);
  const z = (n) => String(n).padStart(2, "0");
  const chon = `${y}-${z(m)}-${z(dd)}`;
  const quaHan = !!min && chon < min;
  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 300, background: "rgba(8,16,32,0.4)", display: "flex", alignItems: "center", justifyContent: "center", padding: 16, boxSizing: "border-box" }} onClick={onClose}>
      <style>{".kkl-wheel::-webkit-scrollbar{display:none}"}</style>
      <div onClick={(e) => e.stopPropagation()} style={{ width: "100%", maxWidth: 330, overflow: "hidden", touchAction: "pan-y", background: "#fff", borderRadius: 16, padding: "12px 12px 14px", boxSizing: "border-box", boxShadow: "0 12px 40px rgba(15,40,80,0.3)" }}>
        <div style={{ textAlign: "center", marginBottom: 6 }}>
          <b style={{ fontSize: 15, color: "#16365C" }}>Chọn date (HSD)</b>
          <div style={{ fontSize: 12, color: "#667085", marginTop: 2 }}>Không bắt buộc — có thể bỏ trống.</div>
        </div>
        <div style={{ display: "flex", gap: 4 }}>
          <Wheel loop items={Array.from({ length: dim }, (_, i) => String(i + 1))} index={dd - 1} onIndex={(i) => setD(i + 1)} />
          <Wheel loop items={Array.from({ length: 12 }, (_, i) => `tháng ${i + 1}`)} index={m - 1} onIndex={(i) => setM(i + 1)} />
          <Wheel items={years} index={years.indexOf(y)} onIndex={(i) => setY(years[i])} />
        </div>
        {quaHan && <div role="alert" style={{ textAlign: "center", marginTop: 8, fontSize: 13, fontWeight: 600, color: "#C0392B" }}>Date đã hết hạn, không chọn được.</div>}
        <div style={{ display: "flex", gap: 8, marginTop: 10 }}>
          <button type="button" style={{ ...btnGhost, flex: 1, padding: "9px 4px", fontSize: 13, color: "#C0392B", borderColor: "#F0C4C0" }} onClick={() => onPick("")}>Xoá date</button>
          <button type="button" disabled={quaHan} style={{ ...btnPrimary, flex: 2, padding: "9px 4px", fontSize: 14, ...(quaHan ? { opacity: 0.4, cursor: "not-allowed" } : null) }} onClick={() => onPick(chon)}>✓ Xong</button>
        </div>
      </div>
    </div>
  );
}

const btnPrimary = { background: "#1F6FD6", color: "#fff", border: "none", borderRadius: 10, padding: "0 18px", fontSize: 15, fontWeight: 700, cursor: "pointer", flexShrink: 0 };
const btnGhost = { background: "#fff", color: "#1F4E79", border: "1.5px solid #C5D0E0", borderRadius: 10, padding: "7px 12px", fontSize: 13, fontWeight: 600, cursor: "pointer" };
