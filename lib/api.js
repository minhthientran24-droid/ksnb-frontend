import { quenMatKhauDaNho } from "./ghiNhoDangNhap";

const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const TOKEN_KEY = "ksnb_token";
const USER_KEY = "ksnb_user";
export function saveSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token);
  localStorage.setItem(USER_KEY, JSON.stringify(user));
  // Chốt 15/10 — mỗi lần ĐĂNG NHẬP mới thì popup sinh nhật hiện lại 1 lần (cờ "đã hiện" nằm ở sessionStorage nên nếu không xoá, đăng xuất
  // rồi đăng nhập lại trong cùng tab sẽ không thấy popup).
  try {
    Object.keys(sessionStorage)
      .filter((k) => k.startsWith("ksnb_sinh_nhat_checked_"))
      .forEach((k) => sessionStorage.removeItem(k));
  } catch (e) {}
}

export function getToken() {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(TOKEN_KEY);
}

export function getUser() {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem(USER_KEY);
  return raw ? JSON.parse(raw) : null;
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  _allowedMenusCache = null;
}

async function apiFetch(path, options = {}) {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  if (res.status === 401) {
    // Chỉ coi là "phiên hết hạn" khi request này ĐÃ mang theo token (tức
    // đang dùng 1 phiên có sẵn mà bị từ chối) — chốt 28/08, fix bug: nếu
    // KHÔNG có token (vd chính request đăng nhập /auth/login gõ sai mật
    // khẩu) thì đây không phải phiên hết hạn, phải trả đúng lỗi thật từ
    // backend ("Sai email hoặc mật khẩu"), không được ghi đè thành thông
    // báo gây hiểu lầm là tài khoản có phiên đăng nhập cũ bị hết hạn.
    if (token) {
      clearSession();
      if (typeof window !== "undefined") {
        // Link kiểm kê LAB (cần đăng nhập): đăng nhập xong quay lại đúng link đó
        const p = window.location.pathname;
        window.location.href = p.startsWith("/kiem-ke-lab/") ? `/login?next=${encodeURIComponent(p + window.location.search)}` : "/login";
      }
      throw new Error("Phiên đăng nhập đã hết hạn");
    }
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || "Sai email hoặc mật khẩu");
  }

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    // Tài khoản đang bị bắt đổi mật khẩu (admin reset) nhưng phiên đăng nhập cũ vẫn còn mở -> chuyển sang trang đổi mật khẩu.
    if (res.status === 403 && String(body.detail || "").includes("MUST_CHANGE_PASSWORD")) {
      try {
        const u = JSON.parse(localStorage.getItem(USER_KEY) || "null");
        if (u) localStorage.setItem(USER_KEY, JSON.stringify({ ...u, must_change_password: true }));
      } catch (e) { /* bỏ qua */ }
      if (typeof window !== "undefined" && window.location.pathname !== "/doi-mat-khau") window.location.href = "/doi-mat-khau";
      throw new Error("Bạn cần đổi mật khẩu trước khi tiếp tục sử dụng");
    }
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }

  return res.json();
}

// Ảnh đại diện (chốt 26/10): đường dẫn lưu ở backend dạng "/uploads/avatars/..." -> ghép thành URL đầy đủ để hiển thị.
export function avatarSrc(url) {
  if (!url) return "";
  return /^https?:\/\//.test(url) ? url : `${API_URL}${url}`;
}

// Cập nhật thông tin phiên đang lưu (VD ảnh đại diện) và báo cho thanh trên cùng cập nhật ngay.
export function updateStoredUser(patch) {
  try {
    const u = JSON.parse(localStorage.getItem(USER_KEY) || "null");
    if (!u) return;
    localStorage.setItem(USER_KEY, JSON.stringify({ ...u, ...patch }));
    window.dispatchEvent(new Event("ksnb-user-updated"));
  } catch (e) { /* bỏ qua */ }
}

// Đồng bộ dữ liệu EHO (chốt 26/10) — admin: lưu phiếu Kiểm kê All shop / Kho hàng thường đã Hoàn tất lấy từ EHO Agent.
// Nhạc nền theme Tết (file admin tải lên)
export function duongDanNhacTet(id) {
  return `${API_URL}/giao-dien/tet/nhac/${id}`;
}
export async function themNhacTet(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/giao-dien/tet/nhac`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải nhạc: ${res.status}`);
  }
  return res.json();
}
export function xoaNhacTet(id) {
  return apiFetch(`/giao-dien/tet/nhac/${id}`, { method: "DELETE" });
}

// Công tắc Theme Tết dùng chung (đọc không cần đăng nhập)
export function getThemeTet() {
  return apiFetch("/giao-dien/tet");
}
export function setThemeTet(bat) {
  return apiFetch("/giao-dien/tet", { method: "PUT", body: JSON.stringify({ bat }) });
}

export function getEhoStatus() {
  return apiFetch("/eho/status");
}

export function ehoIngest(rows, meta) {
  return apiFetch("/eho/ingest", { method: "POST", body: JSON.stringify({ rows, ...(meta || {}) }) });
}

// Đơn Hàng COD (chốt 27/10) — cảnh báo "Chưa tiếp nhận" kéo từ EHO -> tự đăng task vào Theo dõi chủ đề Ver2 (admin).
export function ehoCodPendingPush() {
  return apiFetch("/eho/cod-pending-push");
}
export function ehoCodPushResult(results) {
  return apiFetch("/eho/cod-push-result", { method: "POST", body: JSON.stringify({ results }) });
}
export function ehoCodIngest(items) {
  return apiFetch("/eho/cod-ingest", { method: "POST", body: JSON.stringify({ items }) });
}

// Theo dõi Kiểm kê All shop (chốt 10/12) — phiếu Kiểm kê All shop kéo từ EHO (mọi trạng thái, mọi kho, từ 01/12).
export function ehoAllshopIngest(rows, meta) {
  return apiFetch("/eho/allshop-ingest", { method: "POST", body: JSON.stringify({ rows, ...(meta || {}) }) });
}
// Đơn giá lấy từ chi tiết phiếu Kiểm kê All shop (chốt 25/12) — cho cột "Đơn giá" ở Xuất Khác - Nhập Khác EHO
export function ehoPricePending(limit) {
  return apiFetch(`/eho/price-pending?limit=${limit}`);
}
export function ehoPriceIngest(tickets, rows, khop) {
  return apiFetch("/eho/price-ingest", { method: "POST", body: JSON.stringify({ tickets, rows, khop }) });
}
export function getEhoAllshop(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") qs.set(k, String(v)); });
  return apiFetch(`/eho/allshop?${qs.toString()}`);
}

// Chi tiết kiểm kê All kho + Xử lý LCNB Thanh Lý (chốt 25/12) — dòng sản phẩm của phiếu Kiểm kê All shop Hoàn tất.
function qsOf(params) {
  const qs = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") qs.set(k, String(v)); });
  return qs.toString();
}
export function chiTietStatus() {
  return apiFetch("/eho/chi-tiet/status");
}
export function chiTietPending(loaiKho, limit) {
  return apiFetch(`/eho/chi-tiet/pending?${qsOf({ limit })}&loai_kho=${encodeURIComponent(loaiKho)}`);
}
export function chiTietIngest(tickets, rows, loaiKho) {
  return apiFetch("/eho/chi-tiet/ingest", { method: "POST", body: JSON.stringify({ tickets, rows, loai_kho: loaiKho }) });
}
export function chiTietGhiLog(loaiKho, phieu, dong) {
  return apiFetch("/eho/chi-tiet/log", { method: "POST", body: JSON.stringify({ loai_kho: loaiKho, phieu, dong }) });
}
export function chiTietRows(params) {
  return apiFetch(`/eho/chi-tiet?${qsOf(params)}`);
}
export function lcnbTlSummary(params) {
  return apiFetch(`/eho/chi-tiet/lcnb/summary?${qsOf(params)}`);
}
async function taiFile(path, fallbackName) {
  const token = getToken();
  const res = await fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải file: ${res.status}`);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filenameFromContentDisposition(res, fallbackName);
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return res.headers;
}
export function chiTietExport(params) {
  return taiFile(`/eho/chi-tiet/export?${qsOf(params)}`, "chi_tiet_kiem_ke.xlsx");
}
export function lcnbTlDoiChieu(params) {
  return taiFile(`/eho/chi-tiet/lcnb/doi-chieu?${qsOf(params)}`, "Doi_chieu_xuat_khac.xlsx");
}
export async function lcnbTlDownload(params) {
  const h = await taiFile(`/eho/chi-tiet/lcnb/download?${qsOf(params)}`, "LCNB_Thanh_Ly.xlsx");
  return { soDong: Number(h.get("X-So-Dong") || 0), soPhan: Number(h.get("X-So-Phan") || 0), chuaXacDinh: Number(h.get("X-Chua-Xac-Dinh") || 0) };
}

// Xuất Khác - Nhập Khác EHO (chốt 26/10, chỉ super_admin) — dữ liệu giao dịch kéo từ EHO.
export function xknkEhoMonths() {
  return apiFetch("/xknk-eho/months");
}

// Xuất Excel dữ liệu đang xem: tạo file ở backend (nền, vì cả tháng ~630.000 dòng) -> hỏi tiến độ -> tải về.
// Bộ lọc tick nhiều giá trị ở đầu cột có thể lên tới hàng nghìn giá trị (VD "người tạo phiếu" ~5.900 tên) -> gửi bằng JSON (POST),
// không nhét vào URL (URL quá ~64KB là server báo 400 "Invalid HTTP request").
function xknkBody(params) {
  const o = {};
  Object.entries(params || {}).forEach(([k, v]) => { if (v !== undefined && v !== null) o[k] = v; });
  return JSON.stringify(o);
}

export function xknkEhoExportStart(params) {
  return apiFetch("/xknk-eho/export/start-body", { method: "POST", body: xknkBody(params) });
}

export function xknkEhoExportStatus(jobId) {
  return apiFetch(`/xknk-eho/export/status/${encodeURIComponent(jobId)}`);
}

export async function xknkEhoExportDownload(jobId) {
  const token = getToken();
  const res = await fetch(`${API_URL}/xknk-eho/export/download/${encodeURIComponent(jobId)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải file: ${res.status}`);
  }
  const filename = filenameFromContentDisposition(res, "xuat_nhap_khac_eho.xlsx");
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

// Tab Đang kiểm — popup Xuất khác / Nhập khác của shop từ Ngày kiểm tới Ngày chốt kiểm kê
export function getDangKiemXuatNhapKhac(maShop, tu, den) {
  const qs = new URLSearchParams({ ma_shop: maShop, tu, den });
  return apiFetch(`/tracking/dang-kiem/xuat-nhap-khac?${qs.toString()}`);
}

export function xknkEhoSourceTypes() {
  return apiFetch("/xknk-eho/source-types");
}

export function xknkEhoFilters(month) {
  return apiFetch(`/xknk-eho/filters?month=${encodeURIComponent(month)}`);
}

export function xknkEhoRows(params) {
  return apiFetch("/xknk-eho/rows", { method: "POST", body: xknkBody(params) });
}

export function xknkEhoIngest(batch, rows) {
  return apiFetch("/xknk-eho/ingest", { method: "POST", body: JSON.stringify({ batch, rows }) });
}

export function xknkEhoFinalize(body) {
  return apiFetch("/xknk-eho/finalize", { method: "POST", body: JSON.stringify(body) });
}

export function getMyProfile() {
  return apiFetch("/auth/profile");
}

export async function uploadMyAvatar(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/auth/avatar`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload ảnh: ${res.status}`);
  }
  return res.json();
}

export function deleteMyAvatar() {
  return apiFetch("/auth/avatar", { method: "DELETE" });
}

export async function login(email, password) {
  const data = await apiFetch("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
  });
  saveSession(data.access_token, {
    id: data.id,
    full_name: data.full_name,
    role: data.role,
    must_change_password: data.must_change_password,
    avatar_url: data.avatar_url || null,
    position: data.position || "",
  });
  return data;
}

export async function changePassword(newPassword, oldPassword) {
  const data = await apiFetch("/auth/change-password", {
    method: "POST",
    body: JSON.stringify({ new_password: newPassword, old_password: oldPassword }),
  });
  await quenMatKhauDaNho(); // mật khẩu đang "ghi nhớ" trên máy đã cũ
  return data;
}

// ---------- Nội dung trang chủ (admin/super_admin sửa được) ----------

export function getHomepageContent() {
  return apiFetch("/homepage");
}

export function updateHomepageContent(data) {
  return apiFetch("/homepage", { method: "PUT", body: JSON.stringify(data) });
}

export function listReports() {
  return apiFetch("/reports");
}

export function getReport(periodLabel) {
  return apiFetch(`/reports/${periodLabel}`);
}

// Xóa hẳn báo cáo của 1 kỳ (chỉ admin/super_admin)
export function deleteReport(periodLabel) {
  return apiFetch(`/reports/${periodLabel}`, { method: "DELETE" });
}

// "Sửa nhanh" báo cáo tháng (chỉ admin/super_admin)
export function updateReportKiemKe(periodLabel, report_kiem_ke) {
  return apiFetch(`/reports/${periodLabel}`, {
    method: "PATCH",
    body: JSON.stringify({ report_kiem_ke }),
  });
}

// Upload ảnh đại diện từ máy — trả về URL đầy đủ để lưu vào avatar_url
export async function uploadAvatar(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);

  const res = await fetch(`${API_URL}/personnel/avatar`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload ảnh: ${res.status}`);
  }

  const data = await res.json();
  return `${API_URL}${data.url}`; // ghép thành URL đầy đủ để lưu/hiển thị
}

