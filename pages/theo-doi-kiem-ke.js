import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import Layout from "../components/Layout";
import CanhBaoTreHan from "../components/CanhBaoTreHan";
import {
  getKiemKePeriods, listKiemKe, deleteKiemKeRow,
  getShopChiaHomNay, getDangKiem, xemKetQuaDangKiem, doiLichShopChiaHomNay, huyDangKiem, getUser, getDsThanhLyTongNgay, downloadDsThanhLyShop, getTonKhoVxCoDuLieu, taiDsKiemKeVx,
  exportDaKiemExcel, getKetQuaKiemKeShopT12, getKetQuaKiemKeDaKiemT12,
  uploadThanhLyInfo, getThanhLyInfoStatus, downloadThanhLyInfo,
} from "../lib/api";
import XuatNhapKhacModal from "../components/XuatNhapKhacModal";
import { useAllowedKeys } from "../lib/permissions";
import { useMultiColFilters } from "../lib/useMultiColFilters";
import { fmtNgayThang, fmtNgayGio, fmtMoney, tinhUocTinhTruyThu, moneyStyle, sortDaKiemRows, ganSoLieuT12 } from "../lib/daKiem";

function normName(s) {
  return String(s == null ? "" : s).toLowerCase().trim()
    .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d").replace(/\s+/g, " ");
}

function Modal({ title, subtitle, onClose, children, wide }) {
  return (
    <div className="llv-modal-overlay" onClick={onClose}>
      <div className="llv-modal-card" style={wide ? { maxWidth: 980 } : undefined} onClick={(e) => e.stopPropagation()}>
        <div className="llv-modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <div className="llv-modal-subtitle">{subtitle}</div>}
          </div>
          <button className="llv-modal-close" onClick={onClose} aria-label="Đóng">✕</button>
        </div>
        <div className="llv-modal-body">{children}</div>
      </div>
    </div>
  );
}

// Popup "Tải lên thông tin thanh lý" (chốt 13/12) — admin dán CSV (hoặc dán từ Excel), server ghi nối tiếp vào 1 file Excel (kèm Ngày ghi + Người ghi);
// dòng trùng trong CÙNG ngày thì bỏ qua, khác ngày thì ghi thêm.
function ThanhLyInfoModal({ onClose }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text, extra }
  const [stat, setStat] = useState(null);
  const loadStat = () => getThanhLyInfoStatus().then(setStat).catch(() => setStat(null));
  useEffect(() => { loadStat(); }, []);
  const soDong = Math.max(0, text.split(/\r?\n/).filter((l) => l.trim()).length - 1);

  async function submit() {
    setBusy(true); setMsg(null);
    try {
      const r = await uploadThanhLyInfo(text);
      setMsg({
        ok: true,
        text: `✅ Đã ghi ${r.ghi_moi} dòng mới (ngày ${r.ngay_ghi.split("-").reverse().join("/")}).${r.trung ? ` Bỏ qua ${r.trung} dòng trùng trong ngày.` : ""}${r.loi ? ` ${r.loi} dòng lỗi không ghi.` : ""}`,
        extra: r.chi_tiet_loi,
      });
      setText("");
      loadStat();
    } catch (e) {
      setMsg({ ok: false, text: "❌ " + (e.message || "Ghi thất bại") });
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    try { await downloadThanhLyInfo(); } catch (e) { setMsg({ ok: false, text: "❌ " + e.message }); }
  }

  return (
    <Modal title="Tải lên thông tin thanh lý" subtitle="Dán dữ liệu dạng CSV (có dòng tiêu đề: vung,ma_shop,ma_san_pham,...) — hoặc copy thẳng từ Excel rồi dán vào" onClose={onClose} wide>
      <textarea
        className="finput"
        style={{ width: "100%", minHeight: 260, fontFamily: "Consolas, monospace", fontSize: 12, whiteSpace: "pre" }}
        placeholder={"vung,ma_shop,ma_san_pham,ten_san_pham,product_item_code,barcode,lo_date,han_su_dung,so_luong_ton_kho,ma_don_vi_tinh,don_vi_tinh,so_luong_kiem_ke_gan_nhat,nhom_san_pham,so_ky_can_kiem_ke,so_ky_da_kiem,thang_kiem_ke_lan_dau,thang_kiem_ke_gan_nhat,ly_do_thanh_ly,lich_su_kiem_ke\nHà Nội,81395,00004436,LIPANTHYL 200MG 2X15,..."}
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
      <div style={{ marginTop: 6, fontSize: 12, color: "var(--text-400)" }}>
        {text.trim() ? `${soDong} dòng dữ liệu (không tính dòng tiêu đề)` : "Chưa dán dữ liệu."}
        {" "}Dữ liệu được ghi thêm vào file, không xoá dữ liệu cũ; dòng trùng hệt trong cùng 1 ngày sẽ không ghi lại.
      </div>
      {msg && (
        <div style={{ marginTop: 10, fontSize: 13, color: msg.ok ? "var(--success, #067647)" : "var(--danger)" }}>
          {msg.text}
          {msg.extra && msg.extra.length > 0 && <ul style={{ margin: "4px 0 0 18px", fontSize: 12, color: "var(--danger)" }}>{msg.extra.map((x, i) => <li key={i}>{x}</li>)}</ul>}
        </div>
      )}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
        <div style={{ fontSize: 12, color: "var(--text-400)" }}>
          {stat ? `File hiện có ${Number(stat.tong_dong).toLocaleString("vi-VN")} dòng${stat.ghi_cuoi_ngay ? ` · ghi gần nhất ${stat.ghi_cuoi_ngay.split("-").reverse().join("/")} bởi ${stat.ghi_cuoi_boi || "-"}` : ""}` : ""}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="fbtn" onClick={download} title="Tải file Excel gồm toàn bộ dữ liệu đã ghi">⬇ Tải file Excel</button>
          <button className="fbtn" onClick={onClose}>Đóng</button>
          <button className="fbtn" style={{ fontWeight: 700 }} disabled={busy || !text.trim()} onClick={submit}>{busy ? "Đang ghi..." : "Ghi dữ liệu"}</button>
        </div>
      </div>
    </Modal>
  );
}

const STATUS_LABELS = {
  cho_chia: "Chờ chia lịch", cho_den_han: "Chờ đến kỳ", qua_han_chia: "Quá hạn chia lịch",
  sap_kiem: "Chuẩn bị kiểm kê", dang_kiem: "Đang kiểm kê", da_doi_lich: "Đã dời lịch",
  cho_xac_nhan_doi_lich: "Chờ chia lại (đã dời lịch)", cho_chia_lai: "Chờ chia lại",
  ngung_theo_doi: "Ngừng theo dõi", da_kiem: "Đã kiểm", da_kiem_lich_su: "Đã kiểm (lịch sử)",
  da_chia: "Đã chia lịch", da_huy: "Đã huỷ",
};
const statusLabel = (code) => STATUS_LABELS[code] || code || "—";

