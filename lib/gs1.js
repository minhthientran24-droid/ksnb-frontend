// Tách nội dung mã vừa quét. QR / DataMatrix trên hộp thuốc thường theo chuẩn GS1: (01) GTIN = barcode, (10) số lô, (17) hạn dùng.
// Mã vạch thường / QR chứa chữ tự do thì giữ nguyên.
const DO_DAI = { "00": 18, "01": 14, "02": 14, "11": 6, "13": 6, "15": 6, "17": 6, "20": 2 }; // AI độ dài cố định
const DAI_DAN = ["10", "21", "22", "30", "37"]; // AI độ dài thay đổi, kết thúc bằng ký tự ngăn (GS)

function hanDung(s) {
  const nam = 2000 + Number(s.slice(0, 2));
  const thang = Number(s.slice(2, 4));
  let ngay = Number(s.slice(4, 6));
  if (!thang || thang > 12) return "";
  const cuoiThang = new Date(nam, thang, 0).getDate();
  if (!ngay || ngay > cuoiThang) ngay = cuoiThang; // ngày 00 = cuối tháng
  return `${nam}-${String(thang).padStart(2, "0")}-${String(ngay).padStart(2, "0")}`;
}

const bo0 = (gtin) => (gtin.startsWith("0") ? gtin.slice(1) : gtin); // GTIN-14 -> EAN-13

export function tachMa(text) {
  const goc = String(text || "").trim();
  // GS1 Digital Link: https://.../01/08936064216496/10/LO123?17=280531
  const link = /^https?:\/\/.*\/01\/(\d{14})/i.exec(goc);
  if (link) {
    const lo = /\/10\/([^/?#]+)/.exec(goc);
    const han = /[?&/]17[=/](\d{6})/.exec(goc);
    return { ma: bo0(link[1]), soLo: lo ? decodeURIComponent(lo[1]) : "", hanDung: han ? hanDung(han[1]) : "" };
  }
  let s = goc.replace(/^\](d2|Q3|C1|e0)/, "").replace(/^\u001d/, "");
  if (/^\(01\)\d{14}/.test(s)) s = s.replace(/\((\d{2})\)/g, (_, ai) => `\u001d${ai}`).replace(/^\u001d/, "");
  if (!/^01\d{14}/.test(s)) return { ma: goc, soLo: "", hanDung: "" };
  const du = {};
  while (s.length > 2) {
    const ai = s.slice(0, 2);
    s = s.slice(2);
    if (DO_DAI[ai]) {
      du[ai] = s.slice(0, DO_DAI[ai]);
      s = s.slice(DO_DAI[ai]).replace(/^\u001d/, "");
    } else if (DAI_DAN.includes(ai)) {
      const het = s.indexOf("\u001d");
      du[ai] = het < 0 ? s : s.slice(0, het);
      s = het < 0 ? "" : s.slice(het + 1);
    } else break;
  }
  return { ma: bo0(du["01"]), soLo: du["10"] || "", hanDung: du["17"]?.length === 6 ? hanDung(du["17"]) : "" };
}
