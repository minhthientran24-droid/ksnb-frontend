import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import StaffAlertModal, { hasStaffAlertContent } from "../components/StaffAlertModal";
import Layout from "../components/Layout";
import DongBoScanMe from "../components/DongBoScanMe";
import ColumnMultiFilter from "../components/ColumnMultiFilter";
import {
  getUser, listChuDeJobsV2, createChuDeJobV2, updateChuDeJobV2, deleteChuDeJobV2,
  claimChuDeJobV2, unclaimChuDeJobV2, addChuDeJobV2Supporters, listKsnbForChuDeV2,
  completeChuDeJobV2, updateChuDeJobV2TienDo, downloadChuDeJobV2File, downloadChuDeJobV2ResultFile,
  getChuDeJobV2LinkedCases, adjustChuDeJobV2ToKhongViPham, getChuDeV2StaffOverview,
  bulkUploadChuDeJobsV2, downloadChuDeJobV2BulkUploadTemplate, lookupChuDeShop,
  getChuDeJobV2Months, exportChuDeJobsV2,
  listChuDeTopicsV2, createChuDeTopicV2, deleteChuDeTopicV2, getChuDeTopicV2Stats,
} from "../lib/api";

// "Theo dõi chủ đề" (chốt 03/09) — bản sao pages/theo-doi-chu-de.js
// dùng để thiết kế/thử tính năng mới, KHÔNG đụng dữ liệu thật (API riêng
// /chu-de-jobs-v2, bảng chu_de_jobs_v2 riêng — xem routers/chu_de_jobs_v2.py).
// Menu này CHỈ admin/super_admin xem/dùng được (chặn ở Layout.js theo
// allowed_menus + guard riêng bên dưới) nên KHÔNG cần hệ thống phân quyền
// cấp 2/3 (useAllowedKeys/can) như bản thật — mọi thứ luôn hiện đủ cho
// admin, không có role nào khác cần ẩn/hiện.
//
// Chốt 04/09 — BỎ phân loại "nhom" (Long Châu/Vaccine, 2 nút lọc + chọn
// khi đăng/sửa job + cột "Nhóm" trong file mẫu/bảng/export) từng thêm ở
// chốt 03/09 — giờ view chung tất cả chủ đề, y hệt bản thật.
const ADMIN_ROLES = ["admin", "super_admin"];

// Chủ đề "Giao hàng COD chưa hoàn tất" có tổng giá trị trong nội dung > 10.000.000 đ -> chữ nội dung hiện màu đỏ (chốt 29/10)
const COD_LOAI_VI_PHAM = "Giao hàng COD chưa hoàn tất";
const COD_NGUONG_DO = 10000000;
function codGiaTriCao(job) {
  if (job.loai_vi_pham !== COD_LOAI_VI_PHAM) return false;
  const m = String(job.noi_dung_vi_pham || "").match(/tổng giá trị là\s*([\d.,]+)\s*đ/i);
  return !!m && Number(m[1].replace(/[.,]/g, "")) > COD_NGUONG_DO;
}

const emptyForm = { ten_chu_de: "", loai_vi_pham: "", vung: "", ma_shop: "", ten_shop: "", noi_dung_vi_pham: "" };

function currentMonthStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

// Sắp xếp danh sách "Tên chủ đề" A→Z (chốt 06/09, đúng thứ tự chữ cái
// tiếng Việt qua localeCompare("vi")) — RIÊNG tên "Khác" luôn đẩy xuống
// CUỐI CÙNG bất kể thứ tự chữ cái. Dùng chung cho cả màn "Quản lý chủ đề"
// lẫn dropdown "Tên chủ đề" ở form "Thêm chủ đề mới" (cả 2 đều lấy từ
// cùng state `topics`, sort 1 lần lúc tải là đủ cho cả 2 nơi).
function sortTopics(topics) {
  return [...topics].sort((a, b) => {
    const aKhac = a.ten_chu_de.trim() === "Khác";
    const bKhac = b.ten_chu_de.trim() === "Khác";
    if (aKhac && !bKhac) return 1;
    if (!aKhac && bKhac) return -1;
    return a.ten_chu_de.localeCompare(b.ten_chu_de, "vi");
  });
}

// Mặc định chọn tháng hiện tại (chốt 06/09) — nhưng danh sách `months` chỉ
// liệt kê tháng nào ĐÃ có job, nên tháng hiện tại (chưa có job) sẽ không
// nằm trong đó — nếu không tự thêm option riêng, <select> hiện sai (rơi về
// option đầu tiên "Tất cả các tháng" dù state vẫn đúng), gây hiểu nhầm.
function MonthSelect({ thang, setThang, months }) {
  const hasCurrent = thang && months.includes(thang);
  return (
    <select className="month-select" value={thang} onChange={(e) => setThang(e.target.value)}>
      <option value="">Tất cả các tháng</option>
      {thang && !hasCurrent && <option value={thang}>{thang}</option>}
      {months.map((m) => <option key={m} value={m}>{m}</option>)}
    </select>
  );
}

function fmtDateTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("vi-VN");
}

function soNgayXuLy(ngayBatDauCheck) {
  if (!ngayBatDauCheck) return null;
  const ms = Date.now() - new Date(ngayBatDauCheck).getTime();
  return Math.max(0, Math.floor(ms / 86400000));
}

// Bỏ dấu tiếng Việt (chốt 29/09, khớp bản gốc theo-doi-chu-de.js) — dùng
// cho ô tìm kiếm: gõ không dấu vẫn tìm khớp được chữ có dấu (và ngược
// lại), không phân biệt hoa/thường.
function stripDiacritics(s) {
  return String(s == null ? "" : s).toLowerCase()
    .normalize("NFD").replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .replace(/đ/g, "d");
}

const VI_PHAM_OPTIONS = ["Không vi phạm", "Có vi phạm"];

// Lọc theo cột (chốt 27/10) — mỗi cột 1 nút lọc tick nhiều giá trị (giống ô "Tất cả loại yêu cầu" của Xuất Khác - Nhập Khác EHO).
// get = giá trị hiển thị của cột (lọc theo đúng chữ đang thấy trên bảng); rank = giá trị để sắp xếp danh sách trong nút lọc;
// desc = sắp từ lớn/mới đến nhỏ/cũ (cột ngày, số).
const fmtDay = (iso) => (iso ? new Date(iso).toLocaleDateString("vi-VN") : "-");
const COL_FILTERS = [
  { key: "ma_phieu", get: (j) => j.ma_phieu || "-", width: 90, desc: true },
  { key: "upload_date", get: (j) => j.upload_date || "-", rank: (j) => j.upload_date || "", width: 110, desc: true },
  { key: "loai_vi_pham", get: (j) => j.loai_vi_pham || "-", width: 150 },
  { key: "vung", get: (j) => j.vung || "-", width: 110 },
  { key: "ma_shop", get: (j) => ([j.ma_shop, j.ten_shop].filter(Boolean).join(" - ") || "-"), width: 160, menu: 380 },
  { key: "noi_dung_vi_pham", get: (j) => (j.noi_dung_vi_pham || "-").replace(/\s+/g, " ").trim(), width: 170, menu: 460 },
  { key: "nhan_vien_phu_trach", get: (j) => j.nhan_vien_phu_trach || "-", width: 130 },
  { key: "ngay_bat_dau_check", get: (j) => fmtDay(j.ngay_bat_dau_check), rank: (j) => (j.ngay_bat_dau_check ? new Date(j.ngay_bat_dau_check).getTime() : -1), width: 110, desc: true },
  { key: "so_ngay_xu_ly", get: (j) => { const n = soNgayXuLy(j.ngay_bat_dau_check); return n === null ? "-" : `${n} ngày`; }, rank: (j) => soNgayXuLy(j.ngay_bat_dau_check) ?? -1, width: 100, desc: true },
  { key: "ket_qua_vi_pham", get: (j) => j.ket_qua_vi_pham || "-", width: 110 },
  { key: "nguoi_upload", get: (j) => j.nguoi_upload || "-", width: 120 },
];

function useSort(defaultKey = null, defaultDir = "asc") {
  const [state, setState] = useState({ key: defaultKey, dir: defaultDir });
  function onSort(key) {
    setState((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: "asc" }));
  }
  return { state, onSort };
}

function applySort(rows, sortState, getters) {
  if (!sortState?.key) return rows;
  const getter = getters[sortState.key] || ((r) => r[sortState.key]);
  const sorted = [...rows].sort((a, b) => {
    const av = getter(a);
    const bv = getter(b);
    const bothNum = typeof av === "number" && typeof bv === "number";
    const cmp = bothNum ? av - bv : String(av ?? "").localeCompare(String(bv ?? ""), "vi");
    return sortState.dir === "asc" ? cmp : -cmp;
  });
  return sorted;
}

