import { useEffect, useRef, useState } from "react";

// Camera quét barcode / QR / DataMatrix (chốt 28/12, trang kiểm RSA2). Android dùng BarcodeDetector có sẵn của máy; iPhone dùng ZXing
// (cùng cách quét với trang Kiểm kê LAB: giải mã dải giữa khung hình cho nhanh, thỉnh thoảng thử nguyên khung + xoay 90°).
// Mã phải đọc ra giống nhau 2 lần liên tiếp mới nhận, để không lấy nhầm số.
let amThanh = null;

// iPhone chỉ cho phát tiếng nếu bộ âm thanh được mở đúng lúc người dùng chạm -> gọi hàm này ở nút mở camera và nút Lưu.
export function moAmThanh() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!amThanh) amThanh = new AC();
    if (amThanh.state !== "running") amThanh.resume();
  } catch (e) {}
}

// Quét được mã: rung (máy Android; iPhone không cho trang web rung) + tiếng "tít" như máy quét barcode
function beep() {
  try { navigator.vibrate?.(150); } catch (e) {}
  try {
    if (!amThanh) return;
    const t = amThanh.currentTime;
    const o = amThanh.createOscillator();
    const g = amThanh.createGain();
    o.type = "square";
    o.frequency.value = 2500;
    g.gain.setValueAtTime(0.2, t);
    g.gain.setValueAtTime(0.2, t + 0.1);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.13);
    o.connect(g);
    g.connect(amThanh.destination);
    o.start(t);
    o.stop(t + 0.13);
  } catch (e) {}
}

// bao: dòng báo hiện trên camera (vd vừa lưu xong). boQua: mã vừa kiểm — bỏ qua vài giây đầu, tránh đọc lại ngay hộp còn trước ống kính.
export default function QuetMaCamera({ onDoc, onDong, bao, boQua }) {
  const videoRef = useRef(null);
  const [loi, setLoi] = useState("");

  useEffect(() => {
    let huy = false;
    let stream = null;
    let hen = null;
    (async () => {
      try {
        const video = videoRef.current;
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (huy) { stream.getTracks().forEach((t) => t.stop()); return; }
        try { await stream.getVideoTracks()[0].applyConstraints({ advanced: [{ focusMode: "continuous" }] }); } catch (e) {}
        video.srcObject = stream;
        video.setAttribute("playsinline", "true");
        await video.play();
        const batDau = Date.now();

        let native = null;
        try {
          if ("BarcodeDetector" in window) {
            const can = ["ean_13", "ean_8", "upc_a", "upc_e", "code_128", "code_39", "qr_code", "data_matrix"];
            const co = await window.BarcodeDetector.getSupportedFormats();
            const formats = can.filter((x) => co.includes(x));
            if (formats.length) native = new window.BarcodeDetector({ formats });
          }
        } catch (e) { native = null; }

        const [{ HTMLCanvasElementLuminanceSource }, Z] = await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
        if (huy) return;
        const { MultiFormatReader, BinaryBitmap, HybridBinarizer, DecodeHintType, BarcodeFormat: F } = Z;
        const hints = new Map();
        hints.set(DecodeHintType.TRY_HARDER, true);
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [F.EAN_13, F.EAN_8, F.UPC_A, F.UPC_E, F.CODE_128, F.CODE_39, F.QR_CODE, F.DATA_MATRIX]);
        const reader = new MultiFormatReader();
        reader.setHints(hints);
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        const thu = (sx, sy, sw, sh, maxW, xoay) => {
          const k = Math.min(1, maxW / sw);
          const cw = Math.max(1, Math.round(sw * k));
          const ch = Math.max(1, Math.round(sh * k));
          canvas.width = xoay ? ch : cw;
          canvas.height = xoay ? cw : ch;
          if (xoay) ctx.setTransform(0, 1, -1, 0, ch, 0); else ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.drawImage(video, sx, sy, sw, sh, 0, 0, cw, ch);
          try {
            return reader.decodeWithState(new BinaryBitmap(new HybridBinarizer(new HTMLCanvasElementLuminanceSource(canvas)))).getText();
          } catch (e) { return ""; }
        };

        let n = 0;
        let truoc = "";
        const vong = async () => {
          if (huy) return;
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          if (video.readyState >= 2 && vw && vh) {
            n += 1;
            let text = "";
            if (native) {
              try { text = (await native.detect(video))[0]?.rawValue || ""; } catch (e) { native = null; }
            } else {
              const bw = Math.round(vw * 0.94);
              const bh = Math.round(vh * 0.32);
              const bx = Math.round((vw - bw) / 2);
              const by = Math.round((vh - bh) / 2);
              text = thu(bx, by, bw, bh, 800);
              if (!text && n % 3 === 0) text = thu(bx, by, bw, bh, 1280);
              // QR / DataMatrix cần khung cao: thử vùng vuông giữa hình và cả khung
              if (!text && n % 2 === 0) { const c = Math.round(Math.min(vw, vh) * 0.7); text = thu(Math.round((vw - c) / 2), Math.round((vh - c) / 2), c, c, 700); }
              if (!text && n % 5 === 0) text = thu(0, 0, vw, vh, 960);
              if (!text && n % 10 === 0) text = thu(0, 0, vw, vh, 960, true);
            }
            if (huy) return;
            if (text === boQua && Date.now() - batDau < 3000) text = "";
            if (text) {
              if (text === truoc) { beep(); onDoc(text); return; }
              truoc = text;
            }
          }
          hen = setTimeout(vong, native ? 80 : 0);
        };
        vong();
      } catch (e) {
        if (huy) return;
        const m = `${e?.name || ""} ${e?.message || e}`;
        setLoi(m.includes("NotAllowed") || m.includes("Permission")
          ? "Trình duyệt chưa được cấp quyền camera. Bật quyền Camera cho trang này rồi thử lại."
          : "Không mở được camera trên thiết bị này.");
      }
    })();
    return () => {
      huy = true;
      if (hen) clearTimeout(hen);
      try { stream?.getTracks().forEach((t) => t.stop()); } catch (e) {}
    };
  }, []);

  return (
    <div className="rsa-cam" role="dialog" aria-modal="true" aria-label="Quét mã sản phẩm">
      <video ref={videoRef} muted playsInline />
      {!loi && <div className="rsa-khung" />}
      {bao && <div className="rsa-bao" role="status">{bao}</div>}
      <div className="rsa-cam-chu">{loi || "Đưa mã vạch / QR vào giữa khung"}</div>
      <button type="button" onClick={onDong}>Đóng</button>
    </div>
  );
}