// Số ngày kiểm = Hôm nay - Ngày kiểm (ngày dương lịch, không phụ thuộc giờ)
// — TRỪ đi các ngày Chủ nhật rơi vào khoảng đó (chốt 07/09): KSNB không
// tính Chủ nhật vào số ngày kiểm, nên mỗi Chủ nhật vướng trong khoảng
// (Ngày kiểm, Hôm nay] bị loại trừ 1 ngày khỏi kết quả.
// Chốt 09/12 — quy tắc xem "Kết quả kiểm kê": shop CHƯA có Ngày chốt kiểm kê thì không xem được; Ngày chốt = ngày D thì
// từ 09:00 ngày D+1 (giờ Việt Nam) mới xem được. Chưa tới hạn -> nút mờ.
function ketQuaMoLuc(ngayChot) {
  const d = String(ngayChot || "").slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return null;
  const t = new Date(d + "T00:00:00Z");
  t.setUTCDate(t.getUTCDate() + 1);
  return t.toISOString().slice(0, 10) + " 09:00:00"; // chuỗi "YYYY-MM-DD HH:MM:SS" (giờ VN) để so sánh trực tiếp
}
function nowVn() {
  return new Date().toLocaleString("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }); // "YYYY-MM-DD HH:MM:SS"
}
function ketQuaStatus(r) {
  const moLuc = r.ket_qua_mo_luc || ketQuaMoLuc(r.ngay_chot_kiem_ke); // tab Đã kiểm: máy chủ trả sẵn ket_qua_mo_luc cho mọi role (ngày chốt chỉ admin thấy)
  if (!moLuc) return { ok: false, title: "Shop chưa có Ngày chốt kiểm kê — chưa xem được kết quả kiểm kê" };
  if (nowVn() < moLuc) {
    const [ng, gio] = moLuc.split(" ");
    return { ok: false, title: `${r.ngay_chot_kiem_ke ? `Ngày chốt kiểm kê ${String(r.ngay_chot_kiem_ke).slice(0, 10).split("-").reverse().join("/")} — ` : ""}xem được kết quả từ ${gio.slice(0, 5)} ngày ${ng.split("-").reverse().join("/")}` };
  }
  return { ok: true, title: "Xem kết quả kiểm kê của shop" };
}

function daysBetween(todayStr, dateStr) {
  if (!todayStr || !dateStr) return null;
  const a = new Date(`${todayStr}T00:00:00`);
  const b = new Date(`${dateStr}T00:00:00`);
  if (isNaN(a) || isNaN(b)) return null;
  const rawDays = Math.round((a - b) / 86400000);
  if (rawDays <= 0) return rawDays;
  let sundays = 0;
  const cursor = new Date(b);
  for (let i = 0; i < rawDays; i++) {
    cursor.setDate(cursor.getDate() + 1);
    if (cursor.getDay() === 0) sundays++;
  }
  return rawDays - sundays;
}

// Badge trạng thái ticket thông báo SSC — giống hệt bên trang Phân công
// KSNB kiểm kê (lich-lam-viec.js), lặp lại ở đây vì 2 trang khác nhau
// không share component, chỉ share class .pill định nghĩa ở globals.css.
const JOB_STATUS_LABELS = {
  "": "Chưa tạo", cho_tao: "Đang chờ tạo", da_tao: "Đã tạo",
  loi: "Lỗi — cần kiểm tra", can_xac_minh: "Cần xác minh", da_huy: "Đã huỷ",
};
const JOB_STATUS_PILL = { da_tao: "ok", loi: "danger", can_xac_minh: "warn", cho_tao: "warn" };
function JobStatusBadge({ status, url }) {
  const s = status || "";
  const kind = JOB_STATUS_PILL[s] || "";
  const label = JOB_STATUS_LABELS[s] || s;
  const badge = <span className={`pill ${kind}`}>{label}</span>;
  return url ? <a href={url} target="_blank" rel="noreferrer">{badge}</a> : badge;
}

// Bấm tiêu đề cột để sắp xếp (chốt 30/08) — dùng chung cho 2 tab
// "Shop được chia - Chuẩn bị kiểm kê" và "Đang kiểm", cùng cách làm/màu với
// các bảng sort khác trên web (xanh lá = tăng dần, cam = giảm dần).
function useLlvSort(defaultKey = null, defaultDir = "asc") {
  const [state, setState] = useState({ key: defaultKey, dir: defaultDir });
  function onSort(key) {
    setState((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  }
  return { state, onSort };
}

function applyLlvSort(rows, sortState, getters) {
  if (!sortState?.key) return rows;
  const getter = getters[sortState.key] || ((r) => r[sortState.key]);
  const sorted = [...rows].sort((a, b) => {
    const av = getter(a);
    const bv = getter(b);
    // Ô trống (chưa có dữ liệu) luôn xếp CUỐI, dù sắp tăng hay giảm
    const blank = (v) => v == null || v === "" || v === -Infinity;
    if (blank(av) || blank(bv)) return blank(av) && blank(bv) ? 0 : blank(av) ? 1 : -1;
    const bothNum = typeof av === "number" && typeof bv === "number";
    const cmp = bothNum ? av - bv : String(av ?? "").localeCompare(String(bv ?? ""), "vi");
    return sortState.dir === "asc" ? cmp : -cmp;
  });
  return sorted;
}

function LlvSortTh({ label, sortKey, sortState, onSort, align, filter }) {
  const active = sortState?.key === sortKey;
  return (
    <th
      onClick={() => onSort(sortKey)}
      style={{
        cursor: "pointer", userSelect: "none", textAlign: align || "center", whiteSpace: "nowrap",
        background: active ? (sortState.dir === "asc" ? "#EAF6E5" : "#FFF1E1") : undefined,
        // Có nút lọc: chữ tiêu đề vẫn canh giữa cột, nút lọc nằm sát mép phải (không chen vào chữ)
        ...(filter ? { position: "relative", paddingLeft: align === "left" ? undefined : 24, paddingRight: 24 } : null),
      }}
      title="Bấm để sắp xếp"
    >
      {label}
      <span style={{ marginLeft: 4, fontSize: 10, opacity: active ? 1 : 0.5 }}>
        {active ? (sortState.dir === "asc" ? "▲" : "▼") : ""}
      </span>
      {filter && <span style={{ position: "absolute", right: 3, top: 0, bottom: 0, display: "inline-flex", alignItems: "center" }}>{filter}</span>}
    </th>
  );
}

// Trạng thái hiển thị thật sự trên bảng (ưu tiên "Đã trễ hạn"/"Sắp trễ hạn"
// theo Số ngày kiểm nếu có) — tách riêng để dùng chung cho cả sort lẫn hiển thị.
function llvStatusText(r, soNgayKiem) {
  const urgency = soNgayKiem == null ? null
    : soNgayKiem > 5 ? "da_tre_han"
      : (soNgayKiem === 4 || soNgayKiem === 5) ? "sap_tre_han"
        : null;
  return urgency === "da_tre_han" ? "Đã trễ hạn"
    : urgency === "sap_tre_han" ? (r.ngay_chot_kiem_ke ? "Sắp trễ hạn - Shop đã chốt kiểm kê" : "Sắp trễ hạn")
      : statusLabel(r.display_status);
}

// Bảng dùng chung cho 2 tab lấy dữ liệu từ Phân công KSNB kiểm kê (LLV v2):
// "Shop được chia - Chuẩn bị kiểm kê" (có nút Dời lịch) và "Đang kiểm" (chỉ
// xem, có thêm cột Số ngày kiểm + cảnh báo trễ hạn, mặc định sắp theo số
// ngày giảm dần — vẫn bấm đổi cột/chiều sắp được như mọi cột khác).
function LlvRowsTable({ title, data, isAdmin, showDoiLich, canReschedule, onOpenReschedule, showHuy, onOpenHuy, emptyText, showSoNgayKiem, showTicket, showNgayChot, compactDate, showDsTl, dsTlData, dsTlBusy, onDownloadDsTl, vxData, vxBusy, onDownloadVx, showKetQua, onOpenKetQua, exportName, onOpenThanhLyInfo }) {
  const sort = useLlvSort(showSoNgayKiem ? "so_ngay_kiem" : null, "desc");
  const [xnkShop, setXnkShop] = useState(null); // popup Xuất khác - Nhập khác của shop (từ Ngày kiểm tới Ngày chốt)

  let rows = data?.rows || [];

  if (showSoNgayKiem) {
    rows = rows.map((r) => ({ ...r, _soNgayKiem: daysBetween(data.date, r.ngay_kiem) }));
  }
  // Lọc theo cột (chốt 27/10): nút lọc tick nhiều giá trị ở đầu mỗi cột (xem lib/useMultiColFilters.js)
  const mcf = useMultiColFilters();
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!showKetQua) return undefined;
    const id = setInterval(() => setTick((v) => v + 1), 60000); // cập nhật mỗi phút để nút "Kết quả kiểm kê" tự sáng khi tới 9h D+1
    return () => clearInterval(id);
  }, [showKetQua]);
  const numRank = (v) => (v == null ? -1 : v);
  const colDefs = [
    { key: "vung", get: (r) => r.vung || "-" },
    { key: "ma_shop", get: (r) => r.ma_shop || "-", desc: false },
    { key: "ten_shop", get: (r) => r.ten_shop || "-", menu: 360 },
    { key: "ksnb", get: (r) => r.ksnb || "-" },
    { key: "ngay_kiem", get: (r) => (compactDate ? fmtNgayThang(r.ngay_kiem) : r.ngay_kiem) || "-", rank: (r) => r.ngay_kiem || "", desc: true },
    { key: "ngay_chot_kiem_ke", get: (r) => (r.ngay_chot_kiem_ke ? fmtNgayThang(String(r.ngay_chot_kiem_ke).slice(0, 10)) : "-"), rank: (r) => r.ngay_chot_kiem_ke || "", desc: true },
    { key: "so_ngay_kiem", get: (r) => String(r._soNgayKiem ?? "-"), rank: (r) => numRank(r._soNgayKiem), desc: true },
    { key: "hinh_thuc", get: (r) => r.hinh_thuc || "-" },
    { key: "trang_thai", get: (r) => llvStatusText(r, showSoNgayKiem ? r._soNgayKiem : null), menu: 340 },
    { key: "ticket", get: (r) => JOB_STATUS_LABELS[r.ticket_status || ""] || r.ticket_status || "-" },
  ];
  const baseRows = rows; // đã qua ô tìm kiếm + cột tính sẵn
  rows = mcf.filterRows(colDefs, rows);
  const fb = (key) => mcf.button(colDefs, baseRows, key);
  rows = applyLlvSort(rows, sort.state, {
    vung: (r) => r.vung || "",
    ma_shop: (r) => r.ma_shop || "",
    ten_shop: (r) => r.ten_shop || "",
    ksnb: (r) => r.ksnb || "",
    ngay_kiem: (r) => r.ngay_kiem || "",
    ngay_chot_kiem_ke: (r) => r.ngay_chot_kiem_ke || "",
    so_ngay_kiem: (r) => r._soNgayKiem ?? -Infinity,
    hinh_thuc: (r) => r.hinh_thuc || "",
    trang_thai: (r) => llvStatusText(r, showSoNgayKiem ? r._soNgayKiem : null),
  });

  // Tải danh sách shop (chốt 13/12) — đúng các dòng + cột đang hiển thị (đã lọc cột + sắp xếp), dùng chung API xuất Excel của tab "Đã kiểm"
  const [exportBusy, setExportBusy] = useState(false);
  const dmyGio = (v) => { const m = String(v || "").match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/); return m ? `${m[3]}/${m[2]}/${m[1]}${m[4] ? ` ${m[4]}:${m[5]}` : ""}` : (v || ""); };
  async function handleExport() {
    const cols = [
      ["Vùng", (r) => r.vung],
      ["Mã shop", (r) => r.ma_shop],
      ["Tên shop", (r) => r.ten_shop],
      ["KSNB phụ trách", (r) => r.ksnb],
      ["Ngày kiểm", (r) => dmyGio(r.ngay_kiem)],
      ...(showNgayChot ? [["Ngày chốt kiểm kê", (r) => dmyGio(r.ngay_chot_kiem_ke)]] : []),
      ...(showSoNgayKiem ? [["Số ngày kiểm", (r) => r._soNgayKiem]] : []),
      ["Hình thức", (r) => r.hinh_thuc],
      ["Trạng thái", (r) => llvStatusText(r, showSoNgayKiem ? r._soNgayKiem : null)],
      ...(showTicket ? [["Ticket thông báo", (r) => JOB_STATUS_LABELS[r.ticket_status || ""] || r.ticket_status || ""]] : []),
    ];
    setExportBusy(true);
    try {
      await exportDaKiemExcel({
        period: String(data.date || ""),
        nhom: "long_chau",
        ten_sheet: (exportName || "Danh sách shop").slice(0, 31),
        ten_file: `${exportName || "Danh sách shop"} - ${data.date}`,
        columns: cols.map(([label]) => ({ label, type: "text" })),
        rows: rows.map((r) => cols.map(([, get]) => { const v = get(r); return v == null ? "" : String(v); })),
      });
    } catch (e) {
      alert("❌ " + e.message);
    } finally {
      setExportBusy(false);
    }
  }

  const colCount = 7 + (showNgayChot ? 1 : 0) + (showSoNgayKiem ? 1 : 0) + (showTicket ? 1 : 0) + (showDoiLich ? 1 : 0) + ((showHuy || showDsTl || showKetQua) ? 1 : 0);

  return (
    <div className="card">
      {xnkShop && <XuatNhapKhacModal shop={xnkShop} onClose={() => setXnkShop(null)} />}
      <div className="card-head">
        <h3>{title} — {data.date}</h3>
        <span className="note">
          {mcf.active ? `${rows.length}/${data.rows.length} shop (đang lọc)` : `${data.rows.length} shop`}
          {mcf.active && <button className="fbtn" style={{ marginLeft: 8 }} onClick={mcf.clear}>✕ Bỏ lọc cột</button>}
          {!isAdmin && " · chỉ hiện shop do bạn phụ trách"}
          {onOpenThanhLyInfo && <button className="fbtn" style={{ marginLeft: 8, fontWeight: 700 }} onClick={onOpenThanhLyInfo} title="Dán dữ liệu thanh lý để ghi nối tiếp vào file Excel">📥 Tải lên thông tin thanh lý</button>}
          {onOpenThanhLyInfo && <button className="fbtn" style={{ marginLeft: 8 }} onClick={() => downloadThanhLyInfo().catch((e) => alert("❌ " + e.message))} title="Tải file Excel gồm toàn bộ thông tin thanh lý đã ghi (kèm Ngày ghi, Người ghi)">⬇ Tải file thông tin thanh lý</button>}
          <button className="fbtn" style={{ marginLeft: 8, fontWeight: 700 }} disabled={exportBusy || rows.length === 0} onClick={handleExport} title="Tải danh sách shop đang hiển thị (theo bộ lọc / sắp xếp hiện tại) về file Excel">
            {exportBusy ? "Đang xuất..." : "⬇ Tải danh sách shop"}
          </button>
        </span>
      </div>
      <div className="card-body">
        <table>
          <thead>
            <tr>
              <LlvSortTh label="Vùng" sortKey="vung" sortState={sort.state} onSort={sort.onSort} filter={fb("vung")} align="left" />
              <LlvSortTh label="Mã shop" sortKey="ma_shop" sortState={sort.state} onSort={sort.onSort} filter={fb("ma_shop")} />
              <LlvSortTh label="Tên shop" sortKey="ten_shop" sortState={sort.state} onSort={sort.onSort} filter={fb("ten_shop")} align="left" />
              <LlvSortTh label="KSNB phụ trách" sortKey="ksnb" sortState={sort.state} onSort={sort.onSort} filter={fb("ksnb")} />
              <LlvSortTh label="Ngày kiểm" sortKey="ngay_kiem" sortState={sort.state} onSort={sort.onSort} filter={fb("ngay_kiem")} />
              {showNgayChot && <LlvSortTh label="Ngày chốt kiểm kê" sortKey="ngay_chot_kiem_ke" sortState={sort.state} onSort={sort.onSort} filter={fb("ngay_chot_kiem_ke")} />}
              {showSoNgayKiem && <LlvSortTh label="Số ngày kiểm" sortKey="so_ngay_kiem" sortState={sort.state} onSort={sort.onSort} filter={fb("so_ngay_kiem")} />}
              <LlvSortTh label="Hình thức" sortKey="hinh_thuc" sortState={sort.state} onSort={sort.onSort} filter={fb("hinh_thuc")} />
              <LlvSortTh label="Trạng thái" sortKey="trang_thai" sortState={sort.state} onSort={sort.onSort} filter={fb("trang_thai")} />
              {showTicket && <th style={{ whiteSpace: "nowrap", position: "relative", paddingLeft: 24, paddingRight: 24 }}>Ticket thông báo<span style={{ position: "absolute", right: 3, top: 0, bottom: 0, display: "inline-flex", alignItems: "center" }}>{fb("ticket")}</span></th>}{showDoiLich && <th></th>}{(showHuy || showDsTl || showKetQua) && <th></th>}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => {
              // Shop đã dời lịch -> tên đỏ; shop được chia thay thế (có
              // ky_goc_id, tức đứng vào chỗ 1 kỳ đã dời) -> tên xanh dương.
              // Chỉ đổi màu chữ, không đổi màu nền.
              const tenColor = r.display_status === "da_doi_lich"
                ? "var(--danger)"
                : r.ky_goc_id
                  ? "var(--blue-accent)"
                  : undefined;
              const soNgayKiem = showSoNgayKiem ? r._soNgayKiem : null;
              const urgency = soNgayKiem == null ? null
                : soNgayKiem > 5 ? "da_tre_han"
                  : (soNgayKiem === 4 || soNgayKiem === 5) ? "sap_tre_han"
                    : null;
              const statusText = llvStatusText(r, soNgayKiem);
              // Trễ hạn/sắp trễ hạn -> đổi màu đỏ cho toàn bộ dòng (chỉ màu
              // chữ, không đổi nền); "Đã trễ hạn" thêm in đậm cả dòng.
              const rowStyle = urgency
                ? { color: "var(--danger)", fontWeight: urgency === "da_tre_han" ? 700 : undefined }
                : undefined;
              return (
                <tr key={r.id} style={rowStyle}>
                  <td style={{ textAlign: "left" }}>{r.vung || "-"}</td>
                  <td>{r.ma_shop}</td>
                  <td style={{ textAlign: "left", color: urgency ? undefined : tenColor }}>{r.ten_shop || "-"}</td>
                  <td>{r.ksnb || "-"}</td>
                  <td title={compactDate ? (r.ngay_kiem || "") : undefined}>{compactDate ? fmtNgayThang(r.ngay_kiem) : (r.ngay_kiem || "-")}</td>
                  {showNgayChot && (
                    <td title={r.ngay_chot_kiem_ke ? "Bấm để xem Xuất khác - Nhập khác của shop từ ngày kiểm đến ngày chốt" : ""} style={{ whiteSpace: "nowrap" }}>
                      {r.ngay_chot_kiem_ke ? (
                        <a href="#" style={{ color: "var(--blue-accent, #2F6FED)", textDecoration: "underline", fontWeight: 600 }}
                          onClick={(e) => { e.preventDefault(); setXnkShop({ ma_shop: r.ma_shop, ten_shop: r.ten_shop, tu: r.ngay_kiem, den: String(r.ngay_chot_kiem_ke).slice(0, 10), chot: r.ngay_chot_kiem_ke }); }}>
                          {fmtNgayGio(r.ngay_chot_kiem_ke)}
                        </a>
                      ) : fmtNgayGio(r.ngay_chot_kiem_ke)}
                    </td>
                  )}
                  {showSoNgayKiem && <td>{soNgayKiem ?? "-"}</td>}
                  <td>{r.hinh_thuc || "-"}</td>
                  <td style={{ fontSize: 12 }}>{statusText}</td>
                  {showTicket && <td><JobStatusBadge status={r.ticket_status} url={r.ticket_url} /></td>}
                  {showDoiLich && (
                    <td>
                      {canReschedule(r) && r.display_status !== "da_doi_lich" && (
                        <button className="fbtn" onClick={() => onOpenReschedule(r)}>Dời lịch</button>
                      )}
                    </td>
                  )}
                  {(showHuy || showDsTl || showKetQua) && (
                    <td style={{ whiteSpace: "nowrap" }}>
                      {showDsTl && r.la_vaccine && onDownloadVx && (() => {
                        // Chốt 28/12 — shop Vaccine không dùng DS Thanh Lý: tải DS Kiểm Kê (3 file) từ "Cập nhật tồn kho VX" đúng ngày kiểm
                        const ngay = String(r.ngay_kiem || "").slice(0, 10);
                        const maShop = String(r.ma_shop || "").trim().padStart(5, "0");
                        const coData = !vxData || (vxData[ngay] || []).includes(maShop);
                        const busy = vxBusy === r.ma_shop;
                        return (
                          <button
                            className="fbtn" disabled={busy || !coData}
                            style={{ marginRight: showHuy ? 6 : 0, ...(!coData ? { opacity: 0.3, cursor: "not-allowed", background: "#F1F3F6", color: "#9AA3B2", borderColor: "#E1E5EB", filter: "grayscale(1)" } : {}) }}
                            title={coData ? "Tải 3 file kiểm kê của shop (VPKM, VTYT, VX)" : `Chưa có tồn kho VX của shop ${maShop} ngày ${ngay.split("-").reverse().join("/")} — admin cập nhật ở menu "Tải lên dữ liệu"`}
                            onClick={() => onDownloadVx(r)}
                          >
                            {busy ? "Đang tải..." : "📥 Tải DS Kiểm Kê"}
                          </button>
                        );
                      })()}
                      {showDsTl && !(r.la_vaccine && onDownloadVx) && (() => {
                        // Chốt 08/12 — tải danh sách thanh lý của shop từ file DS Thanh Lý tổng có ngày tham chiếu = ngày kiểm kê (xem "Tải lên dữ liệu")
                        const ngay = String(r.ngay_kiem || "").slice(0, 10);
                        const maShop = String(r.ma_shop || "").trim().padStart(5, "0");
                        const coFile = !dsTlData || (dsTlData.ngay || []).includes(ngay);
                        const coData = !dsTlData || (coFile && (dsTlData.shops?.[ngay] || []).includes(maShop)); // shop không có hàng trong file -> nút mờ
                        const busy = dsTlBusy === r.ma_shop;
                        return (
                          <button
                            className="fbtn" disabled={busy || !coData}
                            style={{ marginRight: showHuy ? 6 : 0, ...(!coData ? { opacity: 0.3, cursor: "not-allowed", background: "#F1F3F6", color: "#9AA3B2", borderColor: "#E1E5EB", filter: "grayscale(1)" } : {}) }} // không có data -> mờ hẳn
                            title={coData ? "Tải danh sách hàng thanh lý của shop (theo template) — dữ liệu ngày kiểm kê" : coFile ? `Shop ${maShop} không có hàng thanh lý trong file DS Thanh Lý tổng ngày ${ngay.split("-").reverse().join("/")}` : `Chưa có file DS Thanh Lý tổng cho ngày kiểm ${ngay.split("-").reverse().join("/")} — admin upload ở menu "Tải lên dữ liệu"`}
                            onClick={() => onDownloadDsTl(r)}
                          >
                            {busy ? "Đang tải..." : "📥 Tải DS Thanh Lý"}
                          </button>
                        );
                      })()}
                      {showKetQua && (() => {
                        // Chốt 09/12 — nút "Kết quả kiểm kê" kế bên nút Hủy; chưa có ngày chốt / chưa tới 9h D+1 thì mờ + không bấm được
                        const kq = ketQuaStatus(r);
                        return (
                          <button
                            className="fbtn" disabled={!kq.ok} title={kq.title}
                            style={{ marginRight: showHuy ? 6 : 0, ...(!kq.ok ? { opacity: 0.3, cursor: "not-allowed", background: "#F1F3F6", color: "#9AA3B2", borderColor: "#E1E5EB", filter: "grayscale(1)" } : {}) }}
                            onClick={() => onOpenKetQua(r)}
                          >📊 Kết quả kiểm kê</button>
                        );
                      })()}
                      {showHuy && <button className="fbtn" style={{ color: "var(--danger)", borderColor: "var(--danger)" }} onClick={() => onOpenHuy(r)}>Hủy</button>}
                    </td>
                  )}
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr><td colSpan={colCount} style={{ textAlign: "center", color: "var(--text-400)" }}>
                {mcf.active ? "Không tìm thấy shop nào khớp" : emptyText}
              </td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// Popup "Kết quả kiểm kê" (chốt 09/12) — ẢNH tổng hợp kết quả kiểm kê của shop, vẽ bằng canvas để COPY ra ứng dụng khác (nút ở góc ảnh).
// Mã shop, tên shop, KSNB theo dòng đang bấm; số liệu lấy từ data "Tải lên kết quả kiểm kê Ver T12" của tháng kiểm kê.
// ---------------------------------------------------------------------------------------------------------------------
const KQ_DEMO = {
  dong: [
    { loai: "Kiểm kê allshop", cat: -1302295, non: -3075707 },
    { loai: "Kiểm kê tự động - Cân Tồn", cat: 0, non: 253958 },
    { loai: "Kiểm kê thanh lý", cat: 0, non: -884902 },
  ],
  tong: { loai: "Tổng chênh lệch kiểm kê", cat: -1302295, non: -3706651 },
};

const dmy = (iso) => String(iso || "").slice(0, 10).split("-").reverse().join("/"); // 2026-12-08 -> 08/12/2026
const ddmm = (iso) => dmy(iso).slice(0, 5); // -> 08/12
function fmtRange(a, b) {
  if (!a || !b) return "-";
  return a === b ? ddmm(a) : `${ddmm(a)} – ${ddmm(b)}`;
}
// Dữ liệu popup Kết quả kiểm kê (chốt 09/12) — SỐ LIỆU vẫn là mẫu; NGÀY PHÁT SINH theo rule:
//  • Kiểm kê allshop và Kiểm kê thanh lý = từ Ngày kiểm kê đến Ngày chốt kiểm kê
//  • Kiểm kê tự động - Cân tồn = bằng Kỳ dữ liệu
//  • Kỳ dữ liệu = từ ngày 1 của tháng kiểm kê đến "Dữ liệu đến ngày" của data "Tải lên kết quả kiểm kê Ver T12" của tháng đó (up data mới -> kỳ tự đổi theo) — chốt 09/12
//  • Dòng Tổng = từ ngày sớm nhất đến ngày muộn nhất của các dòng trên
// soLieu = kết quả /ket-qua-kiem-ke-t12/shop (data "Tải lên kết quả kiểm kê Ver T12" của THÁNG KIỂM KÊ):
//  Cắt liều:     allshop = "Allshop - Cắt liều"; tự động Cân tồn = "Tự động Cân Tồn - Cắt liều"; thanh lý = 0; Tổng = "Tổng cắt liều (tính)"
//  Ngoài cắt liều: allshop = "Allshop - Non cắt liều"; tự động Cân tồn = "Tự động Cân Tồn - Non cắt liều"; thanh lý = "Kiểm kê thanh lý"; Tổng = "Tổng non cắt liều"
//  Cột "Tổng" = Cắt liều (nếu > 0 thì tính 0) + Ngoài cắt liều. Shop/tháng chưa có data -> các ô số hiện "-".
function buildKetQuaData(row, base, soLieu) {
  const sl = soLieu && soLieu.co_du_lieu ? soLieu.so_lieu : null;
  const v = (k) => (sl && sl[k] != null ? sl[k] : null);
  const so = [
    { cat: v("allshop_cat"), non: v("allshop_non") },
    { cat: v("tu_dong_cat"), non: v("tu_dong_non") },
    { cat: sl ? 0 : null, non: v("thanh_ly") },
  ];
  // Cột "Tổng" = Cắt liều + Ngoài cắt liều, NHƯNG Cắt liều > 0 thì tính bằng 0 (chỉ cộng Cắt liều khi < 0) — chốt 09/12
  const tongCot = (r) => (r.cat == null || r.non == null ? null : (r.cat > 0 ? 0 : r.cat) + r.non);
  const dong = base.dong.map((r, i) => ({ ...r, ...so[i] }));
  dong.forEach((r) => { r.tong = tongCot(r); });
  const tong = { ...base.tong, cat: v("tong_cat"), non: v("tong_non") };
  tong.tong = tongCot(tong);
  base = { ...base, dong, tong, tongChenhLech: tong.tong }; // khung đáy "Tổng chênh lệch kiểm kê" = ô Tổng của dòng Tổng chênh lệch (chốt 09/12)
  const ky = { co_du_lieu: !!(soLieu && soLieu.ky_den), tu: soLieu && soLieu.ky_tu, den: soLieu && soLieu.ky_den };
  const kiem = String(row.ngay_kiem || "").slice(0, 10);
  // Tab Đã kiểm: máy chủ chỉ trả ngay_chot_kiem_ke cho admin -> role khác suy ra từ ket_qua_mo_luc (= 09:00 ngày chốt + 1) để ngày phát sinh không bị trống
  let chot = String(row.ngay_chot_kiem_ke || "").slice(0, 10);
  if (!chot && row.ket_qua_mo_luc) {
    const [yy, mm, dd] = String(row.ket_qua_mo_luc).slice(0, 10).split("-").map(Number);
    if (yy && mm && dd) chot = new Date(Date.UTC(yy, mm - 1, dd - 1)).toISOString().slice(0, 10);
  }
  const kyOk = !!(ky && ky.co_du_lieu);
  const thangTxt = kiem ? `${kiem.slice(5, 7)}/${kiem.slice(0, 4)}` : "";
  const dates = [kiem, chot, kyOk ? ky.tu : "", kyOk ? ky.den : ""].filter(Boolean).sort();
  const rkc = fmtRange(kiem, chot);
  const rky = kyOk ? fmtRange(ky.tu, ky.den) : "-";
  const ngay = [rkc, rky, rkc];
  // Có ô "Cắt liều" > 0 (bị tính về 0 ở cột Tổng) -> ghi chú dưới ảnh + khi copy kèm ảnh quy định (chốt 11/12)
  const catDuong = [...dong, tong].some((r) => r.cat != null && r.cat > 0);
  return {
    ...base,
    catDuong,
    kyText: kyOk ? `${dmy(ky.tu)} – ${dmy(ky.den)}` : `Chưa có data tháng ${thangTxt}`,
    dong: base.dong.map((r, i) => ({ ...r, ngay: ngay[i] })),
    tong: { ...base.tong, ngay: dates.length ? fmtRange(dates[0], dates[dates.length - 1]) : "-" },
  };
}

function fmtVnd(n) {
  if (n == null || Number.isNaN(n)) return "-";
  const a = Math.abs(Math.round(n)).toLocaleString("vi-VN");
  return n < 0 ? `−${a}` : a;
}

function drawKetQuaImage(canvas, row, d, logos = {}) {
  // Vẽ theo mẫu thiết kế "Slide_Kiem_ke_Shop_81738" (chốt 09/12) trên khung 2000 x 1200 (tọa độ thiết kế = điểm ảnh của ảnh xuất ra).
  const W = 2000, H = d.catDuong ? 1270 : 1200, S = 2; // xuất ảnh gấp đôi (4000 x 2400) cho nét khi copy / tải / dán sang ứng dụng khác
  canvas.width = W * S;
  canvas.height = H * S;
  const ctx = canvas.getContext("2d");
  ctx.scale(S, S);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  const FONT = "Lato, 'Segoe UI', Calibri, Arial, sans-serif";
  const f = (bold, size) => `${bold ? "bold " : ""}${size}px ${FONT}`;
  const NAVY = "#153B85", TITLE = "#1B3F8F", NEG = "#E8365F", POS = NAVY, DARK = "#1A1F36", GRAY = "#5B6B85", LINE = "#D6DEEC";

  const rr = (x, y, w, h, r) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  const text = (t, x, y, { size = 32, bold = false, color = DARK, align = "left", italic = false } = {}) => {
    ctx.font = (italic ? "italic " : "") + f(bold, size);
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = "middle";
    ctx.fillText(t, x, y);
  };

  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);

  // --- logo Nhà thuốc Long Châu (trái): chữ logo CHÍNH THỨC lấy từ theme công ty (public/kqkk), đặt trên khối xanh
  ctx.fillStyle = NAVY;
  rr(70, 45, 285, 115, 14); ctx.fill();
  if (logos.lc) {
    // Logo gốc 560 x 181: dòng "NHÀ THUỐC" (x 0-448, y 0-74) và "LONG CHÂU" (x 0-560, y 91-181), gốc canh trái -> canh GIỮA từng dòng
    const k = 218 / 560;
    const l1w = 448 * k, l1h = 74 * k, l2w = 560 * k, l2h = 90 * k, gap = 12 * k;
    const top = 45 + (115 - (l1h + gap + l2h)) / 2, cx = 70 + 285 / 2;
    ctx.drawImage(logos.lc, 0, 0, 448, 74, cx - l1w / 2, top, l1w, l1h);
    ctx.drawImage(logos.lc, 0, 91, 560, 90, cx - l2w / 2, top + l1h + gap, l2w, l2h);
  }

  // --- tiêu đề
  text("THÔNG BÁO KẾT QUẢ KIỂM KÊ SHOP", 1000, 103, { size: 56, bold: true, color: TITLE, align: "center" });

  // --- logo FPT Retail (phải): ảnh logo CHÍNH THỨC từ theme công ty, giữ nguyên tỉ lệ
  if (logos.fpt) {
    const h = 120, w = h * logos.fpt.naturalWidth / logos.fpt.naturalHeight;
    ctx.drawImage(logos.fpt, 1930 - w, 40, w, h);
  }

  // --- thẻ thông tin: SHOP | KỲ DỮ LIỆU | KSNB PHỤ TRÁCH
  ctx.save();
  ctx.shadowColor = "rgba(30,60,120,0.10)"; ctx.shadowBlur = 14; ctx.shadowOffsetY = 3;
  ctx.fillStyle = "#fff"; rr(70, 212, 1860, 143, 34); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "#DCE3EE"; ctx.lineWidth = 3; rr(71, 213, 1858, 141, 34); ctx.stroke();
  text("SHOP", 115, 255, { size: 23, bold: true, color: GRAY });
  text("KỲ DỮ LIỆU", 935, 255, { size: 23, bold: true, color: GRAY });
  text("KSNB PHỤ TRÁCH", 1474, 255, { size: 23, bold: true, color: GRAY });
  // Tên shop dài -> xuống dòng khi chạm lề cột "KỲ DỮ LIỆU" (tối đa 2 dòng, dư thì cắt "…")
  const shopText = `Shop ${row.ma_shop}, ${row.ten_shop || ""}`;
  const maxW = 935 - 115 - 90; // chừa khoảng cách với cột KỲ DỮ LIỆU
  ctx.font = f(true, 35);
  let shopLines = [shopText];
  if (ctx.measureText(shopText).width > maxW) {
    ctx.font = f(true, 32);
    const words = shopText.split(" ");
    let l1 = "", i = 0;
    while (i < words.length && ctx.measureText(l1 ? `${l1} ${words[i]}` : words[i]).width <= maxW) { l1 = l1 ? `${l1} ${words[i]}` : words[i]; i++; }
    let l2 = words.slice(i).join(" ");
    while (l2 && ctx.measureText(l2).width > maxW) l2 = l2.slice(0, -2).trimEnd() + "…";
    shopLines = l2 ? [l1, l2] : [l1];
  }
  if (shopLines.length > 1) {
    shopLines.forEach((ln, k) => text(ln, 115, 292 + k * 38, { size: 32, bold: true }));
    text(`${d.kyText}`, 935, 292, { size: 35, bold: true });
    text(row.ksnb || "-", 1474, 292, { size: 35, bold: true });
  } else {
    text(shopLines[0], 115, 306, { size: 35, bold: true });
    text(`${d.kyText}`, 935, 306, { size: 35, bold: true });
    text(row.ksnb || "-", 1474, 306, { size: 35, bold: true });
  }

  // --- bảng
  const X0 = 70, X1 = 1930;
  ctx.fillStyle = NAVY; ctx.fillRect(X0, 388, X1 - X0, 100);
  const headY = 439;
  text("Loại kiểm kê", 100, headY, { size: 30, bold: true, color: "#fff" });
  text("Ngày phát sinh", 851, headY, { size: 30, bold: true, color: "#fff", align: "center" });
  text("Cắt liều", 1300, headY, { size: 30, bold: true, color: "#fff", align: "right" });
  text("Ngoài cắt liều", 1600, headY, { size: 30, bold: true, color: "#fff", align: "right" });
  text("Tổng", 1900, headY, { size: 30, bold: true, color: "#fff", align: "right" });

  const rows = [
    ...d.dong,
    { ...d.tong, bold: true, hl: true },
  ];
  const RH = 115;
  rows.forEach((r, i) => {
    const y0 = 488 + i * RH, cy = y0 + RH / 2 + 2;
    if (r.hl) { const sum = (r.cat || 0) + (r.non || 0); ctx.fillStyle = sum < 0 ? "#FDE8EC" : sum > 0 ? "#E6F2FD" : "#F1F4F9"; ctx.fillRect(X0, y0, X1 - X0, RH); }
    ctx.fillStyle = LINE; ctx.fillRect(X0, y0 + RH - 2, X1 - X0, 3);
    text(r.loai, 100, cy, { size: 33, bold: true });
    text(r.ngay, 851, cy, { size: 32, bold: !!r.bold, align: "center" });
    [[r.cat, 1300], [r.non, 1600], [r.tong, 1900]].forEach(([v, x]) => {
      text(fmtVnd(v), x, cy, { size: 32, bold: true, color: v < 0 ? NEG : v > 0 ? POS : DARK, align: "right" });
    });
  });

  // --- khung tổng chênh lệch (dưới)
  ctx.fillStyle = d.tongChenhLech < 0 ? "#FDE8EC" : d.tongChenhLech > 0 ? "#E6F2FD" : "#F1F4F9"; rr(70, 985, 1860, 165, 36); ctx.fill();
  ctx.strokeStyle = d.tongChenhLech < 0 ? NEG : d.tongChenhLech > 0 ? POS : "#C5CEDC"; ctx.lineWidth = 3; rr(71.5, 986.5, 1857, 162, 36); ctx.stroke();
  text("TỔNG CHÊNH LỆCH KIỂM KÊ", 115, 1028, { size: 23, bold: true, color: GRAY });
  text(d.tongChenhLech == null ? "-" : `${fmtVnd(d.tongChenhLech)} đ`, 115, 1087, { size: 62, bold: true, color: d.tongChenhLech < 0 ? NEG : d.tongChenhLech > 0 ? POS : DARK });
  text("Giá trị kiểm kê tạm tính đến thời điểm hiện tại, chưa bao gồm lũy kế", 1895, 1090, { size: 30, color: DARK, align: "right" });
  if (d.catDuong) text("*Theo quy định hàng cắt liều thừa không được cấn trừ với các hàng khác", 115, 1215, { size: 30, bold: true, italic: true, color: NEG });
}

// Thu nhỏ ảnh lớn xuống đúng kích thước hiển thị theo từng bước /2 (mượt, không răng cưa như để trình duyệt tự co)
function renderPreview(master, preview) {
  const dpr = window.devicePixelRatio || 1;
  const tw = Math.max(300, Math.min(master.width, Math.round(preview.parentElement.clientWidth * dpr)));
  const th = Math.round(tw * master.height / master.width);
  let src = master;
  while (src.width / 2 >= tw) {
    const t = document.createElement("canvas");
    t.width = Math.round(src.width / 2); t.height = Math.round(src.height / 2);
    const tc = t.getContext("2d");
    tc.imageSmoothingEnabled = true; tc.imageSmoothingQuality = "high";
    tc.drawImage(src, 0, 0, t.width, t.height);
    src = t;
  }
  preview.width = tw; preview.height = th;
  const pc = preview.getContext("2d");
  pc.imageSmoothingEnabled = true; pc.imageSmoothingQuality = "high";
  pc.drawImage(src, 0, 0, tw, th);
}

function KetQuaImage({ row, onSoLieu }) {
  const canvasRef = useRef(null); // khung xem trên web (đã thu nhỏ vừa màn hình)
  const masterRef = useRef(null); // ảnh gốc độ phân giải cao — dùng để copy / tải
  const catDuongRef = useRef(false); // kết quả có Cắt liều > 0 -> copy kèm ảnh quy định (không hiện trên UI)
  const [state, setState] = useState(""); // "" | "ok" | "err" | "tai"
  const [errText, setErrText] = useState("");

  const [logos, setLogos] = useState(null); // null = đang tải logo (gồm cả ảnh quy định cắt liều: logos.qd)
  const [soLieu, setSoLieu] = useState(undefined); // số liệu shop từ data T12 của tháng kiểm kê (undefined = đang tải)
  useEffect(() => {
    let alive = true;
    setSoLieu(undefined);
    getKetQuaKiemKeShopT12(String(row.ngay_kiem || "").slice(0, 7), row.ma_shop)
      .then((r) => { if (alive) { setSoLieu(r); if (onSoLieu) onSoLieu(r); } })
      .catch(() => { if (alive) { const r = { co_du_lieu: false, co_thang: false }; setSoLieu(r); if (onSoLieu) onSoLieu(r); } });
    return () => { alive = false; };
  }, [row.ma_shop, row.ngay_kiem]);

  useEffect(() => {
    const load = (src) => new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });
    let alive = true;
    Promise.all([load("/kqkk/logo-nha-thuoc-long-chau-trang.png"), load("/kqkk/logo-fpt-retail.png"), load("/kqkk/quy-dinh-cat-lieu.webp")]).then(([lc, fpt, qd]) => {
      if (alive) setLogos({ lc, fpt, qd });
    });
    return () => { alive = false; };
  }, []);
  useEffect(() => {
    if (!logos || soLieu === undefined || !canvasRef.current) return;
    if (!masterRef.current) masterRef.current = document.createElement("canvas");
    const data = buildKetQuaData(row, KQ_DEMO, soLieu);
    catDuongRef.current = !!data.catDuong;
    drawKetQuaImage(masterRef.current, row, data, logos);
    renderPreview(masterRef.current, canvasRef.current);
  }, [logos, soLieu, row.ma_shop, row.ten_shop, row.ksnb, row.ngay_kiem, row.ngay_chot_kiem_ke, row.ket_qua_mo_luc]);

  function toBlob() {
    return new Promise((resolve) => masterRef.current.toBlob(resolve, "image/png"));
  }
  // Clipboard của trình duyệt chỉ nhận 1 ảnh mỗi lần copy -> khi cần kèm quy định thì ghép ảnh quy định xuống DƯỚI ảnh kết quả thành 1 ảnh
  async function toBlobKemQuyDinh() {
    const qd = logos && logos.qd;
    if (!catDuongRef.current || !qd) return toBlob();
    const m = masterRef.current;
    const W = 2000, kqH = Math.round(W * m.height / m.width);
    const qdW = 1400, qdH = Math.round(qdW * qd.naturalHeight / qd.naturalWidth), gap = 50;
    const c = document.createElement("canvas");
    c.width = W; c.height = kqH + gap + qdH;
    const g = c.getContext("2d");
    g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
    g.drawImage(m, 0, 0, W, kqH);
    g.drawImage(qd, (W - qdW) / 2, kqH + gap, qdW, qdH);
    return new Promise((resolve) => c.toBlob(resolve, "image/png"));
  }
  async function copyImage() {
    setState(""); setErrText("");
    try {
      const blob = await toBlobKemQuyDinh();
      if (!navigator.clipboard || typeof ClipboardItem === "undefined") throw new Error("Trình duyệt chưa hỗ trợ copy ảnh — dùng nút Tải ảnh.");
      await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
      setState("ok");
      setTimeout(() => setState(""), 2200);
    } catch (err) {
      setErrText(`Trình duyệt không cho copy ảnh vào bộ nhớ tạm (${err.message || err.name || "lỗi không rõ"}). Hãy bấm "Tải ảnh" rồi gửi file, hoặc mở web bằng Chrome/Edge qua https và thử lại.`);
      setState("err");
    }
  }
  async function downloadImage() {
    const blob = await toBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `Ket qua kiem ke - shop ${row.ma_shop}.png`;
    document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url);
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 6, marginBottom: 8 }}>
        <button className="fbtn" style={{ fontWeight: 700 }} onClick={copyImage} title="Copy ảnh để dán sang ứng dụng khác">
          {state === "ok" ? "✅ Đã copy" : "📋 Copy ảnh"}
        </button>
        <button className="fbtn" onClick={downloadImage} title="Tải ảnh PNG về máy">⬇ Tải ảnh</button>
      </div>
      <div style={{ border: "1px solid var(--border)", borderRadius: 8, background: "#fff", overflow: "hidden" }}>
        <canvas ref={canvasRef} style={{ display: "block", width: "100%", height: "auto" }} />
      </div>
      {state === "err" && <div style={{ marginTop: 8, fontSize: 12, color: "var(--danger)" }}>{errText}</div>}
      <div style={{ marginTop: 8, fontSize: 11.5, color: "var(--text-400)" }}>
        {soLieu && !soLieu.co_du_lieu && (
          <div style={{ color: "var(--danger)", marginBottom: 4 }}>
            {soLieu.co_thang ? `Shop ${row.ma_shop} không có trong data "Tải lên kết quả kiểm kê Ver T12" tháng ${String(row.ngay_kiem || "").slice(5, 7)}/${String(row.ngay_kiem || "").slice(0, 4)}` : `Chưa có data "Tải lên kết quả kiểm kê Ver T12" cho tháng ${String(row.ngay_kiem || "").slice(5, 7)}/${String(row.ngay_kiem || "").slice(0, 4)}`} — các ô số hiện "-".
          </div>
        )}
      </div>
    </div>
  );
}