export function listPersonnel() {
  return apiFetch("/personnel");
}

// Tự tạo/cập nhật hồ sơ của chính mình (mỗi tài khoản 1 hồ sơ)
export function saveOwnPersonnel(data) {
  return apiFetch("/personnel", { method: "POST", body: JSON.stringify(data) });
}

// Sửa hồ sơ theo id — dùng khi admin/super_admin sửa hồ sơ người khác
export function updatePersonnel(id, data) {
  return apiFetch(`/personnel/${id}`, { method: "PUT", body: JSON.stringify(data) });
}

export function deletePersonnel(id) {
  return apiFetch(`/personnel/${id}`, { method: "DELETE" });
}

// ---------- Chữ ký mail (riêng tư — chỉ chủ hồ sơ + admin) ----------
// Mỗi NV KSNB tự thiết lập chữ ký + thông tin liên hệ dùng khi gửi mail
// BCKS — KHÁC hồ sơ "giới thiệu" công khai ở trên, người khác không xem
// được (server tự chặn, không chỉ ẩn ở UI).

export function getMySignature() {
  return apiFetch("/personnel/my-signature");
}

async function putFormField(path, fieldName, value) {
  const token = getToken();
  const formData = new FormData();
  formData.append(fieldName, value);
  const res = await fetch(`${API_URL}${path}`, {
    method: "PUT",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}

export function saveMySignature(signature) {
  return putFormField("/personnel/my-signature", "signature", signature);
}

// Admin — xem/sửa chữ ký của TẤT CẢ mọi người (server tự chặn user thường)
export function listAllSignatures() {
  return apiFetch("/personnel/signatures");
}

export function adminSaveSignature(personnelId, signature) {
  return putFormField(`/personnel/${personnelId}/signature`, "signature", signature);
}

// Tab "Thống kê" — menu Phân công KSNB kiểm kê (chốt 27/08). Dùng thẳng
// JWT web chính (apiFetch, KHÔNG qua bridge app1_ như các API khác của
// menu này — xem lib/llv2Api.js) để mở được cho role "editor" mà không
// cấp thêm quyền gì bên hệ app1_.
export function getLlvThongKeThang(group, month) {
  return apiFetch(`/lichlamviec/v2/thong-ke-thang?group=${encodeURIComponent(group)}&month=${encodeURIComponent(month)}`);
}

// Nút tải về tab "Thống kê" (chốt 27/08 lần 2) — file 2 sheet (theo Vùng +
// chi tiết shop), đúng tháng/group đang xem. Cùng quyền xem tab.
export async function downloadLlvThongKeThang(group, month) {
  const token = getToken();
  const res = await fetch(`${API_URL}/lichlamviec/v2/thong-ke-thang/export?group=${encodeURIComponent(group)}&month=${encodeURIComponent(month)}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải file: ${res.status}`);
  }
  const filename = filenameFromContentDisposition(res, "thong_ke.xlsx");
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

export function getKiemKePeriods(loai, nhom) {
  const nhomQs = nhom ? `&nhom=${encodeURIComponent(nhom)}` : "";
  return apiFetch(`/tracking/kiem-ke/periods?loai=${encodeURIComponent(loai)}${nhomQs}`);
}

export function listKiemKe(period, loai, nhom) {
  const nhomQs = nhom ? `&nhom=${encodeURIComponent(nhom)}` : "";
  return apiFetch(`/tracking/kiem-ke?period=${encodeURIComponent(period)}&loai=${encodeURIComponent(loai)}${nhomQs}`);
}

// Xuất Excel bảng tab "Đã kiểm" (chốt 25/09) — gửi đúng các dòng đang
// hiển thị (đã lọc/sắp xếp/tính sẵn), backend chỉ dựng file .xlsx.
export async function exportDaKiemExcel(payload) {
  const token = getToken();
  const res = await fetch(`${API_URL}/tracking/kiem-ke/da-kiem/export`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi xuất file: ${res.status}`);
  }
  const filename = filenameFromContentDisposition(res, "da_kiem.xlsx");
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

export function updateKiemKeGhiChu(id, ghi_chu) {
  return apiFetch(`/tracking/kiem-ke/${id}/ghi-chu`, {
    method: "PATCH",
    body: JSON.stringify({ ghi_chu }),
  });
}

// Xoá dòng kiểm kê (chốt 28/08, chỉ admin/super_admin) — riêng dòng "Đã
// kiểm" xoá xong TỰ ĐỘNG gỡ ngược kỳ lịch làm việc về lại "Đang kiểm"
// (dùng khi gửi nhầm mail BCKS, cần gửi lại). Trả về thêm
// lichlamviec_reverted/cycle_restored để báo rõ có gỡ được kỳ không.
export function deleteKiemKeRow(id) {
  return apiFetch(`/tracking/kiem-ke/${id}`, { method: "DELETE" });
}

function filenameFromContentDisposition(res, fallback) {
  const cd = res.headers.get("Content-Disposition") || "";
  // Ưu tiên filename* (RFC 5987, UTF-8 — tên file tiếng Việt có dấu),
  // filename= thường chỉ là bản ASCII dự phòng (chốt 26/08 lần 8).
  const star = cd.match(/filename\*=UTF-8''([^;]+)/i);
  if (star) {
    try { return decodeURIComponent(star[1]); } catch { /* rơi xuống bản thường */ }
  }
  const m = cd.match(/filename="?([^"]+)"?/);
  return m ? m[1] : fallback;
}

// Tab "Đã kiểm" — file log kết quả kiểm kê ghi liên tục mỗi lần gửi mail
// BCKS (chốt 21/08, lưu theo tháng từ 25/08), chỉ admin tải được.
export function getKetQuaKiemKeGuiMailMonths() {
  return apiFetch("/tracking/kiem-ke/ket-qua-gui-mail/months");
}

export async function downloadKetQuaKiemKeGuiMail(thang) {
  const token = getToken();
  const qs = thang ? `?thang=${encodeURIComponent(thang)}` : "";
  const res = await fetch(`${API_URL}/tracking/kiem-ke/ket-qua-gui-mail${qs}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải file: ${res.status}`);
  }
  const filename = filenameFromContentDisposition(res, "ket_qua_kiem_ke_gui_mail.xlsx");
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

// Tab "Đã kiểm" — file log kết quả kiểm kê Vaccine, bản song song riêng
// (chốt 26/08 lần 7) — 4 sheet (Thống kê tổng hợp báo cáo + Kiểm Kê
// VPKM/VTYT/VX), nút tải riêng với bản Long Châu ở trên.
export function getKetQuaKiemKeGuiMailVaccineMonths() {
  return apiFetch("/tracking/kiem-ke/ket-qua-gui-mail-vaccine/months");
}

export async function downloadKetQuaKiemKeGuiMailVaccine(thang) {
  const token = getToken();
  const qs = thang ? `?thang=${encodeURIComponent(thang)}` : "";
  const res = await fetch(`${API_URL}/tracking/kiem-ke/ket-qua-gui-mail-vaccine${qs}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải file: ${res.status}`);
  }
  const filename = filenameFromContentDisposition(res, "ket_qua_kiem_ke_gui_mail_vaccine.xlsx");
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

// Tab "Đã kiểm" — "LCNB Thanh Lý về Kho Tổng" (24/08, lưu theo tháng + cắt
// file >500 dòng từ 25/08), 2 file riêng theo kho nhận, chỉ admin. Trả về
// {soDong, soPhan, chuaXacDinh} đọc từ header để báo cho admin biết ngay.
// >500 dòng thì server trả .zip gộp nhiều file — tên file lấy từ chính
// Content-Disposition server trả (kèm tháng, .xlsx hoặc .zip).
export function getLcnbThanhLyMonths(kho) {
  return apiFetch(`/tracking/kiem-ke/lcnb-thanh-ly/${kho}/months`);
}

async function downloadLcnbThanhLy(kho, thang, fallbackName) {
  const token = getToken();
  const qs = thang ? `?thang=${encodeURIComponent(thang)}` : "";
  const res = await fetch(`${API_URL}/tracking/kiem-ke/lcnb-thanh-ly/${kho}${qs}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải file: ${res.status}`);
  }
  const soDong = Number(res.headers.get("X-So-Dong") || 0);
  const soPhan = Number(res.headers.get("X-So-Phan") || 1);
  const chuaXacDinh = Number(res.headers.get("X-Chua-Xac-Dinh") || 0);
  const filename = filenameFromContentDisposition(res, fallbackName);
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
  return { soDong, soPhan, chuaXacDinh };
}

export function downloadLcnbThanhLyHni(thang) {
  return downloadLcnbThanhLy("hni", thang, "LCNB_Thanh_Ly_HNI.xlsx");
}

export function downloadLcnbThanhLyHcm(thang) {
  return downloadLcnbThanhLy("hcm", thang, "LCNB_Thanh_Ly_HCM.xlsx");
}

// Tab "Shop được chia hôm nay" — dữ liệu từ Phân công KSNB kiểm kê (LLV v2),
// admin xem tất cả, các role khác chỉ thấy shop của chính mình.
export function getShopChiaHomNay() {
  return apiFetch("/tracking/shop-chia-hom-nay");
}

// Tab "Đang kiểm" — cùng nguồn LLV v2, không giới hạn theo ngày được chia,
// chỉ lấy shop đã tới/qua Ngày kiểm (đang thật sự "Đang kiểm kê").
export function getDangKiem() {
  return apiFetch("/tracking/dang-kiem");
}

// Dời lịch tự phục vụ ngay tại tab này — chỉ được dời shop của chính mình
// (trừ admin dời được của mọi người); hệ thống tự chọn 1 shop thay thế.
export function doiLichShopChiaHomNay(id, ngay_can_kiem, ly_do) {
  return apiFetch("/tracking/shop-chia-hom-nay/doi-lich", {
    method: "POST",
    body: JSON.stringify({ id, ngay_can_kiem, ly_do }),
  });
}

// Huỷ kiểm kê cho shop đang ở trạng thái "Đang kiểm" (chỉ admin/super_admin) —
// bắt buộc lý do + ngày dời lịch, chốt 25/08.
export function huyDangKiem(id, ngay_can_kiem, ly_do) {
  return apiFetch("/tracking/dang-kiem/huy", {
    method: "POST",
    body: JSON.stringify({ id, ngay_can_kiem, ly_do }),
  });
}

// ---------- Ghi nhận case vi phạm (tự do, không mẫu cố định) ----------

export function listViolationCases(periodLabel) {
  return apiFetch(`/violation-cases?period_label=${encodeURIComponent(periodLabel)}`);
}

export function createViolationCase(data) {
  return apiFetch("/violation-cases", { method: "POST", body: JSON.stringify(data) });
}

export function updateViolationCase(id, data) {
  return apiFetch(`/violation-cases/${id}`, { method: "PATCH", body: JSON.stringify(data) });
}

export function deleteViolationCase(id) {
  return apiFetch(`/violation-cases/${id}`, { method: "DELETE" });
}

// ---------- Lịch làm việc & nghỉ phép ----------
export function listMyLeaveDays() {
  return apiFetch("/leave-days/mine");
}

export function createLeaveDay(ngay_nghi, ghi_chu) {
  return apiFetch("/leave-days", { method: "POST", body: JSON.stringify({ ngay_nghi, ghi_chu }) });
}

// Leader (admin) duyệt / từ chối ngày nghỉ đăng ký quá hạn (chốt 23/11): quyetDinh = "duyet" | "tu_choi"
export function duyetLeaveDay(id, quyetDinh, lyDo) {
  return apiFetch(`/leave-days/${id}/duyet`, { method: "PATCH", body: JSON.stringify({ quyet_dinh: quyetDinh, ly_do: lyDo || null }) });
}

export function deleteLeaveDay(id) {
  return apiFetch(`/leave-days/${id}`, { method: "DELETE" });
}

export function listAllLeaveDays() {
  return apiFetch("/leave-days/all");
}

export function leaveDaysByDate(date) {
  return apiFetch(`/leave-days/by-date?date=${encodeURIComponent(date)}`);
}

// ---------- Quản lý phân quyền menu ----------
export function getMenuPermissionCatalog() {
  return apiFetch("/menu-permissions/catalog");
}

export function saveMenuPermissions(matrix) {
  return apiFetch("/menu-permissions", { method: "PUT", body: JSON.stringify({ matrix }) });
}

export function getMyAllowedMenus() {
  return apiFetch("/menu-permissions/mine");
}

// Sidebar + Layout đều cần danh sách này (Sidebar để ẩn/hiện menu, Layout
// để chặn vào thẳng URL) — cache trong bộ nhớ (reset khi đăng xuất/tải lại
// trang) để KHỎI gọi API lại mỗi lần chuyển trang, tránh chậm thêm 1 lượt
// round-trip mạng mỗi lần bấm menu (đã tối ưu độ trễ mạng ở nơi khác rồi).
let _allowedMenusCache = null;
export function getMyAllowedMenusCached() {
  if (_allowedMenusCache) return Promise.resolve(_allowedMenusCache);
  return getMyAllowedMenus().then((r) => {
    _allowedMenusCache = r;
    return r;
  });
}

// Các tác vụ gọi AI (import file, tổng hợp báo cáo) chạy NỀN trên server —
// request đầu chỉ trả về job_id ngay lập tức, tránh giữ 1 request mở quá lâu
// (Cloudflare/trình duyệt tự ngắt kết nối sau ~100s, báo "Failed to fetch"
// dù server vẫn đang xử lý). Hàm này tự hỏi lại (poll) cho tới khi xong.
async function pollJob(statusPath, { intervalMs = 3000, timeoutMs = 10 * 60 * 1000 } = {}) {
  const startedAt = Date.now();
  while (true) {
    const job = await apiFetch(statusPath);
    if (job.status === "done") return job.result;
    if (job.status === "error") throw new Error(job.error || "Xử lý thất bại");
    if (Date.now() - startedAt > timeoutMs) throw new Error("Quá thời gian chờ xử lý — thử lại sau");
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
}

// Up nhiều file (Excel/PDF/CSV/ảnh chụp màn hình) — AI tự đọc và tách thành
// từng case, tạo hàng loạt luôn (không cần nhập tay từng cái)
export async function importViolationCasesFiles(periodLabel, fileList) {
  const token = getToken();
  const formData = new FormData();
  formData.append("period_label", periodLabel);
  Array.from(fileList).forEach((f) => formData.append("files", f));

  const res = await fetch(`${API_URL}/violation-cases/import`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${res.status}`);
  }
  const { job_id } = await res.json();
  return pollJob(`/violation-cases/import/${job_id}`);
}

// Sinh báo cáo "Kiểm soát theo chủ đề" tự động từ các case đã ghi (chỉ admin/super_admin)
export function generateChuDeReport(periodLabel) {
  return apiFetch(`/reports/${periodLabel}/generate-chu-de`, { method: "POST" });
}

// Nhờ AI (Claude) tổng hợp + tự chọn cách trình bày — CHỈ trả bản nháp để
// xem trước, chưa lưu vào báo cáo (admin phải xác nhận lưu riêng)
export async function synthesizeChuDeReport(periodLabel) {
  const { job_id } = await apiFetch(`/reports/${periodLabel}/synthesize-chu-de`, { method: "POST" });
  return pollJob(`/reports/synthesize-chu-de-jobs/${job_id}`);
}

// Lưu bản nháp report_chu_de (sau khi xem trước, kể cả bản do AI tổng hợp)
export function updateReportChuDe(periodLabel, report_chu_de) {
  return apiFetch(`/reports/${periodLabel}`, {
    method: "PATCH",
    body: JSON.stringify({ report_chu_de }),
  });
}

// Đính kèm THẲNG file gốc (VD .pptx) cho "Báo cáo kiểm soát theo chủ đề" —
// giữ nguyên layout gốc, không qua xử lý gì (chốt 04/09, chỉ admin/super_admin).
export async function uploadReportChuDeFile(periodLabel, file, displayName) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  if (displayName) formData.append("display_name", displayName);
  const res = await fetch(`${API_URL}/reports/${periodLabel}/chu-de-file`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload file: ${res.status}`);
  }
  return res.json();
}

export function downloadReportChuDeFile(periodLabel, filename) {
  return downloadChuDeJobBlob(`/reports/${periodLabel}/chu-de-file`, filename || "bao_cao_chu_de.pptx");
}

export function deleteReportChuDeFile(periodLabel) {
  return apiFetch(`/reports/${periodLabel}/chu-de-file`, { method: "DELETE" });
}

// Render lại slide khi lần render lúc upload bị lỗi thoáng qua (admin)
export function retryRenderReportChuDeSlides(periodLabel) {
  return apiFetch(`/reports/${periodLabel}/chu-de-file/render-slides`, { method: "POST" });
}

// Ảnh slide cần header Authorization nên KHÔNG gán thẳng vào <img src> được
// (thẻ img không gửi kèm header) — fetch về dạng blob rồi tạo object URL.
// Nhớ URL.revokeObjectURL() khi không cần nữa (component SlideViewer tự lo).
export async function fetchReportChuDeSlideBlobUrl(periodLabel, slideNo) {
  const token = getToken();
  const res = await fetch(`${API_URL}/reports/${periodLabel}/chu-de-file/slides/${slideNo}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải ảnh slide: ${res.status}`);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

// ---------- Theo dõi chủ đề — job board (thay hẳn cơ chế quét dữ liệu cũ) ----------
// Mọi user đăng nhập xem được toàn bộ job; chỉ admin đăng/sửa/xóa job.

export function listChuDeJobs(thang) {
  const qs = thang ? `?thang=${encodeURIComponent(thang)}` : "";
  return apiFetch(`/chu-de-jobs${qs}`);
}

// Bộ chọn tháng (chốt 27/08) — danh sách tháng đã có job, mới nhất trước.
export function getChuDeJobMonths() {
  return apiFetch("/chu-de-jobs/months");
}

// Xuất data ra Excel (chốt 27/08) — chỉ admin/editor/super_admin (backend
// tự kiểm tra lại quyền). `thang` tuỳ chọn — xuất đúng theo bộ lọc đang xem.
export async function exportChuDeJobs(thang) {
  const token = getToken();
  const qs = thang ? `?thang=${encodeURIComponent(thang)}` : "";
  const res = await fetch(`${API_URL}/chu-de-jobs/export${qs}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải file: ${res.status}`);
  }
  const filename = filenameFromContentDisposition(res, "theo_doi_chu_de.xlsx");
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

// Upload dữ liệu Truy thu thực tế hàng tháng (admin) — mỗi tháng 1 bộ, up tháng nào thay đúng tháng đó.
export function getTruyThuStatus() {
  return apiFetch("/truy-thu/status");
}

export async function uploadTruyThu(thang, file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("thang", thang);
  formData.append("file", file);
  const res = await fetch(`${API_URL}/truy-thu/upload`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${res.status}`);
  }
  return res.json();
}