function SortTh({ label, sortKey, sortState, onSort, align, filter }) {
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

// ---------- Popup: Nhận Task ----------
function ClaimJobModal({ job, meId, onDone, onCancel }) {
  const [step, setStep] = useState("confirm");
  const [ksnbList, setKsnbList] = useState([]);
  const [loadingList, setLoadingList] = useState(false);
  const [selected, setSelected] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function openPickSupporters() {
    setStep("pick-supporters");
    setError("");
    if (ksnbList.length === 0) {
      setLoadingList(true);
      listKsnbForChuDeV2()
        .then((list) => setKsnbList(list.filter((u) => u.id !== meId)))
        .catch((err) => setError(err.message || "Không tải được danh sách KSNB"))
        .finally(() => setLoadingList(false));
    }
  }

  function toggle(id) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function submit(supporterIds) {
    setSaving(true);
    setError("");
    try {
      await claimChuDeJobV2(job.id, supporterIds);
      onDone();
    } catch (err) {
      setError(err.message || "Nhận task thất bại");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={overlayStyle} onClick={onCancel}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        {step === "confirm" && (
          <>
            <h3 style={{ marginBottom: 4 }}>Nhận Task</h3>
            <p style={{ fontSize: 13, color: "var(--text-600)", marginBottom: 18 }}>
              Xác nhận nhận xử lý task <strong>"{job.ten_chu_de}"</strong>
              {job.ten_shop ? ` — shop ${job.ten_shop}` : ""}?
            </p>
            {error && <div style={{ fontSize: 12.5, color: "var(--danger)", marginBottom: 14 }}>{error}</div>}
            <div style={{ display: "flex", flexDirection: "column", gap: 10, alignItems: "flex-start" }}>
              <button disabled={saving} className="login-btn" style={{ width: "auto", padding: "9px 22px", margin: 0 }} onClick={() => submit([])}>
                {saving ? "Đang nhận..." : "Xác nhận Nhận Task"}
              </button>
              <button type="button" disabled={saving} className="upload-btn" onClick={openPickSupporters}>
                Nhận + thêm người hỗ trợ
              </button>
              <button type="button" onClick={onCancel} style={deleteBtnStyle}>Hủy</button>
            </div>
          </>
        )}
        {step === "pick-supporters" && (
          <>
            <h3 style={{ marginBottom: 4 }}>Chọn người hỗ trợ</h3>
            <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 14 }}>
              Task <strong>"{job.ten_chu_de}"</strong> — chọn 1 hoặc nhiều KSNB cùng hỗ trợ xử lý (anh/chị vẫn là người phụ trách chính).
            </p>
            <div style={{ maxHeight: 300, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 8, padding: "4px 2px", marginBottom: 14 }}>
              {loadingList && <div style={{ fontSize: 12.5, color: "var(--text-400)", padding: 10 }}>Đang tải danh sách...</div>}
              {!loadingList && ksnbList.length === 0 && (
                <div style={{ fontSize: 12.5, color: "var(--text-400)", padding: 10 }}>Không có KSNB nào khác trong hệ thống</div>
              )}
              {ksnbList.map((u) => (
                <label key={u.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", fontSize: 13, cursor: "pointer" }}>
                  <input type="checkbox" checked={selected.has(u.id)} onChange={() => toggle(u.id)} />
                  {u.full_name}
                </label>
              ))}
            </div>
            {error && <div style={{ fontSize: 12.5, color: "var(--danger)", marginBottom: 14 }}>{error}</div>}
            <div style={{ display: "flex", gap: 10 }}>
              <button disabled={saving} className="login-btn" style={{ width: "auto", padding: "9px 22px", margin: 0 }} onClick={() => submit([...selected])}>
                {saving ? "Đang nhận..." : `Xác nhận (${selected.size} người hỗ trợ)`}
              </button>
              <button type="button" onClick={() => setStep("confirm")} style={deleteBtnStyle}>Quay lại</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ---------- Popup: Thêm người hỗ trợ cho job ĐÃ nhận ----------
function AddSupportersModal({ job, onDone, onCancel }) {
  const [ksnbList, setKsnbList] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selected, setSelected] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const excluded = new Set([job.claimed_by_user_id, ...(job.supporters || []).map((s) => s.user_id)]);
    listKsnbForChuDeV2()
      .then((list) => setKsnbList(list.filter((u) => !excluded.has(u.id))))
      .catch((err) => setError(err.message || "Không tải được danh sách KSNB"))
      .finally(() => setLoadingList(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id]);

  function toggle(id) {
    setSelected((s) => {
      const next = new Set(s);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function submit() {
    setSaving(true);
    setError("");
    try {
      await addChuDeJobV2Supporters(job.id, [...selected]);
      onDone();
    } catch (err) {
      setError(err.message || "Thêm người hỗ trợ thất bại");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={overlayStyle} onClick={onCancel}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginBottom: 4 }}>Thêm người hỗ trợ</h3>
        <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 14 }}>
          Task <strong>"{job.ten_chu_de}"</strong> — chọn thêm 1 hoặc nhiều KSNB cùng hỗ trợ xử lý.
        </p>
        <div style={{ maxHeight: 300, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 8, padding: "4px 2px", marginBottom: 14 }}>
          {loadingList && <div style={{ fontSize: 12.5, color: "var(--text-400)", padding: 10 }}>Đang tải danh sách...</div>}
          {!loadingList && ksnbList.length === 0 && (
            <div style={{ fontSize: 12.5, color: "var(--text-400)", padding: 10 }}>Không còn KSNB nào khác để thêm</div>
          )}
          {ksnbList.map((u) => (
            <label key={u.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 10px", fontSize: 13, cursor: "pointer" }}>
              <input type="checkbox" checked={selected.has(u.id)} onChange={() => toggle(u.id)} />
              {u.full_name}
            </label>
          ))}
        </div>
        {error && <div style={{ fontSize: 12.5, color: "var(--danger)", marginBottom: 14 }}>{error}</div>}
        <div style={{ display: "flex", gap: 10 }}>
          <button disabled={saving || selected.size === 0} className="login-btn" style={{ width: "auto", padding: "9px 22px", margin: 0 }} onClick={submit}>
            {saving ? "Đang lưu..." : `Xác nhận (${selected.size} người)`}
          </button>
          <button type="button" onClick={onCancel} style={deleteBtnStyle}>Hủy</button>
        </div>
      </div>
    </div>
  );
}

// ---------- Popup: đánh dấu Hoàn tất — chỉ chọn Có/Không vi phạm, KHÔNG
// có nút chọn file kết quả (chốt 06/09 lần 3 — bỏ hẳn phần file, khác bản
// thật). Chọn "Có vi phạm" rồi bấm "Xác nhận hoàn tất": KHÔNG hoàn tất
// job ngay ở đây — chuyển thẳng sang "Ghi nhận case vi phạm" (điền
// sẵn Tên chủ đề/Loại vi phạm/Mã shop/Tên Shop/Vùng/Nhân Viên Vi phạm
// theo đúng job, CHO PHÉP sửa lại trước khi lưu — không fix cứng), job
// chỉ thật sự chuyển "Hoàn tất" sau khi lưu case xong bên đó (xem
// ghi-nhan-case-v2.js — đọc query "jobId"). Chọn "Không vi phạm" thì hoàn
// tất ngay tại đây như cũ. NGOẠI LỆ thứ 2 (sau combo box Tên chủ đề) hai
// menu Ver2 này chủ động liên kết với nhau, theo đúng yêu cầu. ----------
// ---------- Popup xác nhận đổi "Có vi phạm" -> "Không vi phạm" (chốt 14/10) — chỉ admin.
// Liệt kê các phiếu vi phạm (Ghi nhận case Ver2) liên kết với task qua Mã phiếu sẽ bị
// XOÁ, bấm "Xóa phiếu & cập nhật" mới thật sự đổi. ----------
function AdjustToKoViPhamModal({ job, onDone, onCancel }) {
  const [info, setInfo] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getChuDeJobV2LinkedCases(job.id).then(setInfo).catch((err) => setLoadError(err.message || "Không tải được danh sách phiếu"));
  }, [job.id]);

  async function handleConfirm() {
    setSaving(true);
    setError("");
    try {
      await adjustChuDeJobV2ToKhongViPham(job.id);
      onDone();
    } catch (err) {
      setError(err.message || "Cập nhật thất bại");
    } finally {
      setSaving(false);
    }
  }

  const cases = info?.cases || [];
  return (
    <div style={overlayStyle} onClick={onCancel}>
      <div style={{ ...modalStyle, border: "2px solid #D6362F" }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginBottom: 4, color: "#D6362F" }}>Đổi thành "Không vi phạm"</h3>
        <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 14 }}>
          {job.ma_phieu && <strong>Mã phiếu {job.ma_phieu} · </strong>}{job.ten_chu_de}
        </p>
        {loadError && <div style={{ fontSize: 12.5, color: "var(--danger)", marginBottom: 14 }}>{loadError}</div>}
        {!info && !loadError && <div style={{ fontSize: 12.5, color: "var(--text-400)", marginBottom: 14 }}>Đang kiểm tra phiếu vi phạm liên kết...</div>}
        {info && (
          <>
            {cases.length > 0 ? (
              <>
                <p style={{ fontSize: 13, color: "#D6362F", lineHeight: 1.6, marginBottom: 8 }}>
                  Khi cập nhật, {cases.length === 1 ? "phiếu thông tin vi phạm" : `${cases.length} phiếu thông tin vi phạm`} đã ghi nhận
                  trước đó cho task này sẽ bị <strong>XÓA</strong> (không thể hoàn tác):
                </p>
                <ul style={{ fontSize: 12.5, margin: "0 0 14px 18px", color: "var(--text-900)", lineHeight: 1.7 }}>
                  {cases.map((c) => (
                    <li key={c.id}>
                      Phiếu <strong>{c.ma_phieu}</strong> — {[c.ma_shop, c.ten_shop].filter(Boolean).join(" - ") || "(không có shop)"}
                      {c.nhan_vien_vi_pham ? ` · NV: ${c.nhan_vien_vi_pham}` : ""}
                      {c.gia_tri_vi_pham !== null && c.gia_tri_vi_pham !== undefined ? ` · Giá trị: ${Math.round(c.gia_tri_vi_pham).toLocaleString("vi-VN")}` : ""}
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p style={{ fontSize: 13, color: "var(--text-600)", lineHeight: 1.6, marginBottom: 14 }}>
                {job.ma_phieu
                  ? "Task này chưa có phiếu vi phạm nào liên kết (không có phiếu nào bị xóa)."
                  : "Task này đăng trước khi có Mã phiếu nên hệ thống không liên kết được với phiếu vi phạm nào (không có phiếu nào bị xóa) — nếu đã ghi nhận case cho task này, anh/chị tự vào Ghi nhận case vi phạm xóa tay."}
              </p>
            )}
          </>
        )}
        {error && <div style={{ fontSize: 12.5, color: "var(--danger)", marginBottom: 14 }}>{error}</div>}
        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="button" disabled={saving || !info} onClick={handleConfirm}
            className="login-btn" style={{ width: "auto", padding: "9px 22px", background: "#D6362F" }}
          >
            {saving ? "Đang cập nhật..." : cases.length > 0 ? "Xóa phiếu & cập nhật" : "Cập nhật"}
          </button>
          <button type="button" onClick={onCancel} style={{ ...deleteBtnStyle, padding: "9px 18px" }}>Hủy</button>
        </div>
      </div>
    </div>
  );
}

// Popup cập nhật TIẾN ĐỘ task đang xử lý (chốt 10/11) — hiện ở ô "Kết quả" của bảng.
function TienDoModal({ job, onDone, onCancel }) {
  const [text, setText] = useState(job.tien_do || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await updateChuDeJobV2TienDo(job.id, text);
      onDone();
    } catch (err) {
      setError(err.message || "Cập nhật thất bại");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={overlayStyle} onClick={onCancel}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginBottom: 4 }}>Cập nhật tiến độ</h3>
        <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 16 }}>
          {job.ma_phieu && <strong>Mã phiếu {job.ma_phieu} · </strong>}{job.ten_chu_de}
        </p>
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>Tiến độ xử lý</label>
            <textarea
              autoFocus value={text} onChange={(e) => setText(e.target.value)} maxLength={2000}
              rows={5} style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }}
              placeholder="VD: Đã gửi yêu cầu giải trình cho shop, chờ phản hồi..."
            />
            <div style={{ fontSize: 11.5, color: "var(--text-400)", marginTop: 4 }}>Để trống rồi lưu = xoá tiến độ.</div>
          </div>
          {error && <div style={{ fontSize: 12.5, color: "var(--danger)", marginBottom: 14 }}>{error}</div>}
          <div style={{ display: "flex", gap: 10 }}>
            <button type="submit" disabled={saving} className="login-btn" style={{ width: "auto", padding: "9px 22px" }}>
              {saving ? "Đang lưu..." : "Lưu tiến độ"}
            </button>
            <button type="button" onClick={onCancel} style={{ ...deleteBtnStyle, padding: "9px 18px" }}>Hủy</button>
          </div>
        </form>
      </div>
    </div>
  );
}