export default function TheoDoiKiemKePage() {
  const router = useRouter();
  const { can, ready: permReady } = useAllowedKeys();
  const [loai, setLoai] = useState("shop_chia_hom_nay"); // "shop_chia_hom_nay" | "dang_kiem" | "da_kiem" — mặc định vào là tab "Shop được chia - Chuẩn bị kiểm kê" (chốt 22/08)
  // Cho phép mở thẳng đúng tab qua URL "?tab=dang_kiem" (chốt 08/09) —
  // (popup cảnh báo trễ hạn nay nằm ngay trong trang này: components/CanhBaoTreHan.js).
  useEffect(() => {
    if (!router.isReady) return;
    const t = router.query.tab;
    if (t === "dang_kiem" || t === "da_kiem" || t === "shop_chia_hom_nay") setLoai(t);
  }, [router.isReady]);
  // Tab "Đã kiểm" — tách riêng Long Châu/Vaccine (chốt 26/08 lần 12), nút
  // chọn loại trừ lẫn nhau (không cho chọn đồng thời cả 2). Chỉ áp dụng
  // cho "da_kiem" — "dang_kiem"/"shop_chia_hom_nay" không đụng tới.
  const [nhom, setNhom] = useState("long_chau"); // "long_chau" | "vaccine"
  const [periods, setPeriods] = useState([]);
  const [period, setPeriod] = useState(null);
  const [rows, setRows] = useState([]);
  const [shopHomNay, setShopHomNay] = useState(null); // { date, rows }
  const [dangKiemData, setDangKiemData] = useState(null); // { date, rows }
  const [dsTlData, setDsTlData] = useState(null); // { ngay: [các ngày đã có file DS Thanh Lý tổng], shops: {ngày: [mã shop có hàng]} } (null = chưa tải xong)
  const [dsTlBusy, setDsTlBusy] = useState(null); // mã shop đang tải DS Thanh Lý
  const [vxData, setVxData] = useState(null); // { ngày: [mã shop có tồn kho VX] } (null = chưa tải xong)
  const [vxBusy, setVxBusy] = useState(null); // mã shop đang tải DS Kiểm Kê VX
  useEffect(() => {
    if (loai === "dang_kiem") getTonKhoVxCoDuLieu().then((r) => setVxData(r.du_lieu || {})).catch(() => setVxData(null));
  }, [loai]);
  async function handleDownloadVx(r) {
    setVxBusy(r.ma_shop);
    try {
      await taiDsKiemKeVx({ maShop: r.ma_shop, ngayKiem: r.ngay_kiem });
    } catch (err) {
      alert(err.message || "Tải DS Kiểm Kê thất bại");
    } finally {
      setVxBusy(null);
    }
  }
  useEffect(() => {
    if (loai === "dang_kiem" || loai === "shop_chia_hom_nay") getDsThanhLyTongNgay().then((r) => setDsTlData({ ngay: r.ngay || [], shops: r.shops || {} })).catch(() => setDsTlData(null));
  }, [loai]);
  async function handleDownloadDsTl(r) {
    setDsTlBusy(r.ma_shop);
    try {
      await downloadDsThanhLyShop({ maShop: r.ma_shop, tenShop: r.ten_shop, ksnb: r.ksnb, ngayKiem: r.ngay_kiem });
    } catch (err) {
      alert(err.message || "Tải DS Thanh Lý thất bại");
    } finally {
      setDsTlBusy(null);
    }
  }
  const [error, setError] = useState("");
  // Sort bấm-vào-tiêu-đề bảng "Đã kiểm" (chốt 27/08 lần 10) — mặc định (chốt 13/12) là Ước tính truy thu
  // tăng dần = shop âm nhiều nhất lên trên cùng khi mở menu.
  const [sortKey, setSortKey] = useState("uoc_tinh_truy_thu");
  const [sortDir, setSortDir] = useState("asc");
  const me = getUser();
  const isAdmin = ["admin", "super_admin"].includes(me?.role);
  // 2 tab lấy dữ liệu từ Phân công KSNB kiểm kê (LLV v2) — không dùng kỳ/tháng
  const isLlvTab = loai === "shop_chia_hom_nay" || loai === "dang_kiem";

  // Dời lịch tự phục vụ (chỉ ở tab Shop được chia hôm nay) — popup + tự nạp
  // lại danh sách sau khi có shop thay thế
  const [rescheduling, setRescheduling] = useState(null); // row đang dời
  const ketQuaSoLieu = useRef(null); // số liệu T12 của shop đang xem popup — chỉ khi CÓ dữ liệu thì tắt popup mới chuyển shop sang Đã kiểm
  const [thanhLyOpen, setThanhLyOpen] = useState(false); // popup "Tải lên thông tin thanh lý" (tab Đang kiểm, admin)
  const [ketQuaShop, setKetQuaShop] = useState(null); // row shop đang xem popup "Kết quả kiểm kê" (tab Đang kiểm / Đã kiểm)
  const [rescheduleForm, setRescheduleForm] = useState({ ngay_can_kiem: "", ly_do: "" });
  const [rescheduleBusy, setRescheduleBusy] = useState(false);
  const [rescheduleMsg, setRescheduleMsg] = useState("");

  function canReschedule(row) {
    return isAdmin || normName(row.ksnb) === normName(me?.full_name);
  }

  // Huỷ kiểm kê (tab "Đang kiểm", chốt 25/08) — CHỈ admin, bắt buộc nhập
  // lý do + ngày dời lịch. Nút chỉ hiện với admin nên không cần check
  // quyền theo dòng như canReschedule.
  const [huyRow, setHuyRow] = useState(null); // row đang huỷ
  const [huyForm, setHuyForm] = useState({ ngay_can_kiem: "", ly_do: "" });
  const [huyBusy, setHuyBusy] = useState(false);
  const [huyMsg, setHuyMsg] = useState("");

  function openHuy(row) {
    setHuyRow(row);
    setHuyForm({ ngay_can_kiem: "", ly_do: "" });
    setHuyMsg("");
  }

  async function submitHuy() {
    if (!huyForm.ngay_can_kiem || !huyForm.ly_do.trim()) {
      setHuyMsg("❌ Vui lòng nhập đủ ngày dời lịch và lý do.");
      return;
    }
    setHuyBusy(true);
    setHuyMsg("");
    try {
      const r = await huyDangKiem(huyRow.id, huyForm.ngay_can_kiem, huyForm.ly_do);
      setHuyRow(null);
      getDangKiem().then(setDangKiemData).catch((err) => setError(err.message));
      alert(`✅ Đã huỷ kiểm kê shop ${r.ma_shop} — dời sang ngày ${huyForm.ngay_can_kiem}.`);
    } catch (err) {
      setHuyMsg("❌ " + err.message);
    } finally {
      setHuyBusy(false);
    }
  }

  function openReschedule(row) {
    setRescheduling(row);
    setRescheduleForm({ ngay_can_kiem: "", ly_do: "" });
    setRescheduleMsg("");
  }

  async function submitReschedule() {
    setRescheduleBusy(true);
    setRescheduleMsg("");
    try {
      const r = await doiLichShopChiaHomNay(rescheduling.id, rescheduleForm.ngay_can_kiem, rescheduleForm.ly_do);
      const replacementText = r.replacement
        ? `Đã tự động chọn shop thay thế: ${r.replacement.ma_shop} — ${r.replacement.ten_shop}.`
        : `⚠️ Không tìm được shop thay thế${r.replacement_error ? ` (${r.replacement_error})` : ""}.`;
      setRescheduling(null);
      getShopChiaHomNay().then(setShopHomNay).catch((err) => setError(err.message));
      alert(`✅ Đã dời lịch shop ${r.ma_shop}. ${replacementText}`);
    } catch (err) {
      setRescheduleMsg("❌ " + err.message);
    } finally {
      setRescheduleBusy(false);
    }
  }

  // Tab Đã kiểm -> nạp danh sách kỳ (tháng) như cũ — kèm nhom khi loai=da_kiem
  useEffect(() => {
    if (isLlvTab) {
      setPeriods([]);
      setPeriod(null);
      return;
    }
    getKiemKePeriods(loai, loai === "da_kiem" ? nhom : undefined)
      .then((list) => {
        setPeriods(list);
        setPeriod(list.length > 0 ? list[0] : null);
        setRows([]);
      })
      .catch((err) => setError(err.message));
  }, [loai, nhom]);

  useEffect(() => {
    if (!period || isLlvTab) return;
    listKiemKe(period, loai, loai === "da_kiem" ? nhom : undefined).then(setRows).catch((err) => setError(err.message));
  }, [period, loai, nhom]);

  // Tab "Đã kiểm" (chốt 09/12) — các cột số lấy từ data "Tải lên kết quả kiểm kê Ver T12" của ĐÚNG THÁNG (kỳ) đang xem
  const [t12Da, setT12Da] = useState(null); // { co_thang, shops: {mã shop 5 số: {...}} } | null
  // Chốt 13/12 — các kỳ TRƯỚC 12/2026 (08..11/2026) dùng lại giao diện + dữ liệu bản cũ (giống "Thống kê Kiểm Kê" của Guest);
  // mọi thay đổi mới (data Ver T12, cột Tổng giá trị kiểm kê, nút Kết quả kiểm kê...) chỉ áp dụng từ kỳ 12/2026.
  const daKiemCu = loai === "da_kiem" && !!period && period < "2026-12";
  useEffect(() => {
    setT12Da(null);
    if (loai !== "da_kiem" || nhom !== "long_chau" || !period || daKiemCu) return undefined; // chỉ nhóm Long Châu (Vaccine chưa đấu rule — chốt 09/12)
    let alive = true;
    getKetQuaKiemKeDaKiemT12(period).then((r) => { if (alive) setT12Da(r); }).catch(() => { if (alive) setT12Da({ co_thang: false, shops: {} }); });
    return () => { alive = false; };
  }, [loai, nhom, period, daKiemCu]);

  // Tab "Shop được chia hôm nay" / "Đang kiểm" — nạp riêng, không theo kỳ tháng
  useEffect(() => {
    if (!isLlvTab) return;
    setError("");
    if (loai === "shop_chia_hom_nay") {
      getShopChiaHomNay().then(setShopHomNay).catch((err) => setError(err.message));
    } else {
      getDangKiem().then(setDangKiemData).catch((err) => setError(err.message));
    }
  }, [loai]);

  // Chốt 10/12 — tắt popup "Kết quả kiểm kê" ở tab Đang kiểm: shop đã được xem kết quả thì CHUYỂN sang tab Đã kiểm (thay cho quy tắc cũ: gửi mail BCKS).
  // Chỉ chuyển khi shop có số liệu trong data T12 (nếu popup báo chưa có dữ liệu thì chưa coi là đã xem kết quả). Mở popup từ tab Đã kiểm thì không chuyển gì.
  async function closeKetQua() {
    const r = ketQuaShop;
    const sl = ketQuaSoLieu.current;
    setKetQuaShop(null);
    if (!r || !r.tuDangKiem || !sl || !sl.co_du_lieu) return;
    try {
      await xemKetQuaDangKiem(r.ma_shop, r.ngay_kiem);
    } catch (err) {
      alert(`Chưa chuyển được shop ${r.ma_shop} sang "Đã kiểm": ${err.message}`);
    }
    getDangKiem().then(setDangKiemData).catch((err) => setError(err.message));
  }

  // Huỷ dòng "Đã kiểm" bị gửi nhầm — gỡ NGƯỢC về "Đang kiểm" luôn (chốt
  // 28/08, chỉ admin/super_admin) để tự chủ động gửi lại mail, không cần
  // nhờ xử lý tay dưới DB nữa. Popup xác nhận riêng (thay vì confirm() mặc
  // định của trình duyệt) để đặt tên nút rõ ràng "Đồng ý"/"Huỷ yêu cầu".
  const [undoRow, setUndoRow] = useState(null);
  const [undoBusy, setUndoBusy] = useState(false);

  async function confirmUndoRow() {
    if (!undoRow) return;
    setUndoBusy(true);
    try {
      const result = await deleteKiemKeRow(undoRow.id);
      setUndoRow(null);
      if (result.lichlamviec_reverted) {
        alert("✅ Đã gỡ về \"Đang kiểm\" — shop quay lại tab Đang kiểm, xem lại kết quả kiểm kê để chuyển sang Đã kiểm.");
      } else {
        alert("✅ Đã xoá dòng \"Đã kiểm\" — không tìm thấy đúng kỳ lịch làm việc tương ứng để tự gỡ về \"Đang kiểm\" (có thể do dữ liệu cũ), cần chia lịch lại thủ công nếu cần.");
      }
      listKiemKe(period, loai, loai === "da_kiem" ? nhom : undefined).then(setRows).catch((err) => setError(err.message));
    } catch (err) {
      alert(err.message || "Huỷ thất bại");
    } finally {
      setUndoBusy(false);
    }
  }

  // Bấm vào tiêu đề cột (chốt 27/08 lần 10) — bấm cột MỚI thì sort tăng
  // dần (A→Z / thấp→cao) trước; bấm LẠI đúng cột đang chọn thì đảo chiều.
  function handleSort(key) {
    if (sortKey === key) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  // `label` là string (1 dòng) hoặc mảng 2 phần tử (2 dòng, chốt 27/08
  // lần 11) — xuống dòng cho các tiêu đề dài để thu hẹp bề ngang cột.
  // Cột đang active tô nền: xanh lá nhạt = A→Z/tăng dần, cam nhạt =
  // Z→A/giảm dần (chốt 27/08 lần 12, đổi xanh dương -> xanh lá lần 13).
  function sortTh(label, sortCol) {
    const active = sortKey === sortCol;
    const lines = Array.isArray(label) ? label : [label];
    const activeBg = active ? (sortDir === "asc" ? "#EAF6E5" : "#FFF1E1") : undefined;
    return (
      <th key={sortCol} onClick={() => handleSort(sortCol)} style={{ cursor: "pointer", userSelect: "none", lineHeight: 1.3, background: activeBg, position: "relative", paddingLeft: 24, paddingRight: 24 }} title="Bấm để sắp xếp">
        {lines.map((line, i) => (
          <div key={i} style={{ whiteSpace: "nowrap" }}>
            {line}
            {i === lines.length - 1 && (
              <span style={{ marginLeft: 4, fontSize: 10, color: active ? "inherit" : "var(--text-400)", opacity: active ? 1 : 0.5 }}>
                {active ? (sortDir === "asc" ? "▲" : "▼") : ""}
              </span>
            )}
          </div>
        ))}
        <span style={{ position: "absolute", right: 3, top: 0, bottom: 0, display: "inline-flex", alignItems: "center" }}>{dkFilterBtn(sortCol)}</span>
      </th>
    );
  }

  // Lọc theo cột (nút lọc tick nhiều giá trị ở đầu cột, chốt 27/10), rồi sắp xếp theo cột đang chọn
  // (mặc định Ước tính truy thu tăng dần). Xuất Excel dùng đúng displayRows nên cũng theo bộ lọc cột.
  // Gắn số liệu T12 vào từng dòng theo Mã shop (5 số); shop/tháng không có trong data -> null (ô để trống). Các cột chưa có rule (VX/VTYT/VPKM, Ước tính truy thu) để trống.
  const searchedRows = daKiemCu ? rows : ganSoLieuT12(rows, t12Da, nhom); // kỳ cũ (< 12/2026): giữ nguyên số liệu từ server như bản cũ; kỳ mới: số liệu data Ver T12 (lib/daKiem)
  const mc = (v) => <td className="num" style={moneyStyle(v)}>{v == null ? "" : fmtMoney(v)}</td>;
  const dkMcf = useMultiColFilters();
  // Chốt 09/12 — tab "Đã kiểm" bỏ rule cũ của các cột số (trước đây tổng hợp từ màn hình gửi mail BCKS); hiện để TRỐNG, chờ đấu rule mới.
  const moneyDef = (key) => ({ key, get: (r) => (r[key] == null ? "" : fmtMoney(r[key])), rank: (r) => r[key] || 0, desc: true });
  const DK_CLEARED_KEYS = ["kiem_ke_vx", "kiem_ke_vtyt", "kiem_ke_vpkm"]; // chưa có rule -> để trống
  const DK_MONEY_KEYS = ["gia_tri_non_cl", "can_ton_non_cl", "gia_tri_cat_lieu", "can_ton_cat_lieu", "luy_ke", "truy_thu_thanh_ly", "tong_gia_tri_kk", "uoc_tinh_truy_thu"];
  const moneyDefCu = (key, get) => ({ key, get: (r) => fmtMoney(get(r)), rank: (r) => get(r) || 0, desc: true });
  const dkDefsCu = [ // bản cũ (kỳ < 12/2026) — y như "Thống kê Kiểm Kê" + cột Ngày gửi báo cáo
    { key: "vung", get: (r) => r.vung || "-" },
    { key: "ten_shop", get: (r) => `${r.ma_shop || ""}${r.ten_shop ? ` - ${r.ten_shop}` : ""}${r.so_ngay_gui_tre ? ` - gửi trễ ${r.so_ngay_gui_tre} ngày` : ""}` || "-", menu: 380 },
    { key: "ngay_kiem_ke", get: (r) => fmtNgayThang(r.ngay_kiem_ke) || "-", rank: (r) => r.ngay_kiem_ke || "", desc: true },
    { key: "ngay_chot_kiem_ke", get: (r) => fmtNgayThang(r.ngay_chot_kiem_ke) || "-", rank: (r) => r.ngay_chot_kiem_ke || "", desc: true },
    { key: "ngay_gui", get: (r) => fmtNgayThang(r.ngay_gui) || "-", rank: (r) => r.ngay_gui || "", desc: true },
    moneyDefCu("gia_tri_non_cl", (r) => r.gia_tri_non_cl), moneyDefCu("can_ton_non_cl", (r) => r.can_ton_non_cl),
    moneyDefCu("gia_tri_cat_lieu", (r) => r.gia_tri_cat_lieu), moneyDefCu("can_ton_cat_lieu", (r) => r.can_ton_cat_lieu),
    moneyDefCu("kiem_ke_vx", (r) => r.kiem_ke_vx), moneyDefCu("kiem_ke_vtyt", (r) => r.kiem_ke_vtyt), moneyDefCu("kiem_ke_vpkm", (r) => r.kiem_ke_vpkm),
    moneyDefCu("luy_ke", (r) => r.luy_ke), moneyDefCu("uoc_tinh_truy_thu", (r) => tinhUocTinhTruyThu(r)), moneyDefCu("truy_thu_thanh_ly", (r) => r.truy_thu_thanh_ly),
    { key: "nv_kiem_ke", get: (r) => r.nv_kiem_ke || "-" },
  ];
  const dkDefsMoi = [
    { key: "vung", get: (r) => r.vung || "-" },
    { key: "ten_shop", get: (r) => `${r.ma_shop || ""}${r.ten_shop ? ` - ${r.ten_shop}` : ""}${r.so_ngay_gui_tre ? ` - gửi trễ ${r.so_ngay_gui_tre} ngày` : ""}` || "-", menu: 380 },
    { key: "ngay_kiem_ke", get: (r) => fmtNgayThang(r.ngay_kiem_ke) || "-", rank: (r) => r.ngay_kiem_ke || "", desc: true },
    { key: "ngay_chot_kiem_ke", get: (r) => fmtNgayThang(r.ngay_chot_kiem_ke) || "-", rank: (r) => r.ngay_chot_kiem_ke || "", desc: true },
    ...[...DK_MONEY_KEYS, ...DK_CLEARED_KEYS].map((k) => moneyDef(k)),
    { key: "nv_kiem_ke", get: (r) => r.nv_kiem_ke || "-" },
  ];
  const dkDefs = daKiemCu ? dkDefsCu : dkDefsMoi;
  function dkFilterBtn(key) { return dkMcf.button(dkDefs, searchedRows, key); }
  const filteredRows = dkMcf.filterRows(dkDefs, searchedRows);
  const displayRows = daKiemCu ? sortDaKiemRows(filteredRows, sortKey === "tong_gia_tri_kk" ? "uoc_tinh_truy_thu" : sortKey, sortDir) // bản cũ: đúng sắp xếp/công thức của lib/daKiem
    : DK_CLEARED_KEYS.includes(sortKey) ? filteredRows
    : (sortKey === "uoc_tinh_truy_thu" || sortKey === "tong_gia_tri_kk") ? [...filteredRows].sort((a, b) => ((a[sortKey] || 0) - (b[sortKey] || 0)) * (sortDir === "desc" ? -1 : 1)) // theo giá trị mới (không dùng công thức cũ trong lib/daKiem)
    : sortDaKiemRows(filteredRows, sortKey, sortDir); // cột số đã clear -> không sắp xếp theo giá trị ẩn
  // Đổi kỳ / nhóm / tab thì bỏ lọc cột (giá trị và cột khác nhau)
  useEffect(() => { dkMcf.clear(); }, [period, nhom, loai]); // eslint-disable-line react-hooks/exhaustive-deps

  // Xuất Excel tab "Đã kiểm" (chốt 25/09) — đúng những gì đang hiển thị
  // (kỳ + nhóm đang chọn, đã lọc tìm kiếm + sắp xếp), tách riêng Mã shop /
  // Tên shop / Số ngày gửi trễ thành cột riêng cho dễ lọc trong Excel.
  const [exportBusy, setExportBusy] = useState(false);

  async function handleExportDaKiem() {
    if (daKiemCu) { // bản cũ (kỳ < 12/2026): đúng cột + công thức như trước
      const numColsCu = nhom === "long_chau"
        ? [["Kiểm kê Non CL", (r) => r.gia_tri_non_cl], ["Cân tồn Non CL", (r) => r.can_ton_non_cl],
           ["Kiểm kê Cắt liều", (r) => r.gia_tri_cat_lieu], ["Cân tồn Cắt liều", (r) => r.can_ton_cat_lieu]]
        : [["Kiểm kê VX", (r) => r.kiem_ke_vx], ["Kiểm kê VTYT", (r) => r.kiem_ke_vtyt], ["Kiểm kê VPKM", (r) => r.kiem_ke_vpkm]];
      const colsCu = [
        ["Vùng", (r) => r.vung, "text"],
        ["Mã shop", (r) => r.ma_shop, "text"],
        ["Tên shop", (r) => r.ten_shop, "text"],
        ["Số ngày gửi trễ", (r) => r.so_ngay_gui_tre || "", "text"],
        ["Ngày kiểm kê", (r) => r.ngay_kiem_ke, "text"],
        ...(isAdmin ? [["Ngày chốt kiểm kê", (r) => r.ngay_chot_kiem_ke, "text"]] : []),
        ["Ngày gửi báo cáo", (r) => r.ngay_gui, "text"],
        ...numColsCu.map(([label, get]) => [label, get, "number"]),
        ["Lũy Kế", (r) => r.luy_ke, "number"],
        ["Ước tính truy thu", (r) => tinhUocTinhTruyThu(r), "number"],
        ["Truy thu thanh lý", (r) => r.truy_thu_thanh_ly, "number"],
        ["NV kiểm kê", (r) => r.nv_kiem_ke, "text"],
      ];
      setExportBusy(true);
      try {
        await exportDaKiemExcel({
          period, nhom,
          columns: colsCu.map(([label, , type]) => ({ label, type })),
          rows: displayRows.map((r) => colsCu.map(([, get]) => get(r) ?? null)),
        });
      } catch (e) {
        alert("❌ " + e.message);
      } finally {
        setExportBusy(false);
      }
      return;
    }
    const numCols = nhom === "long_chau"
      ? [["Kiểm kê Non CL", (r) => r.gia_tri_non_cl], ["Cân tồn Non CL", (r) => r.can_ton_non_cl],
         ["Kiểm kê Cắt liều", (r) => r.gia_tri_cat_lieu], ["Cân tồn Cắt liều", (r) => r.can_ton_cat_lieu]]
      : [["Kiểm kê VX", () => ""], ["Kiểm kê VTYT", () => ""], ["Kiểm kê VPKM", () => ""]];
    const cols = [
      ["Vùng", (r) => r.vung, "text"],
      ["Mã shop", (r) => r.ma_shop, "text"],
      ["Tên shop", (r) => r.ten_shop, "text"],
      ["Số ngày gửi trễ", (r) => r.so_ngay_gui_tre || "", "text"],
      ["Ngày kiểm kê", (r) => r.ngay_kiem_ke, "text"],
      ...(isAdmin ? [["Ngày chốt kiểm kê", (r) => r.ngay_chot_kiem_ke, "text"]] : []),
      ...numCols.map(([label, get]) => [label, get, "number"]),
      ["Truy thu thanh lý", (r) => r.truy_thu_thanh_ly, "number"],
      ["Tổng giá trị kiểm kê", (r) => r.tong_gia_tri_kk, "number"],
      ["Lũy Kế", (r) => r.luy_ke, "number"],
      ["Ước tính truy thu", (r) => r.uoc_tinh_truy_thu, "number"],
      ["NV kiểm kê", (r) => r.nv_kiem_ke, "text"],
    ];
    setExportBusy(true);
    try {
      await exportDaKiemExcel({
        period,
        nhom,
        columns: cols.map(([label, , type]) => ({ label, type })),
        rows: displayRows.map((r) => cols.map(([, get]) => get(r) ?? null)),
      });
    } catch (e) {
      alert("❌ " + e.message);
    } finally {
      setExportBusy(false);
    }
  }

  return (
    <Layout crumb="Theo dõi kiểm kê">
      <CanhBaoTreHan onDongY={() => setLoai("dang_kiem")} />
      <div className="page-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1>Theo dõi kiểm kê</h1>
        </div>
      </div>

      {/* Tab chọn Shop được chia hôm nay / Đang kiểm / Đã kiểm (chốt 22/08) —
          ẩn tab role không có quyền (chốt 01/09, Quản lý phân quyền cấp 2) */}
      <div className="month-tabs">
        {can("/theo-doi-kiem-ke::shop_chia_hom_nay") && (
          <div className={`month-tab ${loai === "shop_chia_hom_nay" ? "active" : ""}`} onClick={() => setLoai("shop_chia_hom_nay")}>
            📌 Shop được chia - Chuẩn bị kiểm kê
          </div>
        )}
        {can("/theo-doi-kiem-ke::dang_kiem") && (
          <div className={`month-tab ${loai === "dang_kiem" ? "active" : ""}`} onClick={() => setLoai("dang_kiem")}>
            ⏳ Đang kiểm
          </div>
        )}
        {can("/theo-doi-kiem-ke::da_kiem") && (
          <div className={`month-tab ${loai === "da_kiem" ? "active" : ""}`} onClick={() => setLoai("da_kiem")}>
            ✅ Đã kiểm
          </div>
        )}
      </div>

      {/* Tab "Đã kiểm" — nhóm shop (Long Châu/Vaccine, loại trừ lẫn nhau)
          + chọn kỳ (tháng) đặt CHUNG 1 hàng, ngăn cách bằng dấu gạch đứng
          (chốt 27/08 lần 15 — trước đây tách 2-3 hàng riêng, nhìn rời rạc). */}
      {loai === "da_kiem" && (
        <div className="month-tabs" style={{ alignItems: "center" }}>
          <div className={`month-tab ${nhom === "long_chau" ? "active" : ""}`} onClick={() => setNhom("long_chau")}>
            🏥 Long Châu
          </div>
          <div className={`month-tab ${nhom === "vaccine" ? "active" : ""}`} onClick={() => setNhom("vaccine")}>
            💉 Vaccine
          </div>
          {periods.length > 0 && (
            <>
              <span style={{ width: 1, alignSelf: "stretch", background: "var(--border)", margin: "0 2px" }} />
              {periods.map((p) => (
                <div key={p} className={`month-tab ${p === period ? "active" : ""}`} onClick={() => setPeriod(p)}>
                  🗓️ {p}
                </div>
              ))}
            </>
          )}
        </div>
      )}

      {!isLlvTab && loai !== "da_kiem" && periods.length > 0 && (
        <div className="month-tabs">
          {periods.map((p) => (
            <div key={p} className={`month-tab ${p === period ? "active" : ""}`} onClick={() => setPeriod(p)}>
              {p}
            </div>
          ))}
        </div>
      )}

      {error && <div className="placeholder-box">Không tải được dữ liệu: {error}</div>}
      {loai === "da_kiem" && !error && periods.length === 0 && (
        <div className="placeholder-box">
          Chưa có shop {nhom === "vaccine" ? "Vaccine" : "Long Châu"} nào được chuyển sang "Đã kiểm".
        </div>
      )}


      {loai === "shop_chia_hom_nay" && shopHomNay && (
        <LlvRowsTable
          title="Shop được chia - Chuẩn bị kiểm kê"
          exportName="Shop được chia - Chuẩn bị kiểm kê"
          data={shopHomNay}
          isAdmin={isAdmin}
          showTicket
          showDoiLich
          canReschedule={canReschedule}
          onOpenReschedule={openReschedule}
          showDsTl
          dsTlData={dsTlData}
          dsTlBusy={dsTlBusy}
          onDownloadDsTl={handleDownloadDsTl}
          emptyText="Chưa có shop nào được chia lịch hôm nay."
        />
      )}

      {loai === "dang_kiem" && dangKiemData && (
        <LlvRowsTable
          title="Shop đang kiểm kê"
          exportName="Shop đang kiểm kê"
          onOpenThanhLyInfo={isAdmin ? () => setThanhLyOpen(true) : undefined}
          data={dangKiemData}
          isAdmin={isAdmin}
          showDoiLich={false}
          showHuy={isAdmin}
          onOpenHuy={openHuy}
          showDsTl
          dsTlData={dsTlData}
          dsTlBusy={dsTlBusy}
          onDownloadDsTl={handleDownloadDsTl}
          vxData={vxData}
          vxBusy={vxBusy}
          onDownloadVx={handleDownloadVx}
          showKetQua
          onOpenKetQua={(r) => { ketQuaSoLieu.current = null; setKetQuaShop({ ...r, tuDangKiem: true }); }}
          showSoNgayKiem
          showNgayChot
          compactDate
          emptyText="Không có shop nào đang trong kỳ kiểm."
        />
      )}

      {thanhLyOpen && <ThanhLyInfoModal onClose={() => setThanhLyOpen(false)} />}

      {ketQuaShop && (
        <Modal
          title={`Kết quả kiểm kê — shop ${ketQuaShop.ma_shop}`}
          subtitle={`${ketQuaShop.ten_shop || ""}${ketQuaShop.ngay_kiem ? ` · Ngày kiểm: ${ketQuaShop.ngay_kiem}` : ""}${ketQuaShop.ksnb ? ` · KSNB: ${ketQuaShop.ksnb}` : ""}`}
          onClose={closeKetQua}
          wide
        >
          <KetQuaImage row={ketQuaShop} onSoLieu={(r) => { ketQuaSoLieu.current = r; }} />
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 14 }}>
            <button className="fbtn" onClick={closeKetQua}>Đóng</button>
          </div>
        </Modal>
      )}

      {rescheduling && (
        <Modal
          title={`Dời lịch — shop ${rescheduling.ma_shop}`}
          subtitle={`${rescheduling.ten_shop || ""}${rescheduling.ngay_kiem ? ` · Ngày kiểm hiện tại: ${rescheduling.ngay_kiem}` : ""}`}
          onClose={() => setRescheduling(null)}
        >
          <div className="field">
            <label className="flabel">Ngày cần kiểm mới</label>
            <input type="date" className="finput" style={{ width: "100%" }}
              value={rescheduleForm.ngay_can_kiem}
              onChange={(e) => setRescheduleForm({ ...rescheduleForm, ngay_can_kiem: e.target.value })} />
          </div>
          <div className="field">
            <label className="flabel">Lý do</label>
            <input className="finput" style={{ width: "100%" }}
              value={rescheduleForm.ly_do}
              onChange={(e) => setRescheduleForm({ ...rescheduleForm, ly_do: e.target.value })} />
          </div>
          <div style={{ fontSize: 11.5, color: "var(--text-600)", marginBottom: 12 }}>
            Sau khi dời, hệ thống sẽ tự động chọn 1 shop thay thế cho bạn (cùng ngày kiểm/hình thức) và hiện luôn ở danh sách trên.
          </div>
          {rescheduleMsg && <div style={{ fontSize: 12.5, marginBottom: 12, color: "var(--danger)" }}>{rescheduleMsg}</div>}
          <div className="llv-modal-actions">
            <button className="login-btn" style={{ width: "auto", padding: "9px 20px" }} disabled={rescheduleBusy} onClick={submitReschedule}>
              {rescheduleBusy ? "Đang lưu..." : "Xác nhận dời"}
            </button>
            <button className="fbtn" onClick={() => setRescheduling(null)}>Hủy</button>
          </div>
        </Modal>
      )}

      {huyRow && (
        <Modal
          title={`Huỷ kiểm kê — shop ${huyRow.ma_shop}`}
          subtitle={`${huyRow.ten_shop || ""}${huyRow.ngay_kiem ? ` · Ngày kiểm hiện tại: ${huyRow.ngay_kiem}` : ""}`}
          onClose={() => setHuyRow(null)}
        >
          <div className="field">
            <label className="flabel">Ngày dời lịch</label>
            <input type="date" className="finput" style={{ width: "100%" }}
              value={huyForm.ngay_can_kiem}
              onChange={(e) => setHuyForm({ ...huyForm, ngay_can_kiem: e.target.value })} />
          </div>
          <div className="field">
            <label className="flabel">Lý do huỷ</label>
            <input className="finput" style={{ width: "100%" }}
              value={huyForm.ly_do}
              onChange={(e) => setHuyForm({ ...huyForm, ly_do: e.target.value })} />
          </div>
          <div style={{ fontSize: 11.5, color: "var(--text-600)", marginBottom: 12 }}>
            Shop sẽ rời khỏi danh sách "Đang kiểm", chuyển về "Chờ chia lịch" với ngày cần kiểm mới là ngày dời lịch nhập ở trên.
          </div>
          {huyMsg && <div style={{ fontSize: 12.5, marginBottom: 12, color: "var(--danger)" }}>{huyMsg}</div>}
          <div className="llv-modal-actions">
            <button className="login-btn" style={{ width: "auto", padding: "9px 20px", background: "var(--danger)" }} disabled={huyBusy} onClick={submitHuy}>
              {huyBusy ? "Đang lưu..." : "Xác nhận huỷ"}
            </button>
            <button className="fbtn" onClick={() => setHuyRow(null)}>Đóng</button>
          </div>
        </Modal>
      )}

      {undoRow && (
        <Modal
          title={`Huỷ "Đã kiểm" — shop ${undoRow.ma_shop}`}
          subtitle={undoRow.ten_shop || ""}
          onClose={() => setUndoRow(null)}
        >
          <div style={{ fontSize: 13, color: "var(--text-900)", marginBottom: 16, lineHeight: 1.6 }}>
            Huỷ thì kỳ kiểm kê này sẽ được đưa lại về trạng thái <strong>"Đang kiểm"</strong> (để xem lại kết quả kiểm kê) — không xoá lịch sử, chỉ gỡ đúng lần "Đã kiểm" này. Bạn có đồng ý không?
          </div>
          <div className="llv-modal-actions">
            <button className="login-btn" style={{ width: "auto", padding: "9px 20px", background: "var(--danger)" }} disabled={undoBusy} onClick={confirmUndoRow}>
              {undoBusy ? "Đang xử lý..." : "Đồng ý"}
            </button>
            <button className="fbtn" disabled={undoBusy} onClick={() => setUndoRow(null)}>Huỷ yêu cầu</button>
          </div>
        </Modal>
      )}

      <style jsx global>{`
        .llv-modal-overlay {
          position: fixed; inset: 0; background: rgba(15, 23, 42, 0.5);
          display: flex; align-items: center; justify-content: center;
          z-index: 100; padding: 20px;
        }
        .llv-modal-card {
          background: var(--card); border-radius: var(--radius);
          width: 100%; max-width: 460px; max-height: 90vh; overflow-y: auto;
          box-shadow: 0 24px 60px rgba(10, 25, 55, 0.35);
        }
        .llv-modal-head {
          padding: 18px 22px; border-bottom: 1px solid var(--border);
          display: flex; justify-content: space-between; align-items: flex-start; gap: 12px;
        }
        .llv-modal-head h3 { font-size: 15px; font-weight: 800; color: var(--navy-900); }
        .llv-modal-subtitle { font-size: 12.5px; color: var(--text-600); margin-top: 4px; }
        .llv-modal-close {
          background: none; border: none; font-size: 15px; cursor: pointer;
          color: var(--text-400); line-height: 1; flex-shrink: 0;
        }
        .llv-modal-close:hover { color: var(--text-900); }
        .llv-modal-body { padding: 20px 22px; }
        .llv-modal-body .field { margin-bottom: 16px; }
        .llv-modal-actions { display: flex; gap: 10px; margin-top: 4px; }
      `}</style>

      {loai === "da_kiem" && period && (
        <div className="card">
          <div className="card-head">
            <h3>Kỳ {period}</h3>
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <span className="note">
                {dkMcf.active ? `${displayRows.length}/${rows.length} shop (đang lọc)` : `${rows.length} shop`}
                {" · bấm tiêu đề cột để sắp xếp"}
              </span>
              {dkMcf.active && <button className="fbtn" onClick={dkMcf.clear}>✕ Bỏ lọc cột</button>}
              <button
                onClick={handleExportDaKiem}
                disabled={exportBusy || displayRows.length === 0}
                style={{ ...syncBtnStyle, padding: "7px 14px", fontSize: 13, opacity: exportBusy || displayRows.length === 0 ? 0.6 : 1 }}
                title="Xuất đúng dữ liệu đang hiển thị (đã lọc + sắp xếp) ra file Excel"
              >
                {exportBusy ? "Đang xuất..." : "📊 Xuất Excel"}
              </button>
            </div>
          </div>
          <div className="card-body">
            {!daKiemCu && nhom === "long_chau" && t12Da && !t12Da.co_thang && (
              <div style={{ marginBottom: 8, fontSize: 12.5, color: "var(--danger)" }}>
                Chưa có data "Tải lên kết quả kiểm kê Ver T12" cho kỳ {period} — các cột số để trống.
              </div>
            )}
            <table>
              <thead>
                <tr>
                  {sortTh("Vùng", "vung")}
                  {sortTh("Tên shop", "ten_shop")}
                  {sortTh("Ngày kiểm kê", "ngay_kiem_ke")}
                  {isAdmin && sortTh(["Ngày chốt", "kiểm kê"], "ngay_chot_kiem_ke")}
                  {daKiemCu && sortTh(["Ngày gửi", "báo cáo"], "ngay_gui")}
                  {nhom === "long_chau" ? (
                    <>
                      {sortTh(["Kiểm kê", "Non CL"], "gia_tri_non_cl")}
                      {sortTh(["Cân tồn", "Non CL"], "can_ton_non_cl")}
                      {sortTh(["Kiểm kê", "Cắt liều"], "gia_tri_cat_lieu")}
                      {sortTh(["Cân tồn", "Cắt liều"], "can_ton_cat_lieu")}
                    </>
                  ) : (
                    <>
                      {sortTh("Kiểm kê VX", "kiem_ke_vx")}
                      {sortTh("Kiểm kê VTYT", "kiem_ke_vtyt")}
                      {sortTh("Kiểm kê VPKM", "kiem_ke_vpkm")}
                    </>
                  )}
                  {daKiemCu ? (
                    <>
                      {sortTh("Lũy Kế", "luy_ke")}
                      {sortTh(["Ước tính", "truy thu"], "uoc_tinh_truy_thu")}
                      {sortTh(["Truy thu", "thanh lý"], "truy_thu_thanh_ly")}
                    </>
                  ) : (
                    <>
                      {sortTh(["Truy thu", "thanh lý"], "truy_thu_thanh_ly")}
                      {sortTh(["Tổng giá trị", "kiểm kê"], "tong_gia_tri_kk")}
                      {sortTh("Lũy Kế", "luy_ke")}
                      {sortTh(["Ước tính", "truy thu"], "uoc_tinh_truy_thu")}
                    </>
                  )}
                  {sortTh("NV kiểm kê", "nv_kiem_ke")}
                  {!daKiemCu && nhom === "long_chau" && <th>Kết quả kiểm kê</th>}
                  {isAdmin && <th>Thao tác</th>}
                </tr>
              </thead>
              <tbody>
                {displayRows.map((r) => (
                  <tr key={r.id}>
                    <td style={{ textAlign: "left" }}>{r.vung}</td>
                    <td style={{ textAlign: "left", color: r.so_ngay_gui_tre ? "var(--danger)" : undefined, fontWeight: r.so_ngay_gui_tre ? 700 : undefined }}>
                      {r.ma_shop}{r.ten_shop ? ` - ${r.ten_shop}` : ""}
                      {r.so_ngay_gui_tre ? ` - gửi trễ ${r.so_ngay_gui_tre} ngày` : ""}
                    </td>
                    <td title={r.ngay_kiem_ke || ""}>{fmtNgayThang(r.ngay_kiem_ke)}</td>
                    {isAdmin && <td title={r.ngay_chot_kiem_ke || ""}>{fmtNgayThang(r.ngay_chot_kiem_ke)}</td>}
                    {daKiemCu && <td title={r.ngay_gui || ""}>{fmtNgayThang(r.ngay_gui)}</td>}
                    {daKiemCu ? (
                      <>
                        {nhom === "long_chau" ? (
                          <>
                            <td className="num" style={moneyStyle(r.gia_tri_non_cl)}>{fmtMoney(r.gia_tri_non_cl)}</td>
                            <td className="num" style={moneyStyle(r.can_ton_non_cl)}>{fmtMoney(r.can_ton_non_cl)}</td>
                            <td className="num" style={moneyStyle(r.gia_tri_cat_lieu)}>{fmtMoney(r.gia_tri_cat_lieu)}</td>
                            <td className="num" style={moneyStyle(r.can_ton_cat_lieu)}>{fmtMoney(r.can_ton_cat_lieu)}</td>
                          </>
                        ) : (
                          <>
                            <td className="num" style={moneyStyle(r.kiem_ke_vx)}>{fmtMoney(r.kiem_ke_vx)}</td>
                            <td className="num" style={moneyStyle(r.kiem_ke_vtyt)}>{fmtMoney(r.kiem_ke_vtyt)}</td>
                            <td className="num" style={moneyStyle(r.kiem_ke_vpkm)}>{fmtMoney(r.kiem_ke_vpkm)}</td>
                          </>
                        )}
                        <td className="num" style={moneyStyle(r.luy_ke)}>{fmtMoney(r.luy_ke)}</td>
                        <td className="num" style={moneyStyle(tinhUocTinhTruyThu(r))}>{fmtMoney(tinhUocTinhTruyThu(r))}</td>
                        <td className="num" style={moneyStyle(r.truy_thu_thanh_ly)}>{fmtMoney(r.truy_thu_thanh_ly)}</td>
                      </>
                    ) : (
                      <>
                        {nhom === "long_chau" ? (
                          <>
                            {mc(r.gia_tri_non_cl)}
                            {mc(r.can_ton_non_cl)}
                            {mc(r.gia_tri_cat_lieu)}
                            {mc(r.can_ton_cat_lieu)}
                          </>
                        ) : (
                          <>
                            <td className="num" />
                            <td className="num" />
                            <td className="num" />
                          </>
                        )}
                        {mc(r.truy_thu_thanh_ly)}
                        {mc(r.tong_gia_tri_kk)}
                        {mc(r.luy_ke)}
                        {mc(r.uoc_tinh_truy_thu)}
                      </>
                    )}
                    <td>{r.nv_kiem_ke || "-"}</td>
                    {!daKiemCu && nhom === "long_chau" && (() => {
                      // Chốt 09/12 — cùng rule nút "Kết quả kiểm kê" ở tab Đang kiểm: chưa có ngày chốt / chưa tới 09:00 ngày D+1 thì mờ, không bấm được
                      const kq = ketQuaStatus(r);
                      return (
                        <td style={{ whiteSpace: "nowrap" }}>
                          <button
                            className="fbtn" disabled={!kq.ok} title={kq.title}
                            style={!kq.ok ? { opacity: 0.3, cursor: "not-allowed", background: "#F1F3F6", color: "#9AA3B2", borderColor: "#E1E5EB", filter: "grayscale(1)" } : undefined}
                            onClick={() => setKetQuaShop({ ma_shop: r.ma_shop, ten_shop: r.ten_shop, ngay_kiem: r.ngay_kiem_ke, ngay_chot_kiem_ke: r.ngay_chot_kiem_ke, ket_qua_mo_luc: r.ket_qua_mo_luc, ksnb: r.nv_kiem_ke })}
                          >📊 Kết quả kiểm kê</button>
                        </td>
                      );
                    })()}
                    {isAdmin && (
                      <td>
                        <button
                          className="fbtn"
                          style={{ color: "var(--danger)", borderColor: "var(--danger)" }}
                          onClick={() => setUndoRow(r)}
                          title='Huỷ dòng "Đã kiểm" này, đưa lại về "Đang kiểm" để xem lại kết quả kiểm kê'
                        >
                          Huỷ
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
                {displayRows.length === 0 && (
                  <tr><td colSpan={(daKiemCu ? (nhom === "long_chau" ? 12 : 11) : (nhom === "long_chau" ? 13 : 11)) + (isAdmin ? 2 : 0)} style={{ textAlign: "center", color: "var(--text-400)" }}>
                    {dkMcf.active ? "Không tìm thấy shop nào khớp" : "Không có shop nào trong tháng này"}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Layout>
  );
}

const syncBtnStyle = {
  padding: "9px 16px", borderRadius: 8, border: "none",
  background: "var(--navy-800)", color: "#fff", fontSize: 13.5, fontWeight: 600, cursor: "pointer",
};