// Menu RIÊNG của Guest Account (chốt 26/10): "Thống kê Kiểm Kê" — chỉ shop ĐÃ KIỂM theo tháng (cả Long Châu + Vaccine).
export function thongKeKiemKeInfo() {
  return apiFetch("/thong-ke-kiem-ke/info");
}
export function thongKeKiemKePeriods() {
  return apiFetch("/thong-ke-kiem-ke/periods");
}
export function thongKeKiemKeDaKiem(period) {
  return apiFetch(`/thong-ke-kiem-ke/da-kiem?period=${encodeURIComponent(period)}`);
}

export function thongKeKiemKeSoLieuT12(thang) {
  return apiFetch(`/thong-ke-kiem-ke/so-lieu-t12?thang=${encodeURIComponent(thang)}`);
}
export async function thongKeKiemKeExport(payload) {
  const token = getToken();
  const res = await fetch(`${API_URL}/thong-ke-kiem-ke/export`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi xuất file: ${res.status}`);
  }
  const filename = filenameFromContentDisposition(res, "da_kiem.xlsx");
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

export function downloadTruyThuTemplate() {
  return downloadChuDeJobBlob("/truy-thu/template", "Mau_Truy_thu_thuc_te.xlsx");
}

export function lookupChuDeShop(q) {
  return apiFetch(`/chu-de-jobs/shop-lookup?q=${encodeURIComponent(q)}`);
}

// `files` (chốt 08/09) — mảng File, cho phép đính kèm NHIỀU file data
// check/job. Sửa job: files truyền vào là file MỚI, CỘNG DỒN vào danh
// sách đã có (không thay thế) — xoá 1 file lẻ dùng riêng
// deleteChuDeJobDataFile().
async function chuDeJobFormRequest(url, method, { ten_chu_de, vung, ma_shop, ten_shop, noi_dung_vi_pham, files }) {
  const token = getToken();
  const formData = new FormData();
  formData.append("ten_chu_de", ten_chu_de || "");
  formData.append("vung", vung || "");
  formData.append("ma_shop", ma_shop || "");
  formData.append("ten_shop", ten_shop || "");
  formData.append("noi_dung_vi_pham", noi_dung_vi_pham || "");
  (files || []).forEach((f) => formData.append("files", f));
  const res = await fetch(`${API_URL}${url}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}

export function createChuDeJob(data) {
  return chuDeJobFormRequest("/chu-de-jobs", "POST", data);
}

export function updateChuDeJob(id, data) {
  return chuDeJobFormRequest(`/chu-de-jobs/${id}`, "PUT", data);
}

export function deleteChuDeJob(id) {
  return apiFetch(`/chu-de-jobs/${id}`, { method: "DELETE" });
}

// Đăng NHIỀU job cùng lúc bằng file Excel (mẫu cột: Tên Chủ Đề | Vùng |
// Tên Shop | Nội Dung Vi Phạm) — KHÔNG đính kèm được file data cho từng
// dòng (khác đăng 1 job qua form, vẫn kèm được 1 file).
export async function bulkUploadChuDeJobs(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/chu-de-jobs/bulk-upload`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}

// Tải file mẫu (template) để đăng nhiều job cùng lúc (25/08) — đúng cột
// Tên Chủ Đề | Vùng | Tên Shop | Nội Dung Vi Phạm, kèm 1 dòng ví dụ.
export function downloadChuDeJobBulkUploadTemplate() {
  return downloadChuDeJobBlob("/chu-de-jobs/bulk-upload/template", "Mau_dang_chu_de_hang_loat.xlsx");
}

// File mẫu 10 sheet cho khối "Dữ liệu tham chiếu" ở "Tải lên dữ liệu"
// (chốt 27/08 lần 24).
export function downloadReferenceFilesTemplate() {
  return downloadChuDeJobBlob("/kiem-ke-thanh-ly/reference-files/template", "Mau_Du_lieu_tham_chieu.xlsx");
}

// File mẫu "Báo cáo kiểm kê (tháng)" (chốt 13/10) — mục Tải lên dữ liệu.
export function downloadKiemKeThangTemplate() {
  return downloadChuDeJobBlob("/reports/kiem-ke-thang/template", "bao-cao-kiem-ke-thang-TEMPLATE.xlsx");
}

// File mẫu "Danh sách shop" (chốt 28/08) — 2 cột bắt buộc (Mã Shop, Ngày
// mở bán) tô đỏ. Endpoint dùng JWT web chính (không qua bridge app1_).
export function downloadDanhSachShopTemplate() {
  return downloadChuDeJobBlob("/lichlamviec/v2/upload-danh-sach/template", "Mau_Danh_sach_shop.xlsx");
}

// supporterUserIds (tuỳ chọn, 25/08): id các KSNB được chọn thêm làm
// "người hỗ trợ" — 1 job giờ có thể nhiều người cùng nhận.
export function claimChuDeJob(id, supporterUserIds = []) {
  return apiFetch(`/chu-de-jobs/${id}/claim`, {
    method: "POST",
    body: JSON.stringify({ supporter_user_ids: supporterUserIds }),
  });
}

// Trả job về "Chưa nhận" (25/08, chỉ admin/editor) — dùng khi người đã
// nhận gặp rủi ro/không xử lý được, để người khác vào nhận lại.
export function unclaimChuDeJob(id) {
  return apiFetch(`/chu-de-jobs/${id}/unclaim`, { method: "POST" });
}

// Thêm người hỗ trợ cho job ĐÃ nhận (25/08) — chỉ người phụ trách chính
// hoặc admin/editor được gọi (backend tự kiểm tra lại quyền).
export function addChuDeJobSupporters(id, supporterUserIds) {
  return apiFetch(`/chu-de-jobs/${id}/add-supporters`, {
    method: "POST",
    body: JSON.stringify({ supporter_user_ids: supporterUserIds }),
  });
}

// Danh sách KSNB (mọi user đã đăng nhập) phục vụ popup chọn người hỗ trợ.
export function listKsnbForChuDe() {
  return apiFetch("/chu-de-jobs/ksnb-list");
}

// `ghi_chu` (chốt 07/09) — CHỈ append vào form khi caller CÓ truyền (kể
// cả chuỗi rỗng nghĩa là chủ động xoá) — không truyền (undefined) thì bỏ
// hẳn field này, backend hiểu là "giữ nguyên ghi chú cũ" (xem Form(None)
// trong routers/chu_de_jobs.py::complete_job). Áp dụng cho đúng luồng
// "điều chỉnh lại kết quả" và luồng "Có vi phạm" (ghi-nhan-case.js) —
// cả 2 gọi hàm này KHÔNG kèm ghi_chu, không được vô tình xoá mất.
export async function completeChuDeJob(id, { ket_qua_vi_pham, ghi_chu, file }) {
  const token = getToken();
  const formData = new FormData();
  formData.append("ket_qua_vi_pham", ket_qua_vi_pham || "");
  if (ghi_chu !== undefined) formData.append("ghi_chu", ghi_chu);
  if (file) formData.append("file", file);
  const res = await fetch(`${API_URL}/chu-de-jobs/${id}/complete`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}

async function downloadChuDeJobBlob(url, filename) {
  const token = getToken();
  const res = await fetch(`${API_URL}${url}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải file: ${res.status}`);
  }
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename || "file.xlsx";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

export function downloadChuDeJobFile(jobId, fileId, filename) {
  return downloadChuDeJobBlob(`/chu-de-jobs/${jobId}/files/${fileId}/download`, filename || "data_check.xlsx");
}

export function deleteChuDeJobDataFile(jobId, fileId) {
  return apiFetch(`/chu-de-jobs/${jobId}/files/${fileId}`, { method: "DELETE" });
}

export function downloadChuDeJobResultFile(id, filename) {
  return downloadChuDeJobBlob(`/chu-de-jobs/${id}/download-result`, filename || "ket_qua.xlsx");
}

// ---------- Theo dõi chủ đề Ver2 (chốt 03/09) — menu thử nghiệm, chỉ
// admin/super_admin dùng được. Bản sao các hàm ở trên, trỏ sang
// /chu-de-jobs-v2 (bảng riêng, không đụng dữ liệu thật). Tra cứu shop dùng
// CHUNG lookupChuDeShop() ở trên (không phụ thuộc dữ liệu job).
// Chốt 04/09 — bỏ tham số "nhom" (Long Châu/Vaccine), view chung. ----------

export function listChuDeJobsV2(thang, tenChuDe) {
  const params = new URLSearchParams();
  if (thang) params.set("thang", thang);
  if (tenChuDe) params.set("ten_chu_de", tenChuDe);
  const qs = params.toString();
  return apiFetch(`/chu-de-jobs-v2${qs ? `?${qs}` : ""}`);
}

export function getChuDeJobV2Months() {
  return apiFetch("/chu-de-jobs-v2/months");
}

// Chốt 06/09 — combo box "Tên chủ đề" (super_admin quản lý) + thống kê số
// case theo 3 tình trạng / mỗi tên, dùng cho popup "Chọn Tên chủ đề".
export function listChuDeTopicsV2() {
  return apiFetch("/chu-de-jobs-v2/topics");
}

export function createChuDeTopicV2(tenChuDe) {
  return apiFetch("/chu-de-jobs-v2/topics", { method: "POST", body: JSON.stringify({ ten_chu_de: tenChuDe }) });
}

export function deleteChuDeTopicV2(id) {
  return apiFetch(`/chu-de-jobs-v2/topics/${id}`, { method: "DELETE" });
}

export function getChuDeTopicV2Stats(thang) {
  const qs = thang ? `?thang=${encodeURIComponent(thang)}` : "";
  return apiFetch(`/chu-de-jobs-v2/topics/stats${qs}`);
}

export async function exportChuDeJobsV2(thang, tenChuDe) {
  const token = getToken();
  const params = new URLSearchParams();
  if (thang) params.set("thang", thang);
  if (tenChuDe) params.set("ten_chu_de", tenChuDe);
  const qs = params.toString();
  const res = await fetch(`${API_URL}/chu-de-jobs-v2/export${qs ? `?${qs}` : ""}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải file: ${res.status}`);
  }
  const filename = filenameFromContentDisposition(res, "theo_doi_chu_de_v2.xlsx");
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

async function chuDeJobV2FormRequest(url, method, { ten_chu_de, loai_vi_pham, vung, ma_shop, ten_shop, noi_dung_vi_pham, file }) {
  const token = getToken();
  const formData = new FormData();
  formData.append("ten_chu_de", ten_chu_de || "");
  formData.append("loai_vi_pham", loai_vi_pham || "");
  formData.append("vung", vung || "");
  formData.append("ma_shop", ma_shop || "");
  formData.append("ten_shop", ten_shop || "");
  formData.append("noi_dung_vi_pham", noi_dung_vi_pham || "");
  if (file) formData.append("file", file);
  const res = await fetch(`${API_URL}${url}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}

export function createChuDeJobV2(data) {
  return chuDeJobV2FormRequest("/chu-de-jobs-v2", "POST", data);
}

export function updateChuDeJobV2(id, data) {
  return chuDeJobV2FormRequest(`/chu-de-jobs-v2/${id}`, "PUT", data);
}

export function deleteChuDeJobV2(id) {
  return apiFetch(`/chu-de-jobs-v2/${id}`, { method: "DELETE" });
}

export async function bulkUploadChuDeJobsV2(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/chu-de-jobs-v2/bulk-upload`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}

export function downloadChuDeJobV2BulkUploadTemplate() {
  return downloadChuDeJobBlob("/chu-de-jobs-v2/bulk-upload/template", "Mau_dang_chu_de_hang_loat_Ver2.xlsx");
}

// Chốt 14/10 — điều chỉnh kết quả task ĐÃ Hoàn tất (chỉ admin): danh sách phiếu vi phạm
// liên kết qua Mã phiếu + đổi "Có vi phạm" -> "Không vi phạm" (xoá các phiếu đó).
// Chốt 15/10 — cảnh báo phân việc (chỉ admin): NV có Quyền Kiểm Kê chưa nhận task nào / nhận task quá 5 ngày.
export function getChuDeV2StaffOverview() {
  return apiFetch("/chu-de-jobs-v2/staff-overview");
}

export function getChuDeJobV2LinkedCases(id) {
  return apiFetch(`/chu-de-jobs-v2/${id}/linked-cases`);
}

export function adjustChuDeJobV2ToKhongViPham(id) {
  return apiFetch(`/chu-de-jobs-v2/${id}/adjust-to-khong-vi-pham`, { method: "POST" });
}

export function claimChuDeJobV2(id, supporterUserIds = []) {
  return apiFetch(`/chu-de-jobs-v2/${id}/claim`, {
    method: "POST",
    body: JSON.stringify({ supporter_user_ids: supporterUserIds }),
  });
}

// Chốt 10/11 — cập nhật Tiến độ task đang xử lý (người xử lý hoặc admin).
export function updateChuDeJobV2TienDo(id, tienDo) {
  return apiFetch(`/chu-de-jobs-v2/${id}/tien-do`, {
    method: "POST",
    body: JSON.stringify({ tien_do: tienDo }),
  });
}

export function unclaimChuDeJobV2(id) {
  return apiFetch(`/chu-de-jobs-v2/${id}/unclaim`, { method: "POST" });
}

export function addChuDeJobV2Supporters(id, supporterUserIds) {
  return apiFetch(`/chu-de-jobs-v2/${id}/add-supporters`, {
    method: "POST",
    body: JSON.stringify({ supporter_user_ids: supporterUserIds }),
  });
}

export function listKsnbForChuDeV2() {
  return apiFetch("/chu-de-jobs-v2/ksnb-list");
}

// Chốt 23/09 — thêm ghi_chu (khớp bản gốc completeChuDeJob ở trên): chỉ
// append khi caller CÓ truyền (kể cả chuỗi rỗng = chủ động xoá), không
// truyền thì bỏ hẳn field, backend hiểu là giữ nguyên ghi chú cũ.
export async function completeChuDeJobV2(id, { ket_qua_vi_pham, ghi_chu, file }) {
  const token = getToken();
  const formData = new FormData();
  formData.append("ket_qua_vi_pham", ket_qua_vi_pham || "");
  if (ghi_chu !== undefined) formData.append("ghi_chu", ghi_chu);
  if (file) formData.append("file", file);
  const res = await fetch(`${API_URL}/chu-de-jobs-v2/${id}/complete`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}

export function downloadChuDeJobV2File(id, filename) {
  return downloadChuDeJobBlob(`/chu-de-jobs-v2/${id}/download`, filename || "data_check.xlsx");
}

export function downloadChuDeJobV2ResultFile(id, filename) {
  return downloadChuDeJobBlob(`/chu-de-jobs-v2/${id}/download-result`, filename || "ket_qua.xlsx");
}

// ---------- Ghi nhận case vi phạm Ver2 (chốt 06/09) — menu thử nghiệm,
// chỉ admin/super_admin dùng được. Bảng riêng vi_pham_cases_v2, ĐỘC LẬP
// với "Theo dõi chủ đề Ver2" ở trên dù cùng nhóm menu thử nghiệm. ----------

export function listViPhamCasesV2() {
  return apiFetch("/ghi-nhan-case-v2");
}

// `files` (chốt 06/09 lần 6) — mảng File, cho phép đính kèm NHIỀU file/case.
// Sửa case: files truyền vào là file MỚI, CỘNG DỒN vào danh sách đã có
// (không thay thế) — xoá 1 file lẻ dùng riêng deleteViPhamCaseV2File().
async function viPhamCaseV2FormRequest(url, method, {
  chu_de_vi_pham, loai_vi_pham, ma_shop, ten_shop, vung, nhan_vien_ds,
  dien_giai_vi_pham, gia_tri_vi_pham, sl_so_vi_pham, trang_thai, hinh_thuc_ky_luat, gia_tri_phat, files,
  job_id,
}) {
  const token = getToken();
  const formData = new FormData();
  formData.append("chu_de_vi_pham", chu_de_vi_pham || "");
  formData.append("loai_vi_pham", loai_vi_pham || "");
  formData.append("ma_shop", ma_shop || "");
  formData.append("ten_shop", ten_shop || "");
  formData.append("vung", vung || "");
  // Chốt 31/12 — nhiều nhân viên vi phạm; "[]" = xóa hết.
  formData.append("nhan_vien_ds", JSON.stringify((nhan_vien_ds || []).map(({ _k, _tt, ...p }) => p)));
  formData.append("dien_giai_vi_pham", dien_giai_vi_pham || "");
  formData.append("gia_tri_vi_pham", gia_tri_vi_pham || "");
  formData.append("sl_so_vi_pham", sl_so_vi_pham || "");
  formData.append("trang_thai", trang_thai || "dang_xu_ly");
  formData.append("hinh_thuc_ky_luat", hinh_thuc_ky_luat || "");
  formData.append("gia_tri_phat", gia_tri_phat || "");
  // Chốt 13/10 — id task Theo dõi chủ đề Ver2 (luồng "Có vi phạm"): backend tự tra Mã phiếu của task.
  if (job_id) formData.append("job_id", String(job_id));
  (files || []).forEach((f) => formData.append("files", f));
  const res = await fetch(`${API_URL}${url}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}

export function timNhanVienViPham(q) {
  return apiFetch(`/ghi-nhan-case-v2/nhan-vien?q=${encodeURIComponent(q)}`);
}

export function createViPhamCaseV2(data) {
  return viPhamCaseV2FormRequest("/ghi-nhan-case-v2", "POST", data);
}

export function updateViPhamCaseV2(id, data) {
  return viPhamCaseV2FormRequest(`/ghi-nhan-case-v2/${id}`, "PUT", data);
}

export function deleteViPhamCaseV2(id) {
  return apiFetch(`/ghi-nhan-case-v2/${id}`, { method: "DELETE" });
}

// Tải TOÀN BỘ case vi phạm đã ghi nhận ra Excel (tên file do server đặt, có ngày giờ cập nhật)
export function downloadViPhamCasesV2Excel() {
  return downloadChuDeJobBlob("/ghi-nhan-case-v2/export", "Case vi pham.xlsx");
}

export function downloadViPhamCaseV2File(caseId, fileId, filename) {
  return downloadChuDeJobBlob(`/ghi-nhan-case-v2/${caseId}/files/${fileId}/download`, filename || "dinh_kem");
}

export function deleteViPhamCaseV2File(caseId, fileId) {
  return apiFetch(`/ghi-nhan-case-v2/${caseId}/files/${fileId}`, { method: "DELETE" });
}

export function listActivities() {
  return apiFetch("/activities");
}

// ---------- Chat nhóm ----------

export function getChatWsUrl() {
  const token = getToken();
  const wsBase = API_URL.replace(/^http/, "ws"); // http->ws, https->wss
  return `${wsBase}/chat/ws?token=${encodeURIComponent(token || "")}`;
}

export function listChatGroups() {
  return apiFetch("/chat/groups");
}

export function getChatGroupMembers(groupId) {
  return apiFetch(`/chat/groups/${groupId}/members`);
}

export function listChatMessages(groupId, beforeId) {
  const q = beforeId ? `?before_id=${beforeId}` : "";
  return apiFetch(`/chat/groups/${groupId}/messages${q}`);
}

async function chatFormRequest(url, method, formData) {
  const token = getToken();
  const res = await fetch(`${API_URL}${url}`, {
    method,
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}

export function sendChatMessage(groupId, { content, file, replyToId }) {
  const formData = new FormData();
  formData.append("content", content || "");
  if (file) formData.append("file", file);
  if (replyToId) formData.append("reply_to_id", replyToId);
  return chatFormRequest(`/chat/groups/${groupId}/messages`, "POST", formData);
}

export function createChatGroup({ name, memberIds }) {
  const formData = new FormData();
  formData.append("name", name);
  formData.append("member_ids", (memberIds || []).join(","));
  return chatFormRequest("/chat/groups", "POST", formData);
}

export function updateChatGroup(groupId, { name, memberIds }) {
  const formData = new FormData();
  if (name !== undefined) formData.append("name", name);
  if (memberIds !== undefined) formData.append("member_ids", memberIds.join(","));
  return chatFormRequest(`/chat/groups/${groupId}`, "PATCH", formData);
}

export function deleteChatGroup(groupId) {
  return apiFetch(`/chat/groups/${groupId}`, { method: "DELETE" });
}

export function downloadChatMessageFile(messageId, filename) {
  return downloadChuDeJobBlob(`/chat/messages/${messageId}/file`, filename || "file");
}

export function reactToChatMessage(messageId, emoji) {
  const formData = new FormData();
  formData.append("emoji", emoji);
  return chatFormRequest(`/chat/messages/${messageId}/react`, "POST", formData);
}

export function getMyChatNickname() {
  return apiFetch("/chat/my-nickname");
}

export function updateMyChatNickname({ nickname, enabled }) {
  const formData = new FormData();
  formData.append("nickname", nickname || "");
  formData.append("enabled", enabled ? "true" : "false");
  return chatFormRequest("/chat/my-nickname", "PATCH", formData);
}

// Ảnh cần hiển thị TRỰC TIẾP trong khung chat (không phải tải về) — endpoint
// file yêu cầu Header Authorization nên không gán thẳng được vào <img src>,
// phải tự fetch kèm token rồi tạo blob URL cho <img> dùng.
export async function fetchChatMessageImageUrl(messageId) {
  const token = getToken();
  const res = await fetch(`${API_URL}/chat/messages/${messageId}/file`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Lỗi tải ảnh: ${res.status}`);
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export function createActivity(data) {
  return apiFetch("/activities", { method: "POST", body: JSON.stringify(data) });
}

export function updateActivity(id, data) {
  return apiFetch(`/activities/${id}`, { method: "PUT", body: JSON.stringify(data) });
}

export function deleteActivity(id) {
  return apiFetch(`/activities/${id}`, { method: "DELETE" });
}

// ---------- Quản lý tài khoản đăng nhập (chỉ admin/super_admin) ----------

export function listUsers() {
  return apiFetch("/users");
}

export function createUserAccount(data) {
  return apiFetch("/users", { method: "POST", body: JSON.stringify(data) });
}

// Tài khoản Guest Account (chốt 26/10) — tab riêng trong Quản lý tài khoản, chỉ super_admin.
export function listGuestAccounts() {
  return apiFetch("/users/guests");
}

export function createGuestAccount(data) {
  return apiFetch("/users/guests", { method: "POST", body: JSON.stringify(data) });
}

// Tab "Danh sách tài khoản LAB" (chốt 20/11): tài khoản LAB (nhận hàng) + Admin Lab (quản lý LAB)
export function listLabAccounts() {
  return apiFetch("/users/labs");
}

export function createLabAccount(data) {
  return apiFetch("/users/labs", { method: "POST", body: JSON.stringify(data) });
}

export function updateUserAccount(id, data) {
  return apiFetch(`/users/${id}`, { method: "PATCH", body: JSON.stringify(data) });
}

export function deleteUserAccount(id) {
  return apiFetch(`/users/${id}`, { method: "DELETE" });
}

// Ai có sinh nhật trong D-2..D — mọi người đăng nhập đều gọi được (popup góc phải dưới).
export function listUpcomingBirthdays() {
  return apiFetch("/users/birthdays-upcoming");
}

export function exportUsersExcel() {
  return downloadChuDeJobBlob("/users/export-excel", "danh_sach_tai_khoan.xlsx");
}

// Danh sách nhân sự có quyền Kiểm Kê — dùng cho nút "Load danh sách KSNB"
// ở Phân công KSNB kiểm kê (thay cho phải upload Excel mỗi lần).
export function listKiemKeStaff() {
  return apiFetch("/users/kiem-ke-staff");
}

// ---------- Upload file Excel tạm (chỉ admin/super_admin, chờ PC xử lý) ----------

export async function uploadPendingFile(uploadType, note, file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);

  const params = new URLSearchParams({ upload_type: uploadType, note: note || "" });
  const res = await fetch(`${API_URL}/pending-uploads?${params.toString()}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${res.status}`);
  }
  return res.json();
}

export function listPendingUploads() {
  return apiFetch("/pending-uploads");
}

// ---------- Báo cáo kiểm kê tháng: upload là xử lý NGAY, không qua PC ----------
export async function uploadKiemKeThangReport(periodLabel, file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("period_label", periodLabel);
  formData.append("file", file);

  const res = await fetch(`${API_URL}/reports/upload-excel`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });

  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${res.status}`);
  }
  return res.json();
}

export function deletePendingUpload(id) {
  return apiFetch(`/pending-uploads/${id}`, { method: "DELETE" });
}

// ---------- Dữ liệu Lũy Kế (chốt 27/08, thêm chiều tháng lần 2) — mỗi
// tháng 1 bộ data riêng, up tháng nào chỉ xóa/ghi đúng tháng đó ----------
export function getLuyKeStatus() {
  return apiFetch("/luy-ke/status");
}

export async function uploadLuyKe(thang, file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("thang", thang);
  formData.append("file", file);
  const res = await fetch(`${API_URL}/luy-ke/upload`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${res.status}`);
  }
  return res.json();
}

// ---------- Hỗ trợ xử lý tồn kho thanh lý (kiểm kê cận date) ----------

// Trạng thái các file tham chiếu (chỉ admin/super_admin)
export function getKiemKeThanhLyReferenceFiles() {
  return apiFetch("/kiem-ke-thanh-ly/reference-files");
}

// Upload/thay thế 1 file tham chiếu: "nganh_loai" | "quydinh_can_date" | "gia_ban" | "kiemke_parquet"
export async function uploadKiemKeThanhLyReferenceFile(key, file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/kiem-ke-thanh-ly/reference-files/${key}`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${res.status}`);
  }
  return res.json();
}

// Up file tồn kho -> chạy nền -> poll -> trả về { blob, filename } file Excel
// kết quả để tải về (filename do backend gợi ý, theo tên shop + ngày xử lý).
export async function checkKiemKeCanDate(file, allShops = false) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  formData.append("all_shops", allShops ? "true" : "false"); // chốt 07/12: tick "Xử lý toàn bộ shop trong file"
  const startRes = await fetch(`${API_URL}/kiem-ke-thanh-ly/check-can-date`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!startRes.ok) {
    const body = await startRes.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${startRes.status}`);
  }
  const { job_id } = await startRes.json();

  const startedAt = Date.now();
  while (true) {
    const job = await apiFetch(`/kiem-ke-thanh-ly/check-can-date/${job_id}`);
    if (job.status === "done") {
      const bin = atob(job.result.excel_base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      return { blob, filename: job.result.filename || `KetQua_KiemKeCanDate_${file.name.replace(/\.[^.]+$/, "")}.xlsx` };
    }
    if (job.status === "error") throw new Error(job.error || "Xử lý thất bại");
    if (Date.now() - startedAt > 10 * 60 * 1000) throw new Error("Quá thời gian chờ xử lý — thử lại sau");
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

// Hỗ trợ kiểm kê shop VX (25/08) — up file tồn kho thô -> chạy nền -> poll
// -> trả về { files, stats } (files = mảng { filename, blob } — 3 file
// .xlsx riêng từng sheet VPKM/VTYT/VX, KHÔNG đóng gói zip, để trigger 3
// lượt tải liên tiếp chỉ từ 1 lần bấm nút; stats = {"Kiểm Kê VPKM",
// "Kiểm Kê VX", "Kiểm kê VTYT"}: số dòng mỗi sheet)
export async function processHoTroVx(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const startRes = await fetch(`${API_URL}/kiem-ke-thanh-ly/ho-tro-vx`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!startRes.ok) {
    const body = await startRes.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${startRes.status}`);
  }
  const { job_id } = await startRes.json();

  const startedAt = Date.now();
  while (true) {
    const job = await apiFetch(`/kiem-ke-thanh-ly/ho-tro-vx/${job_id}`);
    if (job.status === "done") {
      const files = (job.result.files || []).map(({ filename, content_base64 }) => {
        const bin = atob(content_base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        return { filename, blob };
      });
      return { files, stats: job.result.stats || {} };
    }
    if (job.status === "error") throw new Error(job.error || "Xử lý thất bại");
    if (Date.now() - startedAt > 10 * 60 * 1000) throw new Error("Quá thời gian chờ xử lý — thử lại sau");
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

// Tổng hợp BCKS TTTC (25/08) — up 1-3 file kiểm kê VX đã kiểm kê thật ->
// chạy nền -> poll -> trả về { files } (files = mảng { filename, blob } —
// LUÔN có file báo cáo tổng hợp (tối đa 4 sheet: tối đa 3 sheet kiểm kê
// đã ráp + 1 sheet Tổng hợp BCKS); kèm thêm file "Import NKXK" thứ 2 nếu
// có dòng Chênh lệch khác 0 ở sheet VPKM/VTYT — tải cả 2 cùng lúc)
export async function tongHopBcksTttc(files) {
  const token = getToken();
  const formData = new FormData();
  for (const f of files) formData.append("files", f);
  const startRes = await fetch(`${API_URL}/kiem-ke-thanh-ly/tong-hop-bcks-tttc`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!startRes.ok) {
    const body = await startRes.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${startRes.status}`);
  }
  const { job_id } = await startRes.json();

  const startedAt = Date.now();
  while (true) {
    const job = await apiFetch(`/kiem-ke-thanh-ly/tong-hop-bcks-tttc/${job_id}`);
    if (job.status === "done") {
      const files = (job.result.files || []).map(({ filename, content_base64 }) => {
        const bin = atob(content_base64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
        return { filename, blob };
      });
      return { files };
    }
    if (job.status === "error") throw new Error(job.error || "Xử lý thất bại");
    if (Date.now() - startedAt > 10 * 60 * 1000) throw new Error("Quá thời gian chờ xử lý — thử lại sau");
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

// Up file "kết quả kiểm kê thanh lý" -> chạy nền -> poll -> trả về { blob, soDong }
// (file import Xuất Khác Tính Giá Trị, từ các dòng có Số lượng truy thu > 0)
export async function capNhatKetQuaKiemKe(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const startRes = await fetch(`${API_URL}/kiem-ke-thanh-ly/cap-nhat-ket-qua`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!startRes.ok) {
    const body = await startRes.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${startRes.status}`);
  }
  const { job_id } = await startRes.json();

  const startedAt = Date.now();
  while (true) {
    const job = await apiFetch(`/kiem-ke-thanh-ly/cap-nhat-ket-qua/${job_id}`);
    if (job.status === "done") {
      const bin = atob(job.result.excel_base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      return { blob, soDong: job.result.so_dong };
    }
    if (job.status === "error") throw new Error(job.error || "Xử lý thất bại");
    if (Date.now() - startedAt > 10 * 60 * 1000) throw new Error("Quá thời gian chờ xử lý — thử lại sau");
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

// Tổng hợp Báo cáo Kiểm Soát Sau Kiểm Kê — điền sheet KIEM KE từ file Xuất
// Khác - Nhập Khác (bắt buộc) + sheet THANH LY từ file kết quả kiểm kê
// thanh lý (tuỳ chọn — có thì gộp, không thì bỏ qua sheet đó).
export async function tongHopBcksFromXknk(file, thanhLyFile, boQuaKhoCon = false) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  if (thanhLyFile) formData.append("thanh_ly_file", thanhLyFile);
  if (boQuaKhoCon) formData.append("bo_qua_kho_con", "1"); // chốt 15/10: bỏ qua kiểm tra đủ kho con 010/030
  const startRes = await fetch(`${API_URL}/kiem-ke-thanh-ly/tong-hop-bcks`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!startRes.ok) {
    const body = await startRes.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${startRes.status}`);
  }
  const { job_id } = await startRes.json();

  const startedAt = Date.now();
  while (true) {
    const job = await apiFetch(`/kiem-ke-thanh-ly/tong-hop-bcks/${job_id}`);
    if (job.status === "done") {
      const bin = atob(job.result.excel_base64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const blob = new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      return {
        blob,
        soDong: job.result.so_dong,
        soDongThieuGia: job.result.so_dong_thieu_gia,
        soDongGoc: job.result.so_dong_goc,
        soDongCatLieu: job.result.so_dong_cat_lieu,
        soDongThanhLy: job.result.so_dong_thanh_ly,
        tenFile: job.result.ten_file,
      };
    }
    if (job.status === "error") throw new Error(job.error || "Xử lý thất bại");
    if (Date.now() - startedAt > 10 * 60 * 1000) throw new Error("Quá thời gian chờ xử lý — thử lại sau");
    await new Promise((resolve) => setTimeout(resolve, 2000));
  }
}

// ---------- Nhật ký hoạt động (chỉ admin/super_admin) ----------

export function getActivityLogSummary(date) {
  return apiFetch(`/activity-log/summary${date ? `?date=${encodeURIComponent(date)}` : ""}`);
}

// Ghi log "user mở menu" (chốt 25/11) — gọi từ _app.js mỗi lần đổi trang. Dùng fetch trần (không qua apiFetch) để lỗi/401
// của việc ghi log KHÔNG BAO GIỜ làm văng phiên hay hiện thông báo lỗi; mọi lỗi đều bỏ qua.
export function logMenuView(path) {
  const token = getToken();
  if (!token || !path) return;
  try {
    fetch(`${API_URL}/activity-log/menu-view`, {
      method: "POST",
      keepalive: true,
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify({ path }),
    }).catch(() => {});
  } catch (e) {}
}

// Popup bấm tên user ở tab "Theo ngày": toàn bộ hành động của user trong 1 ngày (theo user_id, hoặc email nếu tài khoản đã xoá).
export function getActivityUserDay({ userId, email, date }) {
  const qs = new URLSearchParams();
  if (userId != null) qs.set("user_id", userId);
  else if (email) qs.set("email", email);
  if (date) qs.set("date", date);
  return apiFetch(`/activity-log/user-day?${qs.toString()}`);
}

// Nhật ký + thống kê tài khoản Guest (chốt 26/10) — chỉ super_admin.
export function getGuestActivityStats(days = 30) {
  return apiFetch(`/activity-log/guest/stats?days=${encodeURIComponent(days)}`);
}
export function getGuestActivityEvents({ days = 30, userId, limit = 200, offset = 0 } = {}) {
  const qs = new URLSearchParams({ days, limit, offset });
  if (userId) qs.set("user_id", userId);
  return apiFetch(`/activity-log/guest/events?${qs.toString()}`);
}

export function getLoginDays(userId, page = 1, pageSize = 30) {
  return apiFetch(`/activity-log/login-days?user_id=${encodeURIComponent(userId)}&page=${page}&page_size=${pageSize}`);
}

// Giám sát GPS (chốt 17/11) — chỉ super_admin
export function getGpsRoute(imei, dateFrom, dateTo) {
  return apiFetch(`/gps/route?imei=${encodeURIComponent(imei)}&date_from=${dateFrom}&date_to=${dateTo}`);
}

export function getGpsLatest() {
  return apiFetch("/gps/latest");
}

export function saveGpsConfig(body) {
  return apiFetch("/gps/config", { method: "PUT", body: JSON.stringify(body) });
}

export function deleteGpsConfig() {
  return apiFetch("/gps/config", { method: "DELETE" });
}

export function syncGpsNow() {
  return apiFetch("/gps/sync", { method: "POST" });
}

export function getNoLoginUsers(days) {
  return apiFetch(`/activity-log/no-login?days=${encodeURIComponent(days || 3)}`);
}

export function getInactiveUsers(days) {
  return apiFetch(`/activity-log/inactive?days=${encodeURIComponent(days || 3)}`);
}

// ---------- Gửi mail BCKS (tự phục vụ — mọi user đăng nhập) ----------
// NV KSNB đính kèm thẳng file báo cáo kiểm soát ĐÃ HOÀN CHỈNH (3 sheet:
// Tổng hợp BCKS / Kiểm Kê Hàng Hóa / Kiểm kê Thanh Lý) — không xử lý gì
// thêm, chỉ đọc shop từ file để tra người nhận rồi soạn mail xem trước.

// Email gửi đi + mật khẩu ứng dụng là bảo mật CÁ NHÂN của từng NV KSNB —
// mỗi người tự nhập 1 lần, dùng lại cho các lần gửi sau; đổi thì bấm cập
// nhật lại. Server không bao giờ trả mật khẩu về, chỉ trả trạng thái.
export async function getMySmtpCredential() {
  const token = getToken();
  const res = await fetch(`${API_URL}/gui-mail-bcks/my-smtp-credential`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải cấu hình email gửi: ${res.status}`);
  }
  return res.json();
}

export async function saveMySmtpCredential(senderEmail, appPassword) {
  const token = getToken();
  const formData = new FormData();
  formData.append("sender_email", senderEmail);
  formData.append("app_password", appPassword);
  const res = await fetch(`${API_URL}/gui-mail-bcks/my-smtp-credential`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi lưu cấu hình email gửi: ${res.status}`);
  }
  return res.json();
}

export async function previewGuiMailBcks(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/gui-mail-bcks/preview`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi xem trước: ${res.status}`);
  }
  return res.json();
}

export async function sendGuiMailBcks(file, { to, cc, subject, greeting, signature }) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  formData.append("to", to);
  formData.append("cc", cc || "");
  formData.append("subject", subject);
  formData.append("greeting", greeting);
  formData.append("signature", signature);
  const res = await fetch(`${API_URL}/gui-mail-bcks/send`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || `Lỗi gửi mail: ${res.status}`);
  }
  return res.json();
}

// ---------- Gửi mail BCKS (OAuth) — đăng nhập Microsoft thay mật khẩu ứng dụng (chốt 16/11) ----------

export function getMsOauthStatus() {
  return apiFetch("/gui-mail-bcks-oauth/status");
}
export function getMsOauthConnectUrl() {
  return apiFetch("/gui-mail-bcks-oauth/connect-url");
}
export function disconnectMsOauth() {
  return apiFetch("/gui-mail-bcks-oauth/disconnect", { method: "POST" });
}

export async function previewGuiMailBcksOauth(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/gui-mail-bcks-oauth/preview`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi xem trước: ${res.status}`);
  }
  return res.json();
}