function CompleteJobModal({ job, onDone, onCancel }) {
  const router = useRouter();
  const [ketQua, setKetQua] = useState("Không vi phạm");
  // Chốt 23/09 — cho nhập Ghi chú khi hoàn tất case "Không vi phạm" (khớp
  // bản gốc theo-doi-chu-de.js — "Có vi phạm" đã có mô tả chi tiết riêng
  // ở ghi-nhan-case-v2.js nên không cần thêm Ghi chú ở đây).
  const [ghiChu, setGhiChu] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    if (ketQua === "Có vi phạm") {
      const params = new URLSearchParams({
        jobId: String(job.id),
        chu_de_vi_pham: job.ten_chu_de || "",
        loai_vi_pham: job.loai_vi_pham || "",
        ma_shop: job.ma_shop || "",
        ten_shop: job.ten_shop || "",
        vung: job.vung || "",
        // NV vi phạm KHÔNG điền sẵn: "Nhân viên phụ trách" (NV Check) là người KSNB nhận job, không phải nhân viên vi phạm (sửa 08/11)
        ma_phieu: job.ma_phieu || "",
      });
      router.push(`/ghi-nhan-case-v2?${params.toString()}`);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await completeChuDeJobV2(job.id, { ket_qua_vi_pham: ketQua, ghi_chu: ghiChu });
      onDone();
    } catch (err) {
      setError(err.message || "Cập nhật thất bại");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={overlayStyle} onClick={onCancel}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginBottom: 4 }}>Cập nhật kết quả xử lý</h3>
        <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 16 }}>
          {job.ma_phieu && <strong>Mã phiếu {job.ma_phieu} · </strong>}{job.ten_chu_de}
        </p>
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>Kết quả xử lý *</label>
            <div style={{ display: "flex", gap: 18 }}>
              {VI_PHAM_OPTIONS.map((opt) => (
                <label key={opt} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, cursor: "pointer" }}>
                  <input type="radio" name="ket_qua_vi_pham" checked={ketQua === opt} onChange={() => setKetQua(opt)} />
                  {opt}
                </label>
              ))}
            </div>
          </div>

          {ketQua === "Không vi phạm" && (
            <div style={{ marginBottom: 16 }}>
              <label style={labelStyle}>Ghi chú (tuỳ chọn)</label>
              <textarea
                value={ghiChu} onChange={(e) => setGhiChu(e.target.value)}
                rows={3} style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }}
                placeholder="Ghi chú thêm cho task này (nếu có)..."
              />
            </div>
          )}

          {error && <div style={{ fontSize: 12.5, color: "var(--danger)", marginBottom: 14 }}>{error}</div>}
          <div style={{ display: "flex", gap: 10 }}>
            <button type="submit" disabled={saving} className="login-btn" style={{ width: "auto", padding: "9px 22px" }}>
              {saving ? "Đang lưu..." : "Xác nhận hoàn tất"}
            </button>
            <button type="button" onClick={onCancel} style={{ ...deleteBtnStyle, padding: "9px 18px" }}>Hủy</button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ---------- Popup "Chọn Tên chủ đề" (chốt 06/09) — liệt kê mọi tên trong