function _mailForm(file, f) {
  const formData = new FormData();
  formData.append("file", file);
  formData.append("to", f.to || "");
  formData.append("cc", f.cc || "");
  formData.append("subject", f.subject || "");
  if (f.greeting != null) formData.append("greeting", f.greeting);
  if (f.signature != null) formData.append("signature", f.signature);
  return formData;
}

// Tạo mail nháp .eml (chốt 17/11) — trả { blob, filename }; người dùng mở bằng Outlook rồi bấm Gửi.
export async function taoEmlGuiMailBcks(file, { to, cc, subject, greeting, signature }) {
  const token = getToken();
  const res = await fetch(`${API_URL}/gui-mail-bcks-oauth/eml`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: _mailForm(file, { to, cc, subject, greeting, signature }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tạo mail: ${res.status}`);
  }
  const blob = await res.blob();
  const cd = res.headers.get("Content-Disposition") || "";
  const m = cd.match(/filename\*=UTF-8''([^;]+)/i);
  return { blob, filename: m ? decodeURIComponent(m[1]) : "Mail_BCKS.eml" };
}

// Người dùng báo đã bấm Gửi trong Outlook -> ghi nhận Đã kiểm + log kết quả.
export async function xacNhanDaGuiMailBcks(file, { to, cc, subject }) {
  const token = getToken();
  const res = await fetch(`${API_URL}/gui-mail-bcks-oauth/xac-nhan-da-gui`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: _mailForm(file, { to, cc, subject }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi ghi nhận: ${res.status}`);
  }
  return res.json();
}

export async function sendGuiMailBcksOauth(file, { to, cc, subject, greeting, signature }) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  formData.append("to", to);
  formData.append("cc", cc || "");
  formData.append("subject", subject);
  formData.append("greeting", greeting);
  formData.append("signature", signature);
  const res = await fetch(`${API_URL}/gui-mail-bcks-oauth/send`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody.detail || `Lỗi gửi mail: ${res.status}`);
  }
  return res.json();
}

// ---------- Đề xuất kiểm kê (admin/editor/super_admin) ----------

export function lookupDeXuatShop(q) {
  return apiFetch(`/de-xuat-kiem-ke/shop-lookup?q=${encodeURIComponent(q)}`);
}
export function listDeXuatShops() {
  return apiFetch("/de-xuat-kiem-ke/shops");
}
export function createDeXuatShop(payload) {
  return apiFetch("/de-xuat-kiem-ke/shops", { method: "POST", body: JSON.stringify(payload) });
}
export function deleteDeXuatShop(id) {
  return apiFetch(`/de-xuat-kiem-ke/shops/${id}`, { method: "DELETE" });
}
// Import nhiều shop cùng lúc bằng Excel (25/08) — chỉ bắt buộc Mã Shop,
// Tên Shop trong file chỉ tham khảo (hệ thống tự tra lại theo Mã Shop).
export function downloadDeXuatShopBulkImportTemplate() {
  return downloadChuDeJobBlob("/de-xuat-kiem-ke/shops/bulk-import/template", "Mau_de_xuat_shop_kiem_ke_hang_loat.xlsx");
}
export async function bulkImportDeXuatShops(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/de-xuat-kiem-ke/shops/bulk-import`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}
export function listDeXuatKsnb() {
  return apiFetch("/de-xuat-kiem-ke/ksnb");
}
export function createDeXuatKsnb(payload) {
  return apiFetch("/de-xuat-kiem-ke/ksnb", { method: "POST", body: JSON.stringify(payload) });
}
export function downloadDeXuatKiemKe() {
  return downloadChuDeJobBlob("/de-xuat-kiem-ke/export", "De_xuat_kiem_ke.xlsx");
}
export function deleteDeXuatKsnb(id) {
  return apiFetch(`/de-xuat-kiem-ke/ksnb/${id}`, { method: "DELETE" });
}

// ---------- Tự khai báo "KSNB kiểm kê trực tiếp" (03/09) — mọi user đăng
// nhập tự khai ở "Lịch làm việc & nghỉ phép", đẩy thẳng vào cùng bảng với
// "Đề xuất kiểm kê" -> "Đề xuất KSNB kiểm kê trực tiếp" (khác endpoint
// admin ở trên — KHÔNG cần quyền Admin/Editor). ----------
export function listMyDeXuatKsnb() {
  return apiFetch("/de-xuat-kiem-ke/ksnb/self");
}
export function upsertMyDeXuatKsnb(payload) {
  return apiFetch("/de-xuat-kiem-ke/ksnb/self", { method: "POST", body: JSON.stringify(payload) });
}
export function deleteMyDeXuatKsnb(id) {
  return apiFetch(`/de-xuat-kiem-ke/ksnb/self/${id}`, { method: "DELETE" });
}

// ---------- "Hỗ trợ shop" > tab "Hỗ trợ check lệch tồn VX" (chốt 09/09).
// Nhóm "quản lý phiếu" — cần đăng nhập (menu dành cho mọi role). Nhóm
// "public" — KHÔNG cần đăng nhập (dùng bởi trang công khai
// pages/kiem-tra-ton/[token].js, apiFetch tự bỏ qua header Authorization
// khi không có token trong localStorage nên tái dùng được luôn). ----------
// Chốt 09/09 lần 4 — BỎ tạo phiếu bằng tay (dán text qua form), CHỈ còn
// tạo phiếu qua import Excel (importCheckLechTonVxExcel bên dưới).
export function downloadCheckLechTonVxTemplate() {
  return downloadChuDeJobBlob("/check-lech-ton-vx/phieu/template", "Mau_check_lech_ton_VX.xlsx");
}
// Import phiếu từ file Excel (VD "Barcode <mã shop>.xlsx", cột Mã Shop/Tên
// Shop/Tên SP/Code) — trả về MẢNG phiếu (file gộp nhiều shop thì tạo
// nhiều phiếu cùng lúc). multipart/form-data nên KHÔNG dùng apiFetch
// (set sẵn Content-Type: application/json) — cùng pattern uploadAvatar.
export async function importCheckLechTonVxExcel(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/check-lech-ton-vx/phieu/import-excel`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}
export function listCheckLechTonVxPhieu() {
  return apiFetch("/check-lech-ton-vx/phieu");
}
export function getCheckLechTonVxPhieu(id) {
  return apiFetch(`/check-lech-ton-vx/phieu/${id}`);
}
export function reopenCheckLechTonVxPhieu(id) {
  return apiFetch(`/check-lech-ton-vx/phieu/${id}/mo-lai`, { method: "POST" });
}
export function deleteCheckLechTonVxPhieu(id) {
  return apiFetch(`/check-lech-ton-vx/phieu/${id}`, { method: "DELETE" });
}