// combo box kèm số case theo 3 tình trạng, tháng chọn ở góc trên-phải
// (mặc định tháng hiện tại, dùng CHUNG state `thang` với bảng chính nên
// đổi tháng ở đây lọc luôn bảng chính). Bấm 1 dòng để lọc theo đúng tên đó,
// bấm "Tất cả chủ đề" để bỏ lọc. ----------
function TopicPickerModal({ stats, loading, thang, setThang, months, selectedTopic, onSelect, onClose }) {
  // Chốt 06/09 — sort A-Z (rule sortTopics, "Khác" luôn cuối) + ẩn hẳn
  // chủ đề có tổng số case = 0 trong đúng tháng đang xem (không phải xóa
  // khỏi combo box, chỉ không hiện ở popup này cho gọn).
  const visibleStats = sortTopics(stats.filter((s) => s.total > 0));
  const grandTotal = stats.reduce(
    (acc, s) => ({
      "Khiếu nại": acc["Khiếu nại"] + (s["Khiếu nại"] || 0),
      "Chưa nhận": acc["Chưa nhận"] + s["Chưa nhận"],
      "Đang xử lý": acc["Đang xử lý"] + s["Đang xử lý"],
      "Hoàn tất": acc["Hoàn tất"] + s["Hoàn tất"],
      total: acc.total + s.total,
    }),
    { "Khiếu nại": 0, "Chưa nhận": 0, "Đang xử lý": 0, "Hoàn tất": 0, total: 0 }
  );

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={{ ...modalStyle, width: 806 }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, gap: 10, flexWrap: "wrap" }}>
          <h3 style={{ margin: 0 }}>Chọn Tên chủ đề</h3>
          <MonthSelect thang={thang} setThang={setThang} months={months} />
        </div>

        {loading ? (
          <div style={{ fontSize: 13, color: "var(--text-400)", padding: "20px 0", textAlign: "center" }}>Đang tải thống kê...</div>
        ) : (
          <div style={{ maxHeight: 420, overflowY: "auto" }}>
            <table style={{ fontSize: 12.5, width: "100%" }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>Tên chủ đề</th>
                  <th>Khiếu nại</th>
                  <th>Chưa nhận</th>
                  <th>Đang xử lý</th>
                  <th>Hoàn tất</th>
                  <th>Tổng</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  className="click-select-row"
                  onClick={() => onSelect("")}
                  style={{ fontWeight: 700, background: !selectedTopic ? "#E8EFFC" : undefined }}
                >
                  <td style={{ textAlign: "left" }}>Tất cả chủ đề</td>
                  <td>{grandTotal["Khiếu nại"]}</td>
                  <td>{grandTotal["Chưa nhận"]}</td>
                  <td>{grandTotal["Đang xử lý"]}</td>
                  <td>{grandTotal["Hoàn tất"]}</td>
                  <td>{grandTotal.total}</td>
                </tr>
                {visibleStats.map((s) => (
                  <tr
                    key={s.ten_chu_de}
                    className="click-select-row"
                    onClick={() => onSelect(s.ten_chu_de)}
                    style={{ background: selectedTopic === s.ten_chu_de ? "#E8EFFC" : undefined }}
                  >
                    <td style={{ textAlign: "left" }}>{s.ten_chu_de}</td>
                    <td>{s["Khiếu nại"] || 0}</td>
                    <td>{s["Chưa nhận"]}</td>
                    <td>{s["Đang xử lý"]}</td>
                    <td>{s["Hoàn tất"]}</td>
                    <td style={{ fontWeight: 700 }}>{s.total}</td>
                  </tr>
                ))}
                {visibleStats.length === 0 && (
                  <tr>
                    <td colSpan={6} style={{ textAlign: "center", color: "var(--text-400)", padding: 16 }}>
                      {stats.length === 0 ? "Chưa có Tên chủ đề nào trong danh sách." : "Chưa có chủ đề nào có case trong tháng này."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        <div style={{ marginTop: 16, textAlign: "right" }}>
          <button onClick={onClose} style={deleteBtnStyle}>Đóng</button>
        </div>
      </div>
    </div>
  );
}

// ---------- Popup "Quản lý chủ đề" (chốt 06/09) — CHỈ super_admin gọi
// được (nút mở popup này cũng chỉ super_admin thấy, xem BulkUploadCard) —
// thêm/xóa tên trong combo box "Tên chủ đề". Xóa 1 tên KHÔNG ảnh hưởng job
// cũ đã dùng tên đó, chỉ không còn chọn được cho job mới. ----------
function TopicManagementModal({ topics, onClose, onChanged }) {
  const [newName, setNewName] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  async function handleAdd(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    setBusy(true);
    setMsg("");
    try {
      await createChuDeTopicV2(newName.trim());
      setNewName("");
      onChanged();
    } catch (err) {
      setMsg("" + (err.message || "Thêm thất bại"));
    } finally {
      setBusy(false);
    }
  }

  async function handleDelete(topic) {
    if (!confirm(`Xóa tên chủ đề "${topic.ten_chu_de}" khỏi danh sách? (Job cũ đã dùng tên này không bị ảnh hưởng)`)) return;
    setBusy(true);
    setMsg("");
    try {
      await deleteChuDeTopicV2(topic.id);
      onChanged();
    } catch (err) {
      setMsg("" + (err.message || "Xóa thất bại"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={overlayStyle} onClick={onClose}>
      <div style={modalStyle} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ marginBottom: 4 }}>Quản lý chủ đề</h3>
        <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 14 }}>
          Danh sách "Tên chủ đề" cho phép chọn khi đăng/sửa chủ đề hoặc upload Excel — chỉ super_admin sửa được.
        </p>
        <form onSubmit={handleAdd} style={{ display: "flex", gap: 8, marginBottom: 14 }}>
          <input
            style={{ ...inputStyle, flex: 1 }} placeholder="Nhập tên chủ đề mới..."
            value={newName} onChange={(e) => setNewName(e.target.value)} disabled={busy}
          />
          <button type="submit" className="login-btn" style={{ width: "auto", padding: "9px 18px", margin: 0 }} disabled={busy || !newName.trim()}>
            + Thêm
          </button>
        </form>
        {msg && <div style={{ fontSize: 12.5, color: "var(--danger)", marginBottom: 10 }}>{msg}</div>}
        <div style={{ maxHeight: 320, overflowY: "auto", border: "1px solid var(--border)", borderRadius: 8 }}>
          {topics.length === 0 && (
            <div style={{ fontSize: 12.5, color: "var(--text-400)", padding: 14, textAlign: "center" }}>Chưa có tên chủ đề nào.</div>
          )}
          {topics.map((t) => (
            <div key={t.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 12px", borderBottom: "1px solid var(--border)", fontSize: 13 }}>
              <span>{t.ten_chu_de}</span>
              <button onClick={() => handleDelete(t)} disabled={busy} style={deleteBtnStyle}>Xóa</button>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 16, textAlign: "right" }}>
          <button onClick={onClose} style={deleteBtnStyle}>Đóng</button>
        </div>
      </div>
    </div>
  );
}

// ---------- Form đăng / sửa job ----------
function JobFormCard({ editingJob, onDone, onCancel, topics }) {
  const [form, setForm] = useState(editingJob ? { ...emptyForm, ...editingJob } : emptyForm);
  const [file, setFile] = useState(null);
  const fileInputRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [looking, setLooking] = useState(false);
  const [lookupMsg, setLookupMsg] = useState("");

  async function handleLookup(query) {
    const q = (query || "").trim();
    if (!q) return;
    setLooking(true);
    setLookupMsg("");
    try {
      const res = await lookupChuDeShop(q);
      if (res.found) {
        setForm((f) => ({ ...f, ma_shop: res.ma_shop || "", ten_shop: res.ten_shop || "", vung: res.vung || f.vung }));
        setLookupMsg("Đã tìm thấy shop, tự điền Tên Shop/Vùng.");
      } else {
        setLookupMsg("Không khớp shop nào trong hệ thống — có thể tự nhập tay Tên Shop.");
      }
    } catch (err) {
      setLookupMsg("" + err.message);
    } finally {
      setLooking(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.ten_chu_de.trim()) {
      setError("Cần chọn Tên chủ đề");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (editingJob) {
        await updateChuDeJobV2(editingJob.id, { ...form, file });
      } else {
        await createChuDeJobV2({ ...form, file });
      }
      onDone();
    } catch (err) {
      setError(err.message || "Lưu thất bại");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={overlayStyle} onClick={onCancel}>
      <div style={{ ...modalStyle, width: 640, maxHeight: "90vh", overflowY: "auto" }} onClick={(e) => e.stopPropagation()}>
      <div className="card-head" style={{ marginBottom: 4 }}>
        <h3>{editingJob ? `Sửa task: ${editingJob.ten_chu_de}` : "Thêm chủ đề mới"}</h3>
      </div>
      <form onSubmit={handleSubmit} className="form-grid-2" style={{ paddingTop: 12 }}>
        {(looking || lookupMsg) && (
          <div style={{ gridColumn: "1 / -1", fontSize: 11.5, color: looking ? "var(--text-400)" : undefined }}>
            {looking ? "Đang tra cứu..." : lookupMsg}
          </div>
        )}
        <div>
          <label style={labelStyle}>Tên chủ đề *</label>
          <select style={inputStyle} value={form.ten_chu_de} onChange={(e) => setForm({ ...form, ten_chu_de: e.target.value })}>
            <option value="">— Chọn tên chủ đề —</option>
            {topics.map((t) => <option key={t} value={t}>{t}</option>)}
            {/* Job đang sửa dùng tên đã bị xóa khỏi combo box — vẫn hiện thêm
                để không vô tình đổi mất tên cũ khi lưu (chỉ xảy ra lúc Sửa). */}
            {editingJob && form.ten_chu_de && !topics.includes(form.ten_chu_de) && (
              <option value={form.ten_chu_de}>{form.ten_chu_de} (đã bị xóa khỏi danh sách)</option>
            )}
          </select>
          {topics.length === 0 && (
            <div style={{ fontSize: 11, color: "var(--danger)", marginTop: 4 }}>
              Chưa có tên chủ đề nào — nhờ super_admin vào &quot;Quản lý chủ đề&quot; thêm trước.
            </div>
          )}
        </div>
        <div>
          <label style={labelStyle}>Loại Vi phạm</label>
          <input style={inputStyle} value={form.loai_vi_pham} onChange={(e) => setForm({ ...form, loai_vi_pham: e.target.value })} />
        </div>
        <div>
          <label style={labelStyle}>Mã shop</label>
          <input
            style={inputStyle} value={form.ma_shop}
            onChange={(e) => setForm({ ...form, ma_shop: e.target.value })}
            onBlur={(e) => handleLookup(e.target.value)}
            placeholder="Gõ mã shop rồi bấm Tab..."
          />
        </div>
        <div>
          <label style={labelStyle}>Vùng</label>
          <input style={inputStyle} value={form.vung} onChange={(e) => setForm({ ...form, vung: e.target.value })} />
        </div>
        <div>
          <label style={labelStyle}>Tên Shop</label>
          <input style={inputStyle} value={form.ten_shop} onChange={(e) => setForm({ ...form, ten_shop: e.target.value })} />
        </div>
        <div>
          <label style={labelStyle}>File data check (tuỳ chọn)</label>
          <input
            ref={fileInputRef} type="file" style={{ display: "none" }}
            onChange={(e) => setFile(e.target.files?.[0] || null)}
          />
          <button type="button" className="upload-btn" onClick={() => fileInputRef.current?.click()}>
            {file ? "Đổi file khác" : editingJob?.has_data_file ? "Thay file mới" : "Chọn file"}
          </button>
          <span style={{ fontSize: 11, color: "var(--text-400)", marginLeft: 10 }}>
            {file ? file.name : editingJob?.data_file_name || "Chưa có file"}
          </span>
        </div>
        <div style={{ gridColumn: "1 / -1" }}>
          <label style={labelStyle}>Nội dung vi phạm</label>
          <textarea
            style={{ ...inputStyle, minHeight: 70, resize: "vertical", fontFamily: "inherit" }}
            value={form.noi_dung_vi_pham}
            onChange={(e) => setForm({ ...form, noi_dung_vi_pham: e.target.value })}
          />
        </div>

        {error && <div style={{ gridColumn: "1 / -1", fontSize: 12.5, color: "var(--danger)" }}>{error}</div>}
        <div style={{ gridColumn: "1 / -1", display: "flex", gap: 10 }}>
          <button type="submit" disabled={saving} className="login-btn" style={{ width: "auto", padding: "10px 24px" }}>
            {saving ? "Đang lưu..." : editingJob ? "Lưu thay đổi" : "Đăng task"}
          </button>
          <button type="button" onClick={onCancel} style={{ ...deleteBtnStyle, color: "var(--text-600)", padding: "10px 20px" }}>
            Hủy
          </button>
        </div>
      </form>
      </div>
    </div>
  );
}

// ---------- Thêm chủ đề mới / Upload chủ đề bằng Excel ----------
function BulkUploadCard({ onDone, onOpenForm, thang, setThang, months, exporting, exportError, onExport, isSuperAdmin, onOpenTopicMgmt }) {
  const fileInputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [error, setError] = useState("");
  const [resultMsg, setResultMsg] = useState("");

  async function handleFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError("");
    setResultMsg("");
    try {
      const r = await bulkUploadChuDeJobsV2(file);
      let msg = `Đã thêm ${r.count} task.`;
      if (r.skipped_count) {
        msg += ` Bỏ qua ${r.skipped_count} dòng có Tên Chủ Đề không có trong danh sách: ${r.invalid_topic_names.join(", ")} — sửa lại tên rồi upload lại các dòng đó.`;
      }
      setResultMsg(msg);
      onDone();
    } catch (err) {
      setError(err.message || "Upload thất bại");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleDownloadTemplate() {
    setDownloadingTemplate(true);
    setError("");
    try {
      await downloadChuDeJobV2BulkUploadTemplate();
    } catch (err) {
      setError(err.message || "Tải template thất bại");
    } finally {
      setDownloadingTemplate(false);
    }
  }

  return (
    <div className="card">
      <div className="card-head">
        <h3>Cập nhập chủ đề mới</h3>
      </div>
      <div className="card-body">
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button className="login-btn" style={{ width: "auto", padding: "10px 24px", margin: 0, fontSize: 13 }} onClick={onOpenForm}>
            Thêm chủ đề mới
          </button>
          <button className="upload-btn" onClick={handleDownloadTemplate} disabled={downloadingTemplate}>
            {downloadingTemplate ? "Đang tải..." : "Tải template Excel"}
          </button>
          <input
            ref={fileInputRef} type="file" accept=".xlsx,.xls" style={{ display: "none" }}
            onChange={handleFile} disabled={uploading}
          />
          <button className="upload-btn" onClick={() => fileInputRef.current?.click()} disabled={uploading}>
            {uploading ? "Đang xử lý..." : "Chọn file Excel"}
          </button>
          {isSuperAdmin && (
            <button className="fbtn" onClick={onOpenTopicMgmt} style={{ background: "var(--surface)", border: "1px solid var(--border)" }}>
              Quản lý chủ đề
            </button>
          )}

          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginLeft: "auto" }}>
            <MonthSelect thang={thang} setThang={setThang} months={months} />
            <button
              className="fbtn" disabled={exporting} onClick={onExport}
              style={{ background: "#EAF6E5", borderColor: "#4C9A2A", color: "#3E7A2A" }}
            >
              {exporting ? "Đang xuất..." : "Xuất data"}
            </button>
          </div>
        </div>
        {exportError && <div style={{ fontSize: 12, color: "var(--danger)", marginTop: 10 }}>{exportError}</div>}
        {resultMsg && <div style={{ fontSize: 12, color: "#4C9A2A", marginTop: 10 }}>{resultMsg}</div>}
        {error && <div style={{ fontSize: 12.5, color: "var(--danger)", marginTop: 10 }}>{error}</div>}
      </div>
    </div>
  );
}

// Chốt 30/12 — tab "Khiếu Nại - Scan Me": task đồng bộ từ web (nguon = "khieu_nai") chưa ai nhận. Không phải trạng thái
// riêng: Nhận / Trả lại / Hoàn tất y hệt "Chủ đề mới"; đăng tay và đăng file không bao giờ vào tab này.
const TAB_KHIEU_NAI = "Khiếu nại";
const tabCuaJob = (job) => (job.trang_thai === "Chưa nhận" && job.nguon === "khieu_nai" ? TAB_KHIEU_NAI : job.trang_thai);

// Nội dung khiếu nại từ SSC thường rất dài: thu gọn 4 dòng, bấm "Xem thêm"; kèm link mở ticket gốc.
function NoiDungKhieuNai({ text, url }) {
  const [mo, setMo] = useState(false);
  const dai = (text || "").length > 180;
  return (
    <div style={{ minWidth: 260 }}>
      <div style={{ whiteSpace: "pre-line", ...(mo || !dai ? {} : { display: "-webkit-box", WebkitLineClamp: 5, WebkitBoxOrient: "vertical", overflow: "hidden" }) }}>{text || "-"}</div>
      <div style={{ display: "flex", gap: 12, marginTop: 4, fontSize: 11.5 }}>
        {dai && <a role="button" style={{ cursor: "pointer" }} onClick={() => setMo(!mo)}>{mo ? "Thu gọn" : "Xem thêm"}</a>}
        {url && <a href={url} target="_blank" rel="noopener noreferrer" style={{ fontWeight: 700 }}>Mở ticket SSC {url.split("/").pop()}</a>}
      </div>
    </div>
  );
}

const CHU_DE_TABS = [
  { key: TAB_KHIEU_NAI, label: "Khiếu Nại - Scan Me", color: "#D92D20", bg: "#FDECEA" },
  { key: "Chưa nhận", label: "Chủ Đề Mới - Chưa nhận", color: "var(--orange)", bg: "#FFF1E1" },
  { key: "Đang xử lý", label: "Đang xử lý", color: "var(--blue-accent)", bg: "#E8EFFC" },
  { key: "Hoàn tất", label: "Hoàn tất", color: "#4C9A2A", bg: "#EAF6E5" },
];

export default function TheoDoiChuDeV2Page() {
  const [checked, setChecked] = useState(false);
  const [me, setMe] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [activeTab, setActiveTab] = useState("Chưa nhận");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [completingJob, setCompletingJob] = useState(null);
  const [tienDoJob, setTienDoJob] = useState(null);
  const [adjustingJob, setAdjustingJob] = useState(null);
  const [staffAlert, setStaffAlert] = useState(null); // dữ liệu popup cảnh báo phân việc
  const router = useRouter();
  const [claimingJob, setClaimingJob] = useState(null);
  const [addingSupportersJob, setAddingSupportersJob] = useState(null);
  // Mặc định tháng hiện tại (chốt 06/09) — dùng CHUNG 1 bộ lọc thang cho cả
  // bảng chính LẪN popup "Chọn Tên chủ đề" (đồng bộ, tránh xem nhầm 2 tháng
  // khác nhau cùng lúc).
  const [thang, setThang] = useState(currentMonthStr());
  const [months, setMonths] = useState([]);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const sort = useSort();
  const [colFilters, setColFilters] = useState({}); // { cột: Set giá trị được tick } — cột không có = tất cả
  // Tìm kiếm (chốt 29/09, khớp bản gốc theo-doi-chu-de.js) — gõ xong bấm
  // Enter hoặc bấm nút mới lọc (searchInput = đang gõ, searchQuery = đã
  // chốt tìm), không lọc theo từng phím gõ.
  const [searchInput, setSearchInput] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  function handleSearch() {
    setSearchQuery(searchInput.trim());
  }
  function handleClearSearch() {
    setSearchInput("");
    setSearchQuery("");
  }

  // Combo box "Tên chủ đề" (chốt 06/09) — topics = [{id, ten_chu_de}] toàn
  // bộ danh sách; selectedTopic = "" nghĩa là xem tất cả (mặc định).
  const [topics, setTopics] = useState([]);
  const [selectedTopic, setSelectedTopic] = useState("");
  const [topicPickerOpen, setTopicPickerOpen] = useState(false);
  const [topicStats, setTopicStats] = useState([]);
  const [topicStatsLoading, setTopicStatsLoading] = useState(false);
  const [topicMgmtOpen, setTopicMgmtOpen] = useState(false);
  // Chốt 23/09 lần 2 — nới từ "chỉ super_admin" xuống "admin/super_admin"
  // (khớp ADMIN_ROLES, backend routers/chu_de_jobs_v2.py::require_admin)
  // theo đúng yêu cầu anh Thiện — giữ tên biến isSuperAdmin để đỡ đổi tên
  // ở các chỗ dùng prop (BulkUploadCard...) bên dưới, chỉ đổi điều kiện.
  const isSuperAdmin = ADMIN_ROLES.includes(me?.role);
  const canSeeUploader = me?.role === "super_admin"; // chốt 16/12: "Người upload" CHỈ super_admin thấy (admin không thấy)
  const topicNames = topics.map((t) => t.ten_chu_de);

  useEffect(() => {
    // Chốt 23/09 — BỎ chặn cứng ADMIN_ROLES: menu này đã được anh Thiện mở
    // quyền dùng cho editor/editor_base/viewer qua menu_permissions, Layout.js
    // đã tự chặn vào thẳng URL nếu role không có quyền (theo allowed_menus)
    // rồi mới cho render trang — guard cứng ở đây cũ hơn, chặn nhầm cả
    // những role vừa được mở quyền. Chỉ còn cần kiểm tra đã đăng nhập.
    const user = getUser();
    if (!user) {
      window.location.replace("/");
      return;
    }
    setMe(user);
    setChecked(true);
  }, []);

  // Mỗi lần vào menu hiện popup nhân viên (có Quyền Kiểm Kê) chưa nhận task nào / nhận task quá 5 ngày chưa
  // hoàn tất: admin/super_admin xem đầy đủ, user khác chỉ thấy của chính mình (backend lọc sẵn). Chốt 27/12:
  // chỉ hiện ở đây, không còn hiện sau khi đăng nhập. Không có gì để cảnh báo thì không hiện.
  useEffect(() => {
    if (!checked || !me) return;
    getChuDeV2StaffOverview()
      .then((d) => {
        if (hasStaffAlertContent(d)) setStaffAlert(d);
      })
      .catch(() => {});
  }, [checked, me?.id]);

  function loadTopics() {
    listChuDeTopicsV2().then((rows) => setTopics(sortTopics(rows))).catch(() => {});
  }

  function load(thangFilter = thang, topicFilter = selectedTopic) {
    setLoading(true);
    listChuDeJobsV2(thangFilter || undefined, topicFilter || undefined)
      .then(setJobs)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    if (!checked) return;
    getChuDeJobV2Months().then(setMonths).catch(() => {});
    loadTopics();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checked]);

  useEffect(() => {
    if (!checked) return;
    load(thang, selectedTopic);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [checked, thang, selectedTopic]);

  // Popup "Chọn Tên chủ đề" — tự tải lại thống kê mỗi khi mở popup hoặc đổi
  // tháng (o góc trên-phải popup, dùng chung state `thang` với bảng chính).
  useEffect(() => {
    if (!topicPickerOpen) return;
    setTopicStatsLoading(true);
    getChuDeTopicV2Stats(thang || undefined)
      .then(setTopicStats)
      .catch(() => setTopicStats([]))
      .finally(() => setTopicStatsLoading(false));
  }, [topicPickerOpen, thang]);

  async function handleExport() {
    setExporting(true);
    setExportError("");
    try {
      await exportChuDeJobsV2(thang || undefined, selectedTopic || undefined);
    } catch (err) {
      setExportError(err.message || "Xuất data thất bại");
    } finally {
      setExporting(false);
    }
  }

  // Chốt 23/09 lần 4 — tab "Đang xử lý": CHỈ admin/super_admin xem được
  // TOÀN BỘ, mọi role khác (kể cả editor, khác bản gốc theo-doi-chu-de.js
  // đang cho cả editor xem hết) chỉ thấy đúng job của MÌNH (đã nhận chính
  // hoặc được thêm làm hỗ trợ) — theo đúng yêu cầu anh Thiện, chặt hơn
  // bản gốc 1 nấc. Tab "Chưa nhận"/"Hoàn tất" không đụng tới, vẫn xem hết
  // (ai cũng cần thấy job Chưa nhận để còn nhận job mới).
  const canViewAllDangXuLy = ADMIN_ROLES.includes(me?.role);
  function jobMatchesTab(job, tabKey) {
    if (tabCuaJob(job) !== tabKey) return false;
    if (tabKey === "Đang xử lý" && !canViewAllDangXuLy) {
      const mine = me && job.claimed_by_user_id === me.id;
      const isSupporter = me && (job.supporters || []).some((s) => s.user_id === me.id);
      return mine || isSupporter;
    }
    return true;
  }
  // Tìm kiếm (chốt 29/09, khớp bản gốc theo-doi-chu-de.js) — gõ 1 từ khoá,
  // khớp bất kỳ đâu trong TẤT CẢ thông tin đang hiển thị trên bảng (đúng
  // field đang render ở mỗi cột). Không phân biệt hoa/thường, không phân
  // biệt CÓ dấu/KHÔNG dấu (xem stripDiacritics).
  function jobMatchesSearch(job, query) {
    if (!query) return true;
    const haystack = [
      job.ma_phieu,
      job.upload_date,
      job.ten_chu_de,
      job.loai_vi_pham,
      job.vung,
      job.ma_shop,
      job.ten_shop,
      job.noi_dung_vi_pham,
      job.nhan_vien_phu_trach,
      ...(job.supporters || []).map((s) => s.full_name),
      fmtDateTime(job.ngay_bat_dau_check),
      job.ket_qua_vi_pham,
      job.tien_do,
      job.ghi_chu,
      canSeeUploader ? job.nguoi_upload : "",
    ].filter(Boolean).join(" ");
    return stripDiacritics(haystack).includes(stripDiacritics(query));
  }
  const tabJobs = jobs.filter((job) => jobMatchesTab(job, activeTab) && jobMatchesSearch(job, searchQuery));
  // Lọc theo cột: danh sách tick của 1 cột được tính trên các dòng đã qua bộ lọc của CÁC CỘT KHÁC (số dòng luôn khớp với bảng)
  const passCols = (j, skipKey) => COL_FILTERS.every((c) => c.key === skipKey || !colFilters[c.key] || colFilters[c.key].has(c.get(j)));
  const visibleJobs = tabJobs.filter((j) => passCols(j, null));
  const colOptions = {};
  COL_FILTERS.forEach((c) => {
    const m = new Map();
    tabJobs.filter((j) => passCols(j, c.key)).forEach((j) => {
      const v = c.get(j);
      const cur = m.get(v) || { value: v, count: 0, rank: c.rank ? c.rank(j) : v };
      cur.count += 1;
      m.set(v, cur);
    });
    // giá trị đang tick nhưng tạm không còn dòng nào vẫn phải hiện để bỏ tick được
    (colFilters[c.key] ? [...colFilters[c.key]] : []).forEach((v) => { if (!m.has(v)) m.set(v, { value: v, count: 0, rank: c.rank ? -2 : v }); });
    const arr = [...m.values()];
    arr.sort((a, b) => {
      const x = typeof a.rank === "number" && typeof b.rank === "number" ? a.rank - b.rank : String(a.rank).localeCompare(String(b.rank), "vi");
      return c.desc ? -x : x;
    });
    colOptions[c.key] = arr;
  });
  const colFilterActive = Object.keys(colFilters).length > 0;
  // Nút lọc đặt cùng dòng với tên cột (kiểu gọn)
  const filterBtn = (key) => {
    const c = COL_FILTERS.find((x) => x.key === key);
    return <ColumnMultiFilter compact options={colOptions[key] || []} selected={colFilters[key] || null} onChange={(set) => setColFilter(key, set)} menuWidth={c.menu || 300} />;
  };
  const setColFilter = (key, set) => setColFilters((o) => { const n = { ...o }; if (set) n[key] = set; else delete n[key]; return n; });
  const sortedJobs = applySort(visibleJobs, sort.state, {
    ma_phieu: (j) => j.ma_phieu || "",
    upload_date: (j) => j.upload_date || "",
    loai_vi_pham: (j) => j.loai_vi_pham || "",
    vung: (j) => j.vung || "",
    ma_shop: (j) => j.ma_shop || "",
    ten_shop: (j) => j.ten_shop || "",
    noi_dung_vi_pham: (j) => j.noi_dung_vi_pham || "",
    nhan_vien_phu_trach: (j) => j.nhan_vien_phu_trach || "",
    ngay_bat_dau_check: (j) => (j.ngay_bat_dau_check ? new Date(j.ngay_bat_dau_check).getTime() : -Infinity),
    so_ngay_xu_ly: (j) => soNgayXuLy(j.ngay_bat_dau_check) ?? -Infinity,
    ket_qua_vi_pham: (j) => j.ket_qua_vi_pham || "",
    nguoi_upload: (j) => j.nguoi_upload || "",
  });

  function closeForm() {
    setShowForm(false);
    setEditingJob(null);
  }

  function afterSave() {
    closeForm();
    load();
  }

  function afterClaim() {
    setClaimingJob(null);
    load();
  }

  function afterAddSupporters() {
    setAddingSupportersJob(null);
    load();
  }

  async function handleUnclaim(job) {
    const tabVe = CHU_DE_TABS.find((t) => t.key === tabCuaJob({ ...job, trang_thai: "Chưa nhận" })).label;
    if (!confirm(`Trả task "${job.ten_chu_de}" về tab "${tabVe}"? Người hỗ trợ (nếu có) cũng sẽ bị gỡ.`)) return;
    setBusyId(job.id);
    try {
      await unclaimChuDeJobV2(job.id);
      load();
    } catch (err) {
      alert(err.message || "Trả task thất bại");
    } finally {
      setBusyId(null);
    }
  }

  // Chốt 14/10 — Không vi phạm -> Có vi phạm (admin): sang Ghi nhận case vi phạm,
  // điền sẵn thông tin task (cùng luồng "Có vi phạm" ở popup Đánh dấu hoàn tất); kết quả
  // task chỉ đổi thành "Có vi phạm" SAU KHI lưu case xong (bỏ dở giữa chừng thì giữ nguyên).
  function handleAdjustToCoViPham(job) {
    const params = new URLSearchParams({
      jobId: String(job.id),
      chu_de_vi_pham: job.ten_chu_de || "",
      loai_vi_pham: job.loai_vi_pham || "",
      ma_shop: job.ma_shop || "",
      ten_shop: job.ten_shop || "",
      vung: job.vung || "",
      ma_phieu: job.ma_phieu || "",
    });
    router.push(`/ghi-nhan-case-v2?${params.toString()}`);
  }

  function afterAdjust() {
    setAdjustingJob(null);
    load();
  }

  function afterTienDo() {
    setTienDoJob(null);
    load();
  }

  function afterComplete() {
    setCompletingJob(null);
    load();
  }

  async function handleDownload(job) {
    try {
      await downloadChuDeJobV2File(job.id, job.data_file_name);
    } catch (err) {
      alert(err.message || "Tải file thất bại");
    }
  }

  async function handleDownloadResult(job) {
    try {
      await downloadChuDeJobV2ResultFile(job.id, job.result_file_name);
    } catch (err) {
      alert(err.message || "Tải file thất bại");
    }
  }

  async function handleDelete(job) {
    if (!confirm(`Xóa task "${job.ten_chu_de}"?`)) return;
    try {
      await deleteChuDeJobV2(job.id);
      load();
    } catch (err) {
      alert(err.message || "Xóa thất bại");
    }
  }

  if (!checked) return null;

  return (
    <Layout crumb="Theo dõi chủ đề">
      <div className="page-head">
        <h1>Theo dõi chủ đề</h1>
        <p>Menu thử nghiệm — chỉ admin/super_admin xem được, dữ liệu riêng biệt với "Theo dõi chủ đề" thật.</p>
      </div>

      {/* Chốt 08/09 — form Sửa/Thêm chủ đề đổi thành POPUP nổi giữa màn
          hình (xem JobFormCard cuối trang), không còn thế chỗ BulkUploadCard
          trên đầu trang nữa nên bỏ hẳn mọi điều kiện showForm ở khu vực này. */}
      <BulkUploadCard
        onDone={load} onOpenForm={() => setShowForm(true)}
        thang={thang} setThang={setThang} months={months}
        exporting={exporting} exportError={exportError} onExport={handleExport}
        isSuperAdmin={isSuperAdmin} onOpenTopicMgmt={() => setTopicMgmtOpen(true)}
      />

      {/* "Tất cả chủ đề" canh trái, 3 nút trạng thái canh phải — cùng 1 hàng (chốt 06/09). */}
      <div className="month-tabs" style={{ justifyContent: "space-between" }}>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <button
            className="fbtn" onClick={() => setTopicPickerOpen(true)}
            style={{ background: "#FCE4EC", border: "1px solid #F48FB1", color: "#AD1457", fontWeight: 700 }}
          >
            {selectedTopic || "Chọn chủ đề"}
          </button>
          {selectedTopic && (
            <button className="fbtn" onClick={() => setSelectedTopic("")}>✕ Bỏ lọc</button>
          )}
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          {CHU_DE_TABS.map((t) => {
            const count = jobs.filter((j) => jobMatchesTab(j, t.key)).length;
            const isActive = activeTab === t.key;
            return (
              <div
                key={t.key}
                className="month-tab"
                onClick={() => { setActiveTab(t.key); setColFilters({}); }}
                style={isActive
                  ? { background: t.color, borderColor: t.color, color: "#fff" }
                  : { background: t.bg, borderColor: t.color, color: t.color }}
              >
                {t.label} ({count})
              </div>
            );
          })}
          {/* Ô tìm kiếm (chốt 29/09; dời 14/10 lên CÙNG HÀNG, nằm ngay SAU 3
              nút trạng thái) — tìm theo TẤT CẢ thông tin đang hiển thị trên
              bảng (xem jobMatchesSearch). */}
          <input
            type="text"
            placeholder="Tìm kiếm..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
            style={{ width: "5cm", padding: "9px 12px", border: "1.5px solid var(--border)", borderRadius: 8, fontSize: 13.5 }}
          />
          <button onClick={handleSearch} style={searchBtnStyle}>Tìm kiếm</button>
          {colFilterActive && (
            <button onClick={() => setColFilters({})} style={{ ...searchBtnStyle, background: "#EEF4FF", color: "var(--navy-800)", border: "1px solid var(--blue-accent, #2F6FED)" }}>
              ✕ Bỏ lọc cột
            </button>
          )}
          {searchQuery && (
            <button onClick={handleClearSearch} style={{ ...searchBtnStyle, background: "var(--border)", color: "var(--text-900)" }}>
              Xóa lọc
            </button>
          )}
        </div>
      </div>

      {activeTab === TAB_KHIEU_NAI && ADMIN_ROLES.includes(me?.role) && (
        <DongBoScanMe onDone={() => { load(); loadTopics(); getChuDeJobV2Months().then(setMonths).catch(() => {}); }} />
      )}

      {(activeTab === "Chưa nhận" || activeTab === TAB_KHIEU_NAI) && (
        <div style={{ fontSize: 12.5, color: "var(--text-600)", margin: "-4px 0 10px" }}>
          Tab “{CHU_DE_TABS.find((t) => t.key === activeTab).label}” hiển thị <b>tất cả các tháng</b> (không phụ thuộc bộ lọc tháng) để không bỏ sót chủ đề chưa ai nhận.
        </div>
      )}

      {error && <div className="placeholder-box">Không tải được dữ liệu: {error}</div>}
      {!error && !loading && jobs.length === 0 && (
        <div className="placeholder-box">Chưa có task chủ đề nào được đăng.</div>
      )}

      {!error && jobs.length > 0 && (
        <div className="card">
          <div className="card-body" style={{ overflowX: "auto" }}>
            <table>
              <thead>
                <tr>
                  <SortTh label="Mã phiếu" sortKey="ma_phieu" sortState={sort.state} onSort={sort.onSort} filter={filterBtn("ma_phieu")} />
                  <SortTh label="Ngày Upload" sortKey="upload_date" sortState={sort.state} onSort={sort.onSort} filter={filterBtn("upload_date")} />
                  <SortTh label="Loại Vi Phạm" sortKey="loai_vi_pham" sortState={sort.state} onSort={sort.onSort} filter={filterBtn("loai_vi_pham")} align="left" />
                  <SortTh label="Vùng" sortKey="vung" sortState={sort.state} onSort={sort.onSort} filter={filterBtn("vung")} />
                  <SortTh label="Mã Shop / Tên Shop" sortKey="ma_shop" sortState={sort.state} onSort={sort.onSort} filter={filterBtn("ma_shop")} align="left" />
                  <SortTh label="Nội Dung Vi Phạm" sortKey="noi_dung_vi_pham" sortState={sort.state} onSort={sort.onSort} filter={filterBtn("noi_dung_vi_pham")} align="left" />
                  <SortTh label="NV Check" sortKey="nhan_vien_phu_trach" sortState={sort.state} onSort={sort.onSort} filter={filterBtn("nhan_vien_phu_trach")} align="left" />
                  <SortTh label="Ngày Check" sortKey="ngay_bat_dau_check" sortState={sort.state} onSort={sort.onSort} filter={filterBtn("ngay_bat_dau_check")} />
                  <SortTh label="Số ngày xử lý" sortKey="so_ngay_xu_ly" sortState={sort.state} onSort={sort.onSort} filter={filterBtn("so_ngay_xu_ly")} />
                  <SortTh label="Kết quả" sortKey="ket_qua_vi_pham" sortState={sort.state} onSort={sort.onSort} filter={filterBtn("ket_qua_vi_pham")} />
                  {canSeeUploader && <SortTh label="Người upload" sortKey="nguoi_upload" sortState={sort.state} onSort={sort.onSort} filter={filterBtn("nguoi_upload")} align="left" />}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visibleJobs.length === 0 && (
                  <tr><td colSpan={canSeeUploader ? 12 : 11} style={{ textAlign: "center", color: "var(--text-400)" }}>
                    {searchQuery || colFilterActive ? "Không có task nào khớp bộ lọc / từ khoá tìm kiếm." : "Không có task nào ở tình trạng này."}
                  </td></tr>
                )}
                {sortedJobs.map((job) => {
                  const supporters = job.supporters || [];
                  // Chốt 14/10 — khớp quy tắc backend (_can_access_files): chỉ người đã nhận
                  // đúng task này (chính/hỗ trợ) hoặc admin mới tải được file, còn lại ẩn hẳn nút
                  // (không để bấm rồi mới báo "cần bấm Nhận Task").
                  const canAccessFiles = ADMIN_ROLES.includes(me?.role)
                    || (me && job.claimed_by_user_id === me.id)
                    || (me && supporters.some((s) => s.user_id === me.id));
                  const canComplete = job.trang_thai === "Đang xử lý";
                  // Chốt 10/11 — cập nhật Tiến độ: admin hoặc người đang xử lý task (chính / hỗ trợ), chỉ khi "Đang xử lý"
                  const canUpdateTienDo = job.trang_thai === "Đang xử lý" && canAccessFiles;
                  const canUnclaim = job.trang_thai === "Đang xử lý";
                  const canAddSupporters = job.trang_thai === "Đang xử lý";
                  const busy = busyId === job.id;
                  const soNgay = soNgayXuLy(job.ngay_bat_dau_check);
                  return (
                    <tr key={job.id}>
                      <td style={{ fontWeight: 700, color: "var(--navy-900)", whiteSpace: "nowrap" }}>{job.ma_phieu || "-"}</td>
                      <td>{job.upload_date}</td>
                      <td style={{ textAlign: "left" }}>{job.loai_vi_pham || "-"}</td>
                      <td>{job.vung || "-"}</td>
                      <td style={{ textAlign: "left" }}>
                        {job.ma_shop || job.ten_shop
                          ? [job.ma_shop, job.ten_shop].filter(Boolean).join(" - ")
                          : "-"}
                      </td>
                      <td style={codGiaTriCao(job) ? { textAlign: "left", color: "#D92D20", fontWeight: 600 } : { textAlign: "left" }}>
                        {job.ticket_url ? <NoiDungKhieuNai text={job.noi_dung_vi_pham} url={job.ticket_url} /> : job.noi_dung_vi_pham || "-"}
                      </td>
                      <td style={{ textAlign: "left" }}>
                        {job.nhan_vien_phu_trach || "-"}
                        {supporters.length > 0 && (
                          <div style={{ fontSize: 11, color: "var(--text-400)", marginTop: 2 }}>
                            + hỗ trợ: {supporters.map((s) => s.full_name).join(", ")}
                          </div>
                        )}
                      </td>
                      <td>{fmtDateTime(job.ngay_bat_dau_check) || "-"}</td>
                      <td>{soNgay === null ? "-" : `${soNgay} ngày`}</td>
                      <td>
                        {job.trang_thai === "Đang xử lý" && job.tien_do ? (
                          <div style={{ textAlign: "left", minWidth: 150 }}>
                            <div style={{ fontSize: 11, fontWeight: 700, color: "#B54708" }}>Tiến độ</div>
                            <div style={{ whiteSpace: "pre-line", fontSize: 12.5 }}>{job.tien_do}</div>
                            <div style={{ fontSize: 11, color: "var(--text-400)", marginTop: 2 }}>
                              {fmtDateTime(job.tien_do_cap_nhat_at)}{job.tien_do_cap_nhat_by ? ` · ${job.tien_do_cap_nhat_by}` : ""}
                            </div>
                          </div>
                        ) : (job.ket_qua_vi_pham || "-")}
                        {job.ghi_chu && (
                          <div style={{ fontSize: 11, color: "var(--text-400)", marginTop: 2, fontWeight: 400, whiteSpace: "pre-line" }}>
                            {job.ghi_chu}
                          </div>
                        )}
                      </td>
                      {canSeeUploader && <td style={{ textAlign: "left" }}>{job.nguoi_upload || "-"}</td>}
                      <td>
                        <div className="nowrap-actions" style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "stretch" }}>
                          {job.trang_thai === "Chưa nhận" && (
                            <button className="fbtn" onClick={() => setClaimingJob(job)}>
                              Nhận Task
                            </button>
                          )}
                          {job.has_data_file && canAccessFiles && (
                            <button className="fbtn" onClick={() => handleDownload(job)}>
                              Tải data check
                            </button>
                          )}
                          {job.has_result_file && canAccessFiles && (
                            <button className="fbtn" onClick={() => handleDownloadResult(job)}>
                              Tải kết quả
                            </button>
                          )}
                          {canUpdateTienDo && (
                            <button className="fbtn" onClick={() => setTienDoJob(job)}>
                              Cập nhật tiến độ
                            </button>
                          )}
                          {canComplete && (
                            <button className="fbtn" onClick={() => setCompletingJob(job)}>
                              Đánh dấu hoàn tất
                            </button>
                          )}
                          {canAddSupporters && (
                            <button className="fbtn" onClick={() => setAddingSupportersJob(job)}>
                              Thêm người hỗ trợ
                            </button>
                          )}
                          {ADMIN_ROLES.includes(me?.role) && job.trang_thai === "Hoàn tất" && job.ket_qua_vi_pham === "Có vi phạm" && (
                            <button className="fbtn" onClick={() => setAdjustingJob(job)}>
                              Đổi thành Không vi phạm
                            </button>
                          )}
                          {ADMIN_ROLES.includes(me?.role) && job.trang_thai === "Hoàn tất" && job.ket_qua_vi_pham === "Không vi phạm" && (
                            <button className="fbtn" onClick={() => handleAdjustToCoViPham(job)}>
                              Đổi thành Có vi phạm
                            </button>
                          )}
                          {canUnclaim && (
                            <button className="fbtn" disabled={busy} onClick={() => handleUnclaim(job)}>
                              {busy ? "Đang trả..." : "Trả lại (chờ nhận)"}
                            </button>
                          )}
                          {/* Chốt 14/10 — Sửa/Xóa task CHỈ admin/super_admin làm được (khớp
                              backend require_admin) nên ẩn hẳn với user khác. */}
                          {ADMIN_ROLES.includes(me?.role) && (
                            <div style={{ display: "flex", gap: 6 }}>
                              <button className="fbtn" onClick={() => { setEditingJob(job); setShowForm(true); }}>Sửa</button>
                              <button className="fbtn danger" onClick={() => handleDelete(job)}>Xóa</button>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {claimingJob && (
        <ClaimJobModal job={claimingJob} meId={me?.id} onDone={afterClaim} onCancel={() => setClaimingJob(null)} />
      )}
      {addingSupportersJob && (
        <AddSupportersModal job={addingSupportersJob} onDone={afterAddSupporters} onCancel={() => setAddingSupportersJob(null)} />
      )}
      {tienDoJob && (
        <TienDoModal job={tienDoJob} onDone={afterTienDo} onCancel={() => setTienDoJob(null)} />
      )}
      {completingJob && (
        <CompleteJobModal job={completingJob} onDone={afterComplete} onCancel={() => setCompletingJob(null)} />
      )}
      {staffAlert && <StaffAlertModal data={staffAlert} onClose={() => setStaffAlert(null)} />}
      {adjustingJob && (
        <AdjustToKoViPhamModal job={adjustingJob} onDone={afterAdjust} onCancel={() => setAdjustingJob(null)} />
      )}
      {topicPickerOpen && (
        <TopicPickerModal
          stats={topicStats} loading={topicStatsLoading}
          thang={thang} setThang={setThang} months={months}
          selectedTopic={selectedTopic}
          onSelect={(name) => { setSelectedTopic(name); setTopicPickerOpen(false); }}
          onClose={() => setTopicPickerOpen(false)}
        />
      )}
      {topicMgmtOpen && isSuperAdmin && (
        <TopicManagementModal topics={topics} onClose={() => setTopicMgmtOpen(false)} onChanged={loadTopics} />
      )}
      {showForm && (
        <JobFormCard editingJob={editingJob} onDone={afterSave} onCancel={closeForm} topics={topicNames} />
      )}
    </Layout>
  );
}

const labelStyle = { fontSize: 12, fontWeight: 600, color: "var(--text-600)", display: "block", marginBottom: 6 };
const inputStyle = { width: "100%", padding: "9px 12px", border: "1.5px solid var(--border)", borderRadius: 8, fontSize: 13.5, background: "#FAFBFD", boxSizing: "border-box" };
const deleteBtnStyle = { background: "none", border: "1px solid var(--border)", borderRadius: 6, padding: "6px 12px", fontSize: 12, color: "var(--text-600)", cursor: "pointer" };
const searchBtnStyle = { padding: "9px 16px", borderRadius: 8, border: "none", background: "var(--navy-800)", color: "#fff", fontSize: 13.5, fontWeight: 600, cursor: "pointer" };
const overlayStyle = {
  position: "fixed", inset: 0, background: "rgba(10,20,40,0.45)",
  display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 20,
};
const modalStyle = {
  background: "#fff", borderRadius: 12, padding: "24px 26px", width: 440, maxWidth: "100%",
  boxShadow: "0 24px 60px rgba(0,0,0,0.3)",
};