export function getCheckLechTonVxPublic(token) {
  return apiFetch(`/check-lech-ton-vx/public/${token}`);
}
export function scanCheckLechTonVxPublic(token, maQuet) {
  return apiFetch(`/check-lech-ton-vx/public/${token}/scan`, {
    method: "POST",
    body: JSON.stringify({ ma_quet: maQuet }),
  });
}
export function hoanTatCheckLechTonVxPublic(token) {
  return apiFetch(`/check-lech-ton-vx/public/${token}/hoan-tat`, { method: "POST" });
}
// Cho phép NV tự xoá 1 lượt quét bị bắn sai (chốt 09/09 lần 7) — trả về
// phiếu đã cập nhật (items/khong_ton) để cập nhật lại UI ngay.
export function deleteCheckLechTonVxPublicScan(token, scanLogId) {
  return apiFetch(`/check-lech-ton-vx/public/${token}/scan/${scanLogId}`, { method: "DELETE" });
}

// ---------- Menu "Nhận hàng Long Châu LAB" (chốt 18/11) ----------
export function getNhanHangMy(ngay, doneDays) {
  const q = [];
  if (ngay) q.push(`ngay=${ngay}`);
  if (doneDays && doneDays > 1) q.push(`done_days=${doneDays}`);
  return apiFetch(`/nhan-hang-lab/my${q.length ? `?${q.join("&")}` : ""}`);
}
export function getNhanHangDiemHen(id) {
  return apiFetch(`/nhan-hang-lab/tasks/${id}/diem-hen`);
}
export async function confirmNhanHang(id, { ketQua, ghiChu, soLuongThucTe, files, viTri, hanLayMoi }) {
  const token = getToken();
  const fd = new FormData();
  fd.append("ket_qua", ketQua);
  fd.append("ghi_chu", ghiChu || "");
  if (hanLayMoi) fd.append("han_lay_moi", hanLayMoi);
  fd.append("so_luong_thuc_te", soLuongThucTe === undefined || soLuongThucTe === null ? "" : String(soLuongThucTe));
  if (viTri) { fd.append("lat", String(viTri.lat)); fd.append("lng", String(viTri.lng)); if (viTri.acc != null) fd.append("do_chinh_xac", String(Math.round(viTri.acc))); }
  (files || []).forEach((f, i) => fd.append("files", f, f.name || `anh${i + 1}.jpg`));
  const res = await fetch(`${API_URL}/nhan-hang-lab/tasks/${id}/nhan`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: fd });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}
export async function fetchNhanHangPhotoUrl(photoId) {
  const token = getToken();
  const res = await fetch(`${API_URL}/nhan-hang-lab/photos/${photoId}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) throw new Error("Không tải được ảnh");
  return URL.createObjectURL(await res.blob());
}
export function getNhanHangPushKey() {
  return apiFetch("/nhan-hang-lab/push/key");
}
export function subscribeNhanHangPush(sub) {
  return apiFetch("/nhan-hang-lab/push/subscribe", { method: "POST", body: JSON.stringify(sub) });
}
export function unsubscribeNhanHangPush(endpoint) {
  return apiFetch("/nhan-hang-lab/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint }) });
}
export function testNhanHangPush() {
  return apiFetch("/nhan-hang-lab/push/test", { method: "POST" });
}
export function listNhanHangLabUsers() {
  return apiFetch("/nhan-hang-lab/admin/users");
}
export function listNhanHangAdminTasks(params) {
  const q = new URLSearchParams();
  Object.entries(params || {}).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== "") q.set(k, v); });
  return apiFetch(`/nhan-hang-lab/admin/tasks?${q.toString()}`);
}
export function createNhanHangTask(body) {
  return apiFetch("/nhan-hang-lab/admin/tasks", { method: "POST", body: JSON.stringify(body) });
}
export function updateNhanHangTask(id, body) {
  return apiFetch(`/nhan-hang-lab/admin/tasks/${id}`, { method: "PUT", body: JSON.stringify(body) });
}
export function deleteNhanHangTask(id) {
  return apiFetch(`/nhan-hang-lab/admin/tasks/${id}`, { method: "DELETE" });
}
export function reopenNhanHangTask(id) {
  return apiFetch(`/nhan-hang-lab/admin/tasks/${id}/mo-lai`, { method: "POST" });
}
// Tải Excel đúng các dòng đang hiện trên bảng quản lý (ids theo thứ tự đã lọc + sắp xếp)
export async function exportNhanHangExcel(ids) {
  const token = getToken();
  const res = await fetch(`${API_URL}/nhan-hang-lab/admin/export-excel`, {
    method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ ids }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải file: ${res.status}`);
  }
  const filename = filenameFromContentDisposition(res, "Nhan_hang_LAB.xlsx");
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}
export function downloadNhanHangTemplate() {
  return downloadChuDeJobBlob("/nhan-hang-lab/admin/template", "Mau_nhan_hang_LAB.xlsx");
}
export async function importNhanHangExcel(file) {
  const token = getToken();
  const fd = new FormData();
  fd.append("file", file);
  const res = await fetch(`${API_URL}/nhan-hang-lab/admin/import-excel`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: fd });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}

// ---------- DS Thanh Lý TỔNG (chốt 08/12): upload file nhiều shop theo ngày tham chiếu + tải DS của 1 shop ở tab "Đang kiểm" ----------
export async function uploadDsThanhLyTong(file, ngayThamChieu) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  formData.append("ngay_tham_chieu", ngayThamChieu);
  const res = await fetch(`${API_URL}/ds-thanh-ly-tong/upload`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${res.status}`);
  }
  const { job_id } = await res.json();
  const startedAt = Date.now();
  while (true) {
    const job = await apiFetch(`/ds-thanh-ly-tong/upload/${job_id}`);
    if (job.status === "done") return job.result;
    if (job.status === "error") throw new Error(job.error || "Xử lý thất bại");
    if (Date.now() - startedAt > 10 * 60 * 1000) throw new Error("Quá thời gian chờ xử lý — thử lại sau");
    await new Promise((r) => setTimeout(r, 2000));
  }
}
export function getDsThanhLyTongStatus() {
  return apiFetch("/ds-thanh-ly-tong/status");
}
export function deleteDsThanhLyTong(ngay) {
  return apiFetch(`/ds-thanh-ly-tong/${ngay}`, { method: "DELETE" });
}
export function getDsThanhLyTongNgay() {
  return apiFetch("/ds-thanh-ly-tong/ngay-co-du-lieu");
}
export function downloadDsThanhLyShop({ maShop, tenShop, ksnb, ngayKiem }) {
  const qs = new URLSearchParams({ ma_shop: maShop || "", ngay_kiem: String(ngayKiem || "").slice(0, 10), ten_shop: tenShop || "", ksnb: ksnb || "" });
  const d = String(ngayKiem || "").slice(0, 10).split("-").reverse().join("-");
  return downloadChuDeJobBlob(`/ds-thanh-ly-tong/shop?${qs.toString()}`, `DS Thanh Lý Shop ${maShop} ${(tenShop || "").replace(/[\\/:*?"<>|]+/g, "-")} ngày ${d}.xlsx`.replace(/\s+/g, " "));
}

// ---------- Kết quả kiểm kê Ver T12 (chốt 09/12): upload "Data kiểm kê - Trước xử lý" -> tách cột -> lưu "Sau xử lý" ----------
export async function uploadKetQuaKiemKeT12(file, thang) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  formData.append("thang", thang); // kỳ (tháng) của data, dạng YYYY-MM
  const res = await fetch(`${API_URL}/ket-qua-kiem-ke-t12/upload`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${res.status}`);
  }
  return res.json();
}
export function getKetQuaKiemKeT12Status() {
  return apiFetch("/ket-qua-kiem-ke-t12/status");
}
export function downloadKetQuaKiemKeT12(thang) {
  return downloadChuDeJobBlob(`/ket-qua-kiem-ke-t12/download?thang=${encodeURIComponent(thang)}`, `Data kiểm kê - Sau xử lý ${thang}.xlsx`);
}
export function deleteKetQuaKiemKeT12(thang) {
  return apiFetch(`/ket-qua-kiem-ke-t12/${encodeURIComponent(thang)}`, { method: "DELETE" });
}

// ---------- Tải lên tổng hợp giá trị XK-NK (chốt 13/12): mỗi tháng 1 file, up lại cùng tháng thì thay dữ liệu cũ của tháng đó ----------
export async function uploadXknkTongHop(file, thang) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  formData.append("thang", thang); // kỳ (tháng) của data, dạng YYYY-MM
  const res = await fetch(`${API_URL}/xknk-tong-hop/upload`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: formData });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi upload: ${res.status}`);
  }
  return res.json();
}
export function getXknkTongHopStatus() {
  return apiFetch("/xknk-tong-hop/status");
}
export function downloadXknkTongHop(thang) {
  return downloadChuDeJobBlob(`/xknk-tong-hop/download?thang=${encodeURIComponent(thang)}`, `Tong_hop_XKNK_${thang}.csv`);
}
export function deleteXknkTongHop(thang) {
  return apiFetch(`/xknk-tong-hop/${encodeURIComponent(thang)}`, { method: "DELETE" });
}

// ---------- Menu "Kiểm kê LAB" (chốt 02/11): quản lý phiếu (cần đăng nhập) + trang công khai /kiem-ke-lab/[token] (không đăng nhập) ----------
export function downloadKiemKeLabTemplate() {
  return downloadChuDeJobBlob("/kiem-ke-lab/template", "Mau_kiem_ke_LAB.xlsx");
}
export function exportKiemKeLabPhieu(id) {
  return downloadChuDeJobBlob(`/kiem-ke-lab/phieu/${id}/export`, `kiem_ke_LAB_phieu_${id}.xlsx`);
}
export async function importKiemKeLabExcel(file, tenPhieu) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  formData.append("ten_phieu", tenPhieu || "");
  const res = await fetch(`${API_URL}/kiem-ke-lab/phieu/import-excel`, {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi API: ${res.status}`);
  }
  return res.json();
}
export function listKiemKeLabPhieu() {
  return apiFetch("/kiem-ke-lab/phieu");
}
export function getKiemKeLabPhieu(id) {
  return apiFetch(`/kiem-ke-lab/phieu/${id}`);
}
export function reopenKiemKeLabPhieu(id) {
  return apiFetch(`/kiem-ke-lab/phieu/${id}/mo-lai`, { method: "POST" });
}
export function deleteKiemKeLabPhieu(id) {
  return apiFetch(`/kiem-ke-lab/phieu/${id}`, { method: "DELETE" });
}
export function getKiemKeLabPublic(token) {
  return apiFetch(`/kiem-ke-lab/public/${token}`);
}
export function searchKiemKeLabPublic(token, q) {
  return apiFetch(`/kiem-ke-lab/public/${token}/search?q=${encodeURIComponent(q)}`);
}
export function getKiemKeLabPublicItem(token, itemId) {
  return apiFetch(`/kiem-ke-lab/public/${token}/item/${itemId}`);
}
// lo = [{ so_luong, date: "YYYY-MM-DD" | "" }, ...] — nhiều dòng "số lượng + date (HSD)" của cùng 1 sản phẩm (chốt 26/11)
export function saveKiemKeLabPublicItem(token, itemId, lo, ghiChu, ghiDe, viTri) {
  return apiFetch(`/kiem-ke-lab/public/${token}/item/${itemId}/kiem`, { method: "POST", body: JSON.stringify({ lo, ghi_chu: ghiChu || "", vi_tri: viTri || "", ghi_de: !!ghiDe }) });
}
export function listKiemKeLabPublicDaKiem(token) {
  return apiFetch(`/kiem-ke-lab/public/${token}/da-kiem`);
}
// Tổng hợp mail trong ngày bằng AI (chốt 06/11)
export function getMailDigestStatus() {
  return apiFetch("/mail-digest/status");
}
export function testMailDigest() {
  return apiFetch("/mail-digest/test", { method: "POST" });
}
export function getMailDigestToday() {
  return apiFetch("/mail-digest/today");
}
export function runMailDigest() {
  return apiFetch("/mail-digest/run", { method: "POST" });
}
export function listKiemKeLabPublicMaHang(token) {
  return apiFetch(`/kiem-ke-lab/public/${token}/ma-hang`);
}
export function listKiemKeLabPublicChuaKiem(token) {
  return apiFetch(`/kiem-ke-lab/public/${token}/chua-kiem`);
}
export function themKiemKeLabNgoaiDs(token, body) {
  return apiFetch(`/kiem-ke-lab/public/${token}/them-ngoai-ds`, { method: "POST", body: JSON.stringify(body) });
}
export function xoaKiemKeLabPublicItem(token, itemId) {
  return apiFetch(`/kiem-ke-lab/public/${token}/item/${itemId}/xoa-kiem`, { method: "POST" });
}
export function hoanTatKiemKeLabPublic(token) {
  return apiFetch(`/kiem-ke-lab/public/${token}/hoan-tat`, { method: "POST" });
}
export function getKetQuaKiemKeShopT12(thang, maShop) {
  return apiFetch(`/ket-qua-kiem-ke-t12/shop?thang=${encodeURIComponent(thang)}&ma_shop=${encodeURIComponent(maShop)}`);
}
// Chốt 10/12 — tắt popup "Kết quả kiểm kê" ở tab Đang kiểm thì chuyển shop sang tab Đã kiểm.
export function xemKetQuaDangKiem(maShop, ngayKiem) {
  return apiFetch("/tracking/dang-kiem/xem-ket-qua", { method: "POST", body: JSON.stringify({ ma_shop: maShop, ngay_kiem: ngayKiem || null }) });
}
export function getKetQuaKiemKeDaKiemT12(thang) {
  return apiFetch(`/ket-qua-kiem-ke-t12/da-kiem?thang=${encodeURIComponent(thang)}`);
}

// Tải lên thông tin thanh lý (Theo dõi kiểm kê > Đang kiểm, chốt 13/12) — admin dán CSV, ghi nối tiếp vào 1 file Excel
export function uploadThanhLyInfo(text) {
  return apiFetch("/thanh-ly-info/upload", { method: "POST", body: JSON.stringify({ text }) });
}
export function getThanhLyInfoStatus() {
  return apiFetch("/thanh-ly-info/status");
}
export async function downloadThanhLyInfo() {
  const token = getToken();
  const res = await fetch(`${API_URL}/thanh-ly-info/download`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.detail || `Lỗi tải file: ${res.status}`);
  }
  const filename = filenameFromContentDisposition(res, "thong_tin_thanh_ly.xlsx");
  const blob = await res.blob();
  const objUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objUrl);
}

// "Thông tin nhân viên" (chốt 27/12) — dữ liệu riêng của tab "Tra cứu thông tin Ver2".
export function getThongTinNhanVien() {
  return apiFetch("/thong-tin-nhan-vien/status");
}

export async function uploadThongTinNhanVien(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/thong-tin-nhan-vien/upload`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: formData });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.detail || `Lỗi upload: ${res.status}`);
  return body;
}

export function downloadThongTinNhanVien(filename) {
  return taiFile("/thong-tin-nhan-vien/file", filename || "thong_tin_nhan_vien.xlsx");
}

// RSM / PRSM theo Vùng (hiện ở thông tin shop của Tra cứu thông tin Ver2)
export function getThongTinRsm() {
  return apiFetch("/thong-tin-nhan-vien/rsm/status");
}

export async function uploadThongTinRsm(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/thong-tin-nhan-vien/rsm/upload`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: formData });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.detail || `Lỗi upload: ${res.status}`);
  return body;
}

export function downloadThongTinRsm(filename) {
  return taiFile("/thong-tin-nhan-vien/rsm/file", filename || "rsm_prsm.csv");
}

// "Cập nhật tồn kho VX" (chốt 28/12) — chia theo ngày; congDon=false là thay thế dữ liệu của ngày đó.
export function getTonKhoVx() {
  return apiFetch("/ton-kho-vx/status");
}

export async function uploadTonKhoVx(file, ngay, congDon) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  formData.append("ngay", ngay);
  formData.append("cong_don", congDon ? "true" : "false");
  const res = await fetch(`${API_URL}/ton-kho-vx/upload`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: formData });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof body.detail === "string" ? body.detail : `Lỗi upload: ${res.status}`);
  return body;
}

// "Barcode sản phẩm" (Tải lên dữ liệu) — cộng dồn, chỉ thêm cặp mã sản phẩm + barcode mới.
export function getBarcodeSanPham() {
  return apiFetch("/barcode-san-pham/status");
}

// Tải toàn bộ danh mục — máy chủ chỉ cho super_admin.
export function downloadBarcodeSanPham() {
  const homNay = new Date().toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, "-");
  return downloadChuDeJobBlob("/barcode-san-pham/tai-ve", `Barcode san pham ${homNay}.xlsx`);
}

export async function uploadBarcodeSanPham(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/barcode-san-pham/upload`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: formData });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof body.detail === "string" ? body.detail : `Lỗi upload: ${res.status}`);
  return body;
}

// "Quản lý DVT" (Tải lên dữ liệu, chỉ super_admin) — cộng dồn theo cặp mã sản phẩm + đơn vị tính.
export function getDvtSanPham() {
  return apiFetch("/dvt-san-pham/status");
}

export function downloadDvtSanPham() {
  const homNay = new Date().toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }).replace(/\//g, "-");
  return downloadChuDeJobBlob("/dvt-san-pham/tai-ve", `Don vi tinh san pham ${homNay}.xlsx`);
}

export async function uploadDvtSanPham(file) {
  const token = getToken();
  const formData = new FormData();
  formData.append("file", file);
  const res = await fetch(`${API_URL}/dvt-san-pham/upload`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: formData });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof body.detail === "string" ? body.detail : `Lỗi upload: ${res.status}`);
  return body;
}

// "Tải DS Kiểm Kê" shop Vaccine (tab Đang kiểm) — trả về 3 file.
export function getTonKhoVxCoDuLieu() {
  return apiFetch("/ton-kho-vx/co-du-lieu");
}

export async function taiDsKiemKeVx({ maShop, ngayKiem }) {
  const qs = new URLSearchParams({ ma_shop: maShop || "", ngay: String(ngayKiem || "").slice(0, 10) });
  const { files } = await apiFetch(`/ton-kho-vx/ds-kiem-ke?${qs.toString()}`);
  // Tải lần lượt, cách nhau 1 chút để trình duyệt không chặn tải nhiều file.
  for (const { filename, content_base64 } of files) {
    const bytes = Uint8Array.from(atob(content_base64), (c) => c.charCodeAt(0));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    await new Promise((r) => setTimeout(r, 400));
  }
}

export function lichSuNhanVienVer2(maNv) {
  return apiFetch(`/thong-tin-nhan-vien/nhan-vien?ma_nv=${encodeURIComponent(maNv)}`);
}

export function timNhanVienVer2(q) {
  return apiFetch(`/thong-tin-nhan-vien/tim?q=${encodeURIComponent(q)}`);
}

export function shopNhanVienVer2(ma) {
  return apiFetch(`/thong-tin-nhan-vien/shop?ma=${encodeURIComponent(ma)}`);
}

export function asmNhanVienVer2(key) {
  return apiFetch(`/thong-tin-nhan-vien/asm?key=${encodeURIComponent(key)}`);
}

// Menu "Hỗ Trợ GPP" > "Theo dõi lịch tái GPP"
export function getShopGpp(ma) {
  return apiFetch(`/ho-tro-gpp/shop?ma=${encodeURIComponent(ma)}`);
}

export function getLichGpp(ngay = 10) {
  return apiFetch(`/ho-tro-gpp/lich?ngay=${ngay}`);
}

export function taiExcelLichGpp() {
  return taiFile("/ho-tro-gpp/xuat-excel", "Lich_tai_GPP.xlsx");
}

export function getNguoiXuLyGpp() {
  return apiFetch("/ho-tro-gpp/nguoi-xu-ly");
}

export function themLichGpp(body) {
  return apiFetch("/ho-tro-gpp/lich", { method: "POST", body: JSON.stringify(body) });
}

export function suaLichGpp(id, body) {
  return apiFetch(`/ho-tro-gpp/lich/${id}`, { method: "PUT", body: JSON.stringify(body) });
}

export function capNhatTienDoGpp(id, tien_do) {
  return apiFetch(`/ho-tro-gpp/lich/${id}/tien-do`, { method: "PUT", body: JSON.stringify({ tien_do }) });
}

export function getLienHeGpp(id) {
  return apiFetch(`/ho-tro-gpp/lich/${id}/lien-he`);
}

export function nhanLichGpp(id) {
  return apiFetch(`/ho-tro-gpp/lich/${id}/nhan`, { method: "POST" });
}

export function hoanTatLichGpp(id) {
  return apiFetch(`/ho-tro-gpp/lich/${id}/hoan-tat`, { method: "POST" });
}

export function xoaLichGpp(id) {
  return apiFetch(`/ho-tro-gpp/lich/${id}`, { method: "DELETE" });
}

// ---- Hỗ Trợ GPP > Kiểm kê - RSA2 ----
export function getPhieuRsa2() {
  return apiFetch("/ho-tro-gpp/rsa2");
}
export function taoPhieuRsa2(body) {
  return apiFetch("/ho-tro-gpp/rsa2", { method: "POST", body: JSON.stringify(body) });
}
export function khoaPhieuRsa2(id, khoa) {
  return apiFetch(`/ho-tro-gpp/rsa2/${id}/khoa`, { method: "PUT", body: JSON.stringify({ khoa }) });
}
export function xoaPhieuRsa2(id) {
  return apiFetch(`/ho-tro-gpp/rsa2/${id}`, { method: "DELETE" });
}
export function getDongRsa2(id) {
  return apiFetch(`/ho-tro-gpp/rsa2/${id}/dong`);
}
export function taiExcelRsa2(id) {
  return taiFile(`/ho-tro-gpp/rsa2/${id}/xuat-excel`, "Kiem_ke_RSA2.xlsx");
}
// Trang kiểm qua link (không đăng nhập): KHÔNG gửi token đăng nhập, xác thực bằng token trong link
async function goiRsa2(path, options) {
  const res = await fetch(`${API_URL}/rsa2-public/${path}`, { headers: { "Content-Type": "application/json" }, ...options });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof body.detail === "string" ? body.detail : `Lỗi ${res.status}, thử lại`);
  return body;
}
export function rsa2MoPhieu(token) {
  return goiRsa2(encodeURIComponent(token));
}
export function rsa2TraMa(token, ma) {
  return goiRsa2(`${encodeURIComponent(token)}/tra?ma=${encodeURIComponent(ma)}`);
}
export function rsa2Luu(token, body) {
  return goiRsa2(`${encodeURIComponent(token)}/dong`, { method: "POST", body: JSON.stringify(body) });
}
export function rsa2XoaDong(token, id) {
  return goiRsa2(`${encodeURIComponent(token)}/dong/${id}`, { method: "DELETE" });
}

// Dữ liệu hỗ trợ GPP (Tải lên dữ liệu)
export function getDuLieuGpp() {
  return apiFetch("/du-lieu-gpp/status");
}

// Gửi file theo từng phần 10MB (Cloudflare chặn request trên 100MB).
export async function uploadFileGpp(o, file, onTienDo) {
  const PHAN = 10 * 1024 * 1024;
  const token = getToken();
  const maLan = Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
  if (!file.size) throw new Error("File rỗng");
  for (let viTri = 0; viTri < file.size; viTri += PHAN) {
    const form = new FormData();
    form.append("file", file.slice(viTri, viTri + PHAN), "phan");
    form.append("ma_lan", maLan);
    form.append("vi_tri", String(viTri));
    form.append("tong", String(file.size));
    form.append("ten_file", file.name);
    const res = await fetch(`${API_URL}/du-lieu-gpp/${o}/upload`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(typeof body.detail === "string" ? body.detail : `Lỗi upload: ${res.status}`);
    if (body.xong) return body.file;
    onTienDo?.(Math.floor(((viTri + PHAN) / file.size) * 100));
  }
  throw new Error("Tải lên chưa hoàn tất, thử lại");
}

// Menu Hỗ Trợ GPP > Tải phần mềm (mọi user đăng nhập)
export function getPhanMemGpp() {
  return apiFetch("/du-lieu-gpp/phan-mem");
}

export async function taiFileGpp(o) {
  const { duong_dan } = await apiFetch(`/du-lieu-gpp/${o}/ve-tai`);
  const a = document.createElement("a");
  a.href = `${API_URL}${duong_dan}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// Ticket SSC "Scan me" đang Chờ phản hồi -> tab "Khiếu Nại - Scan Me" (dữ liệu do EHO Agent đọc từ SSC).
export function getScanMeDaCo() {
  return apiFetch("/chu-de-jobs-v2/scan-me/da-co");
}
export function dongBoScanMe(tickets) {
  return apiFetch("/chu-de-jobs-v2/scan-me", { method: "POST", body: JSON.stringify({ tickets }) });
}
