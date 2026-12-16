import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/router";
import Layout from "../components/Layout";
import {
  getUser, listChuDeJobs, createChuDeJob, updateChuDeJob, deleteChuDeJob,
  claimChuDeJob, unclaimChuDeJob, addChuDeJobSupporters, listKsnbForChuDe,
  completeChuDeJob, downloadChuDeJobFile, downloadChuDeJobResultFile, deleteChuDeJobDataFile,
  bulkUploadChuDeJobs, downloadChuDeJobBulkUploadTemplate, lookupChuDeShop,
  getChuDeJobMonths, exportChuDeJobs,
} from "../lib/api";
import { useAllowedKeys } from "../lib/permissions";

const ADMIN_ROLES = ["admin", "super_admin"];

const emptyForm = { ten_chu_de: "", vung: "", ma_shop: "", ten_shop: "", noi_dung_vi_pham: "" };

// Cột "Tên Shop" hiển thị "Mã Shop - Tên Shop" (25/08) khi có ma_shop.
function shopDisplay(job) {
  if (job.ma_shop && job.ten_shop) return `${job.ma_shop} - ${job.ten_shop}`;
  return job.ma_shop || job.ten_shop || "-";
}


function fmtDateTime(iso) {
  if (!iso) return "";
  return new Date(iso).toLocaleString("vi-VN");
}

// Bỏ dấu tiếng Việt (chốt 08/09) — dùng cho ô tìm kiếm: gõ không dấu vẫn
// tìm khớp được chữ có dấu (và ngược lại), không phân biệt hoa/thường.
function stripDiacritics(s) {
  return String(s == null ? "" : s).toLowerCase()
    .normalize("NFD").replace(new RegExp("[\\u0300-\\u036f]", "g"), "")
    .replace(/đ/g, "d");
}

// Số ngày xử lý = hôm nay - ngày giờ nhận job (chưa nhận thì không tính).
function soNgayXuLy(ngayBatDauCheck) {
  if (!ngayBatDauCheck) return null;
  const ms = Date.now() - new Date(ngayBatDauCheck).getTime();
  return Math.max(0, Math.floor(ms / 86400000));
}

const VI_PHAM_OPTIONS = ["Không vi phạm", "Có vi phạm"];

// ---------- Sắp xếp bằng cách bấm tiêu đề cột (cùng cách làm với menu
// Phân công KSNB kiểm kê) — tự nhận biết so sánh số hay chữ (localeCompare
// "vi" cho đúng thứ tự chữ cái tiếng Việt có dấu). ----------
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

function SortTh({ label, sortKey, sortState, onSort, align }) {
  const active = sortState?.key === sortKey;
  return (
    <th
      onClick={() => onSort(sortKey)}
      style={{
        cursor: "pointer", userSelect: "none", textAlign: align || "center", whiteSpace: "nowrap",
        // Cùng quy ước màu với menu Phân công KSNB kiểm kê — xanh lá = tăng
        // dần, cam = giảm dần, để chỉ báo trực quan đang sort cột nào.
        background: active ? (sortState.dir === "asc" ? "#EAF6E5" : "#FFF1E1") : undefined,
      }}
      title="Bấm để sắp xếp"
    >
      {label}
      <span style={{ marginLeft: 4, fontSize: 10, opacity: active ? 1 : 0.5 }}>
        {active ? (sortState.dir === "asc" ? "▲" : "▼") : ""}
      </span>
    </th>
  );
}

// ---------- Popup: Nhận Job — xác nhận, hoặc "Nhận + thêm người hỗ trợ"
// mở tiếp màn hình tick chọn 1/nhiều KSNB (chốt 25/08) ----------
function ClaimJobModal({ job, meId, onDone, onCancel }) {
  const [step, setStep] = useState("confirm"); // "confirm" | "pick-supporters"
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
      listKsnbForChuDe()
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
      await claimChuDeJob(job.id, supporterIds);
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

// ---------- Popup: Thêm người hỗ trợ cho job ĐÃ nhận (chốt 25/08) — loại
// người phụ trách chính + người hỗ trợ đã có sẵn khỏi danh sách chọn. ----------
function AddSupportersModal({ job, onDone, onCancel }) {
  const [ksnbList, setKsnbList] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [selected, setSelected] = useState(new Set());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const excluded = new Set([job.claimed_by_user_id, ...(job.supporters || []).map((s) => s.user_id)]);
    listKsnbForChuDe()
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
      await addChuDeJobSupporters(job.id, [...selected]);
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

// ---------- Popup: đánh dấu Hoàn tất — chọn kết quả + upload file kết quả ----------
// Chọn "Có vi phạm" (chốt 02/09): KHÔNG hoàn tất job ngay tại đây nữa — thay
// vào đó chuyển thẳng sang "Ghi nhận case vi phạm Ver1" (điền sẵn Chủ đề/Đối
// tượng/Vùng theo đúng job), bắt buộc nhập đủ thông tin case rồi Lưu; job
// bên này sẽ TỰ ĐỘNG được đánh dấu Hoàn tất + Có vi phạm ngay sau khi lưu
// case xong (xem ghi-nhan-case.js — đọc query "jobId"), tránh trường hợp
// đánh dấu hoàn tất mà quên ghi case. Chọn "Không vi phạm" thì giữ nguyên
// luồng cũ (hoàn tất ngay tại popup này, có thể kèm file kết quả).
function CompleteJobModal({ job, onDone, onCancel }) {
  const router = useRouter();
  const [ketQua, setKetQua] = useState("Không vi phạm");
  const [ghiChu, setGhiChu] = useState("");
  const [file, setFile] = useState(null);
  const fileInputRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  function chonCoViPham() {
    setKetQua("Có vi phạm");
    const params = new URLSearchParams({
      jobId: String(job.id),
      chu_de: job.ten_chu_de || "",
      doi_tuong: [job.ma_shop, job.ten_shop].filter(Boolean).join(" - "),
      vung: job.vung || "",
    });
    router.push(`/ghi-nhan-case?${params.toString()}`);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true);
    setError("");
    try {
      await completeChuDeJob(job.id, { ket_qua_vi_pham: ketQua, ghi_chu: ghiChu, file });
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
        <p style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 16 }}>{job.ten_chu_de}</p>
        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>Kết quả xử lý *</label>
            <div style={{ display: "flex", gap: 18 }}>
              {VI_PHAM_OPTIONS.map((opt) => (
                <label key={opt} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13, cursor: "pointer" }}>
                  <input
                    type="radio" name="ket_qua_vi_pham" checked={ketQua === opt}
                    onChange={() => (opt === "Có vi phạm" ? chonCoViPham() : setKetQua(opt))}
                  />
                  {opt}
                </label>
              ))}
            </div>
          </div>

          {ketQua === "Có vi phạm" ? (
            <div style={{ fontSize: 12.5, color: "var(--text-600)", marginBottom: 16 }}>
              Đang chuyển sang "Ghi nhận case vi phạm Ver1"...
            </div>
          ) : (
            <>
              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>File kết quả (tuỳ chọn)</label>
                <div>
                  <input
                    ref={fileInputRef} type="file" style={{ display: "none" }}
                    onChange={(e) => setFile(e.target.files?.[0] || null)}
                  />
                  <button type="button" className="upload-btn" onClick={() => fileInputRef.current?.click()}>
                    {file ? "Đổi file khác" : "Chọn file kết quả"}
                  </button>
                  {file && <span style={{ fontSize: 11, color: "var(--text-400)", marginLeft: 10 }}>{file.name}</span>}
                </div>
              </div>

              <div style={{ marginBottom: 16 }}>
                <label style={labelStyle}>Ghi chú (tuỳ chọn)</label>
                <textarea
                  value={ghiChu} onChange={(e) => setGhiChu(e.target.value)}
                  rows={3} style={{ ...inputStyle, resize: "vertical", fontFamily: "inherit" }}
                  placeholder="Ghi chú thêm cho task này (nếu có)..."
                />
              </div>

              {error && <div style={{ fontSize: 12.5, color: "var(--danger)", marginBottom: 14 }}>{error}</div>}
              <div style={{ display: "flex", gap: 10 }}>
                <button type="submit" disabled={saving} className="login-btn" style={{ width: "auto", padding: "9px 22px" }}>
                  {saving ? "Đang lưu..." : "Xác nhận hoàn tất"}
                </button>
                <button type="button" onClick={onCancel} style={{ ...deleteBtnStyle, padding: "9px 18px" }}>Hủy</button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}

// ---------- Admin: form đăng / sửa job ----------
function JobFormCard({ editingJob, onDone, onCancel }) {
  const [form, setForm] = useState(editingJob ? { ...emptyForm, ...editingJob } : emptyForm);
  const [files, setFiles] = useState([]);
  // File data check đã có sẵn (chỉ khi Sửa job, chốt 08/09 — nhiều file)
  // — xoá từng file lẻ ngay tại đây, không cần rời form.
  const [existingDataFiles, setExistingDataFiles] = useState(editingJob?.data_files || []);
  const fileInputRef = useRef(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [looking, setLooking] = useState(false);
  const [lookupMsg, setLookupMsg] = useState("");

  async function handleRemoveExistingDataFile(fileId) {
    if (!confirm("Xóa file đính kèm này?")) return;
    try {
      await deleteChuDeJobDataFile(editingJob.id, fileId);
      setExistingDataFiles((prev) => prev.filter((f) => f.id !== fileId));
    } catch (err) {
      alert(err.message || "Xóa file thất bại");
    }
  }

  // Gõ Mã shop rồi bấm Tab (onBlur) là tự tra cứu, điền Tên Shop/Vùng
  // (chốt 25/08) — dùng ShopInfo, tra được shop cả nước.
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
      setError("Cần nhập Tên chủ đề");
      return;
    }
    setSaving(true);
    setError("");
    try {
      if (editingJob) {
        await updateChuDeJob(editingJob.id, { ...form, files });
      } else {
        await createChuDeJob({ ...form, files });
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
          <input style={inputStyle} value={form.ten_chu_de} onChange={(e) => setForm({ ...form, ten_chu_de: e.target.value })} />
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
          <label style={labelStyle}>File data check (tuỳ chọn — chọn được nhiều file cùng lúc)</label>
          <input
            ref={fileInputRef} type="file" multiple style={{ display: "none" }}
            onChange={(e) => setFiles([...(e.target.files || [])])}
          />
          <button type="button" className="upload-btn" onClick={() => fileInputRef.current?.click()}>
            {files.length > 0 ? `Đổi ${files.length} file khác` : existingDataFiles.length > 0 ? "Thêm file mới" : "Chọn file"}
          </button>
          {files.length > 0 && (
            <span style={{ fontSize: 11, color: "var(--text-400)", marginLeft: 10 }}>
              {files.map((f) => f.name).join(", ")}
            </span>
          )}
          {existingDataFiles.length === 0 && files.length === 0 && (
            <span style={{ fontSize: 11, color: "var(--text-400)", marginLeft: 10 }}>Chưa có file</span>
          )}
          {existingDataFiles.length > 0 && (
            <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
              {existingDataFiles.map((ef) => (
                <div key={ef.id} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 11.5, color: "var(--text-600)" }}>
                  {ef.file_name}
                  <button type="button" className="fbtn danger" style={{ padding: "1px 8px", fontSize: 10.5 }}
                    onClick={() => handleRemoveExistingDataFile(ef.id)}>
                    Xóa
                  </button>
                </div>
              ))}
            </div>
          )}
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

// ---------- Admin: thêm chủ đề mới — nhập tay 1 job (mở form bên dưới)
// hoặc đăng NHIỀU job cùng lúc bằng Excel (KHÔNG đính kèm được file data
// cho từng dòng, khác đăng 1 job qua form). 2 nút nằm chung 1 hàng. ----------
function BulkUploadCard({ onDone, onOpenForm, thang, setThang, months, exporting, exportError, onExport, canExport }) {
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
      const r = await bulkUploadChuDeJobs(file);
      setResultMsg(`Đã thêm ${r.count} task.`);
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
      await downloadChuDeJobBulkUploadTemplate();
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

          {/* Chọn tháng + Xuất data (chốt 27/08 lần 2) — dời sang cùng hàng
              với 3 nút trên, canh bên phải UI. */}
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", marginLeft: "auto" }}>
            <select className="month-select" value={thang} onChange={(e) => setThang(e.target.value)}>
              <option value="">Tất cả các tháng</option>
              {months.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            {canExport && (
              <button
                className="fbtn" disabled={exporting} onClick={onExport}
                style={{ background: "#EAF6E5", borderColor: "#4C9A2A", color: "#3E7A2A" }}
              >
                {exporting ? "Đang xuất..." : "Xuất data"}
              </button>
            )}
          </div>
        </div>
        {exportError && <div style={{ fontSize: 12, color: "var(--danger)", marginTop: 10 }}>{exportError}</div>}
        {resultMsg && <div style={{ fontSize: 12, color: "#4C9A2A", marginTop: 10 }}>{resultMsg}</div>}
        {error && <div style={{ fontSize: 12.5, color: "var(--danger)", marginTop: 10 }}>{error}</div>}
      </div>
    </div>
  );
}

// 3 tab tình trạng (chốt 27/08) — thay cho cột "Tình trạng" đã bỏ khỏi
// bảng, lọc job theo đúng 1 trong 3 trạng thái. Nhãn tab "Chưa nhận" cố
// tình đặt dài hơn ("Chủ Đề Mới - Chưa nhận") theo đúng yêu cầu. Mỗi tab
// 1 màu riêng (chốt 27/08 lần 2): Chủ đề mới=Cam, Đang xử lý=Xanh dương,
// Hoàn tất=Xanh lá — tab đang chọn tô ĐẶC màu đó, tab còn lại tô NHẠT.
const CHU_DE_TABS = [
  { key: "Chưa nhận", label: "Chủ Đề Mới - Chưa nhận", color: "var(--orange)", bg: "#FFF1E1" },
  { key: "Đang xử lý", label: "Đang xử lý", color: "var(--blue-accent)", bg: "#E8EFFC" },
  { key: "Hoàn tất", label: "Hoàn tất", color: "#4C9A2A", bg: "#EAF6E5" },
];

export default function TheoDoiChuDePage() {
  const router = useRouter();
  const { can, ready: permReady } = useAllowedKeys();
  const [me, setMe] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [activeTab, setActiveTab] = useState("Chưa nhận");
  // Chốt 01/09 — tự chuyển sang tab đầu tiên còn quyền nếu tab đang mở bị
  // super_admin gỡ quyền qua "Quản lý phân quyền" (cấp 2).
  useEffect(() => {
    if (!permReady || can(`/theo-doi-chu-de::${activeTab}`)) return;
    const first = CHU_DE_TABS.map((t) => t.key).find((k) => can(`/theo-doi-chu-de::${k}`));
    if (first) setActiveTab(first);
  }, [permReady, activeTab]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingJob, setEditingJob] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [completingJob, setCompletingJob] = useState(null);
  const [claimingJob, setClaimingJob] = useState(null);
  const [addingSupportersJob, setAddingSupportersJob] = useState(null);
  // Bộ chọn tháng + xuất data (chốt 27/08).
  const [thang, setThang] = useState("");
  const [months, setMonths] = useState([]);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");
  const sort = useSort();
  // Tìm kiếm (chốt 08/09) — cùng UX với "Theo dõi kiểm kê": gõ xong bấm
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

  function load(thangFilter = thang) {
    setLoading(true);
    listChuDeJobs(thangFilter || undefined)
      .then(setJobs)
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    setMe(getUser());
    getChuDeJobMonths().then(setMonths).catch(() => {});
  }, []);

  useEffect(() => {
    load(thang);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thang]);

  async function handleExport() {
    setExporting(true);
    setExportError("");
    try {
      await exportChuDeJobs(thang || undefined);
    } catch (err) {
      setExportError(err.message || "Xuất data thất bại");
    } finally {
      setExporting(false);
    }
  }

  const isAdmin = me && ADMIN_ROLES.includes(me.role);
  // Đăng job (đơn lẻ + hàng loạt bằng Excel) mở thêm cho editor (chốt
  // 24/08) — Sửa/Xóa job đã đăng vẫn chỉ admin/super_admin.
  const canUpload = isAdmin || me?.role === "editor";
  // Tab "Đang xử lý" (chốt 27/08 lần 3): chỉ admin/editor xem được TOÀN
  // BỘ job đang xử lý — viewer/editor_base chỉ xem đúng job của MÌNH
  // (chính hoặc hỗ trợ). Tab "Chưa nhận"/"Hoàn tất" vẫn xem được hết,
  // không đụng tới (ai cũng cần thấy job Chưa nhận để còn nhận job mới).
  const canViewAllDangXuLy = canUpload;
  function jobMatchesTab(job, tabKey) {
    if (job.trang_thai !== tabKey) return false;
    if (tabKey === "Đang xử lý" && !canViewAllDangXuLy) {
      const mine = me && job.claimed_by_user_id === me.id;
      const isSupporter = me && (job.supporters || []).some((s) => s.user_id === me.id);
      return mine || isSupporter;
    }
    return true;
  }
  const canSeeUploader = me?.role === "super_admin"; // chốt 16/12: "Người upload" CHỈ super_admin thấy (bỏ quyền ::xem-nguoi-upload của admin/role khác)
  // Tìm kiếm (chốt 08/09) — gõ 1 từ khoá, khớp bất kỳ đâu trong TẤT CẢ
  // thông tin đang hiển thị trên bảng (đúng field đang render ở mỗi cột —
  // "Người upload" chỉ đưa vào khi viewer thật sự thấy được cột đó, tránh
  // lộ dữ liệu qua tìm kiếm mà UI đang ẩn). Không phân biệt hoa/thường,
  // và không phân biệt CÓ dấu/KHÔNG dấu (chốt 08/09 lần 2 — gõ "mien
  // trung" vẫn tìm ra "Miền Trung", xem stripDiacritics).
  function jobMatchesSearch(job, query) {
    if (!query) return true;
    const haystack = [
      job.upload_date,
      job.ten_chu_de,
      job.vung,
      shopDisplay(job),
      job.noi_dung_vi_pham,
      job.nhan_vien_phu_trach,
      ...(job.supporters || []).map((s) => s.full_name),
      fmtDateTime(job.ngay_bat_dau_check),
      job.ket_qua_vi_pham,
      job.ghi_chu,
      canSeeUploader ? job.nguoi_upload : "",
    ].filter(Boolean).join(" ");
    return stripDiacritics(haystack).includes(stripDiacritics(query));
  }
  const visibleJobs = jobs.filter((job) => jobMatchesTab(job, activeTab) && jobMatchesSearch(job, searchQuery));
  const sortedJobs = applySort(visibleJobs, sort.state, {
    upload_date: (j) => j.upload_date || "",
    ten_chu_de: (j) => j.ten_chu_de || "",
    vung: (j) => j.vung || "",
    ten_shop: (j) => shopDisplay(j),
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

  // Trả job về "Chưa nhận" (25/08, admin/editor) — người đã nhận gặp rủi
  // ro/không xử lý được, để người khác vào nhận lại.
  async function handleUnclaim(job) {
    if (!confirm(`Trả task "${job.ten_chu_de}" về trạng thái "Chưa nhận"? Người hỗ trợ (nếu có) cũng sẽ bị gỡ.`)) return;
    setBusyId(job.id);
    try {
      await unclaimChuDeJob(job.id);
      load();
    } catch (err) {
      alert(err.message || "Trả task thất bại");
    } finally {
      setBusyId(null);
    }
  }

  // Điều chỉnh lại kết quả 1 task ĐÃ Hoàn tất (chốt 06/09) — trước giờ chỉ
  // chọn được Có/Không vi phạm 1 LẦN lúc đánh dấu hoàn tất, giờ cho sửa lại
  // nếu nhân viên chọn nhầm. Dùng chung API /complete (không kiểm tra
  // trang_thai hiện tại) nên gọi lại vẫn ghi đè kết quả bình thường.
  // - Có vi phạm -> Không vi phạm: KHÔNG tự xoá case đã ghi nhận bên "Ghi
  //   nhận case vi phạm" (menu đó không lưu liên kết ngược tới job) — chỉ
  //   cảnh báo, để anh/chị tự vào xoá case tương ứng.
  // - Không vi phạm -> Có vi phạm: mở lại đúng luồng cũ, chuyển sang "Ghi
  //   nhận case vi phạm" điền sẵn Chủ đề/Đối tượng/Vùng, bắt buộc ghi case.
  async function handleAdjustToKoViPham(job) {
    if (!confirm(
      `Đổi kết quả task "${job.ten_chu_de}" từ "Có vi phạm" thành "Không vi phạm"?\n\n` +
      `Hệ thống KHÔNG tự xóa case đã ghi nhận cho task này bên menu "Ghi nhận case vi phạm Ver1" — ` +
      `anh/chị cần tự vào đó xóa case tương ứng, tránh còn sót case của 1 task đã đổi lại "Không vi phạm".`
    )) return;
    setBusyId(job.id);
    try {
      await completeChuDeJob(job.id, { ket_qua_vi_pham: "Không vi phạm" });
      load();
    } catch (err) {
      alert(err.message || "Đổi kết quả thất bại");
    } finally {
      setBusyId(null);
    }
  }

  function handleAdjustToCoViPham(job) {
    const params = new URLSearchParams({
      jobId: String(job.id),
      chu_de: job.ten_chu_de || "",
      doi_tuong: [job.ma_shop, job.ten_shop].filter(Boolean).join(" - "),
      vung: job.vung || "",
    });
    router.push(`/ghi-nhan-case?${params.toString()}`);
  }

  function afterComplete() {
    setCompletingJob(null);
    load();
  }

  // Chốt 08/09 — gộp lại thành 1 nút "Tải file" duy nhất (thay vì mỗi
  // file 1 nút ghi tên file dài dòng, nhìn rối) — bấm 1 lần tải hết TẤT
  // CẢ file data check đã đính kèm (job có nhiều file thì tải lần lượt
  // từng file, mỗi lần 1 lượt "Lưu file" riêng của trình duyệt).
  async function handleDownloadAll(job) {
    for (const f of job.data_files || []) {
      try {
        await downloadChuDeJobFile(job.id, f.id, f.file_name);
      } catch (err) {
        alert(`Tải file "${f.file_name}" thất bại: ${err.message || ""}`);
      }
    }
  }

  async function handleDownloadResult(job) {
    try {
      await downloadChuDeJobResultFile(job.id, job.result_file_name);
    } catch (err) {
      alert(err.message || "Tải file thất bại");
    }
  }

  async function handleDelete(job) {
    if (!confirm(`Xóa task "${job.ten_chu_de}"?`)) return;
    try {
      await deleteChuDeJob(job.id);
      load();
    } catch (err) {
      alert(err.message || "Xóa thất bại");
    }
  }

  return (
    <Layout crumb="Theo dõi chủ đề Ver1">
      <div className="page-head">
        <h1>Theo dõi chủ đề Ver1</h1>
        {!canUpload && (
          <p>Bấm "Nhận Task" để nhận xử lý — task có file data check sẽ hiện nút tải về.</p>
        )}
      </div>

      {/* Bộ chọn tháng + Xuất data (chốt 27/08, dời vị trí lần 2) — khi
          đang hiện được card "Cập nhập chủ đề mới" thì 2 nút này dời vào
          chung 1 hàng với 3 nút ở đó (canh phải). Còn lại (viewer không
          canUpload) vẫn cần chỗ hiện riêng để không mất luôn chức năng
          chọn tháng. Form Sửa/Thêm chủ đề (chốt 08/09) giờ là POPUP nổi
          giữa màn hình (xem JobFormModal cuối trang) — không còn đụng gì
          tới layout phần này nữa nên bỏ hẳn điều kiện showForm ở đây. */}
      {!canUpload && (
        <div className="card" style={{ marginBottom: 14 }}>
          <div className="card-body" style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "14px 18px" }}>
            <select className="month-select" value={thang} onChange={(e) => setThang(e.target.value)}>
              <option value="">Tất cả các tháng</option>
              {months.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
            {exportError && <div style={{ fontSize: 12, color: "var(--danger)" }}>{exportError}</div>}
          </div>
        </div>
      )}

      {canUpload && (
        <BulkUploadCard
          onDone={load} onOpenForm={() => setShowForm(true)}
          thang={thang} setThang={setThang} months={months}
          exporting={exporting} exportError={exportError} onExport={handleExport} canExport={canUpload}
        />
      )}

      {/* 3 tab tình trạng (chốt 27/08) — thay cho cột "Tình trạng" đã bỏ
          khỏi bảng, nằm ngay dưới khung "Cập nhập chủ đề mới". Ô tìm kiếm
          (chốt 08/09) đặt cùng hàng, canh phải — tìm theo TẤT CẢ thông
          tin đang hiển thị trên bảng (xem jobMatchesSearch). */}
      <div className="month-tabs" style={{ justifyContent: "space-between", flexWrap: "wrap" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {CHU_DE_TABS.filter((t) => can(`/theo-doi-chu-de::${t.key}`)).map((t) => {
            const count = jobs.filter((j) => jobMatchesTab(j, t.key)).length;
            const isActive = activeTab === t.key;
            return (
              <div
                key={t.key}
                className="month-tab"
                onClick={() => setActiveTab(t.key)}
                style={isActive
                  ? { background: t.color, borderColor: t.color, color: "#fff" }
                  : { background: t.bg, borderColor: t.color, color: t.color }}
              >
                {t.label} ({count})
              </div>
            );
          })}
        </div>
        <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
          <input
            type="text"
            placeholder="Tìm kiếm..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") handleSearch(); }}
            style={{ width: "5cm", padding: "9px 12px", border: "1.5px solid var(--border)", borderRadius: 8, fontSize: 13.5 }}
          />
          <button onClick={handleSearch} style={searchBtnStyle}>Tìm kiếm</button>
          {searchQuery && (
            <button onClick={handleClearSearch} style={{ ...searchBtnStyle, background: "var(--border)", color: "var(--text-900)" }}>
              Xóa lọc
            </button>
          )}
        </div>
      </div>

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
                  <SortTh label="Ngày Upload" sortKey="upload_date" sortState={sort.state} onSort={sort.onSort} />
                  <SortTh label="Tên Chủ Đề" sortKey="ten_chu_de" sortState={sort.state} onSort={sort.onSort} align="left" />
                  <SortTh label="Vùng" sortKey="vung" sortState={sort.state} onSort={sort.onSort} />
                  <SortTh label="Tên Shop" sortKey="ten_shop" sortState={sort.state} onSort={sort.onSort} align="left" />
                  <SortTh label="Nội Dung Vi Phạm" sortKey="noi_dung_vi_pham" sortState={sort.state} onSort={sort.onSort} align="left" />
                  <SortTh label="NV Check" sortKey="nhan_vien_phu_trach" sortState={sort.state} onSort={sort.onSort} align="left" />
                  <SortTh label="Ngày Check" sortKey="ngay_bat_dau_check" sortState={sort.state} onSort={sort.onSort} />
                  <SortTh label="Số ngày xử lý" sortKey="so_ngay_xu_ly" sortState={sort.state} onSort={sort.onSort} />
                  <SortTh label="Kết quả" sortKey="ket_qua_vi_pham" sortState={sort.state} onSort={sort.onSort} />
                  {canSeeUploader && (
                    <SortTh label="Người upload" sortKey="nguoi_upload" sortState={sort.state} onSort={sort.onSort} align="left" />
                  )}
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {visibleJobs.length === 0 && (
                  <tr><td colSpan={canSeeUploader ? 10 : 9} style={{ textAlign: "center", color: "var(--text-400)" }}>
                    {searchQuery ? "Không tìm thấy task nào khớp từ khoá tìm kiếm." : "Không có task nào ở tình trạng này."}
                  </td></tr>
                )}
                {sortedJobs.map((job) => {
                  const supporters = job.supporters || [];
                  const mine = me && job.claimed_by_user_id === me.id;
                  const isSupporter = me && supporters.some((s) => s.user_id === me.id);
                  const canAccessFiles = mine || isSupporter || isAdmin; // chỉ NV đã nhận đúng job này (chính/hỗ trợ, hoặc admin) mới tải file được
                  const canComplete = (mine || isSupporter || isAdmin) && job.trang_thai === "Đang xử lý";
                  const canUnclaim = canUpload && job.trang_thai === "Đang xử lý"; // admin/editor — job gặp rủi ro, trả về Chưa nhận
                  // Thêm người hỗ trợ (25/08): CHỈ người phụ trách chính thấy được (không
                  // phải người hỗ trợ, không phải user khác) — admin/editor thấy ở mọi job.
                  const canAddSupporters = (mine || canUpload) && job.trang_thai === "Đang xử lý";
                  // Điều chỉnh lại kết quả task ĐÃ Hoàn tất (chốt 06/09) — cùng
                  // nhóm người được phép đánh dấu hoàn tất (người nhận/hỗ trợ/admin).
                  const canAdjustResult = (mine || isSupporter || isAdmin) && job.trang_thai === "Hoàn tất";
                  const busy = busyId === job.id;
                  const soNgay = soNgayXuLy(job.ngay_bat_dau_check);
                  return (
                    <tr key={job.id}>
                      <td>{job.upload_date}</td>
                      <td style={{ textAlign: "left" }}>{job.ten_chu_de}</td>
                      <td>{job.vung || "-"}</td>
                      <td style={{ textAlign: "left" }}>{shopDisplay(job)}</td>
                      <td style={{ textAlign: "left" }}>{job.noi_dung_vi_pham || "-"}</td>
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
                        {job.ket_qua_vi_pham || "-"}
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
                          {canAccessFiles && (job.data_files || []).length > 0 && (
                            <button className="fbtn" onClick={() => handleDownloadAll(job)}>
                              Tải file
                            </button>
                          )}
                          {job.has_result_file && canAccessFiles && (
                            <button className="fbtn" onClick={() => handleDownloadResult(job)}>
                              Tải kết quả
                            </button>
                          )}
                          {canComplete && (
                            <button className="fbtn" onClick={() => setCompletingJob(job)}>
                              Đánh dấu hoàn tất
                            </button>
                          )}
                          {canAdjustResult && job.ket_qua_vi_pham === "Có vi phạm" && (
                            <button className="fbtn" disabled={busy} onClick={() => handleAdjustToKoViPham(job)}>
                              {busy ? "Đang đổi..." : "Đổi thành Không vi phạm"}
                            </button>
                          )}
                          {canAdjustResult && job.ket_qua_vi_pham === "Không vi phạm" && (
                            <button className="fbtn" onClick={() => handleAdjustToCoViPham(job)}>
                              Đổi thành Có vi phạm
                            </button>
                          )}
                          {canAddSupporters && (
                            <button className="fbtn" onClick={() => setAddingSupportersJob(job)}>
                              Thêm người hỗ trợ
                            </button>
                          )}
                          {canUnclaim && (
                            <button className="fbtn" disabled={busy} onClick={() => handleUnclaim(job)}>
                              {busy ? "Đang trả..." : "Trả lại (chờ nhận)"}
                            </button>
                          )}
                          {isAdmin && (can("/theo-doi-chu-de::sua-job") || can("/theo-doi-chu-de::xoa-job")) && (
                            <div style={{ display: "flex", gap: 6 }}>
                              {can("/theo-doi-chu-de::sua-job") && (
                                <button className="fbtn" onClick={() => { setEditingJob(job); setShowForm(true); }}>Sửa</button>
                              )}
                              {can("/theo-doi-chu-de::xoa-job") && (
                                <button className="fbtn danger" onClick={() => handleDelete(job)}>Xóa</button>
                              )}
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
      {completingJob && (
        <CompleteJobModal job={completingJob} onDone={afterComplete} onCancel={() => setCompletingJob(null)} />
      )}
      {/* Chốt 08/09 — form Sửa/Thêm chủ đề đổi thành POPUP nổi giữa màn
          hình (trước đây nằm cố định trên đầu trang, bấm "Sửa" ở dòng nào
          xa phía dưới cũng phải cuộn ngược lên đầu mới thao tác được). */}
      {showForm && (
        <JobFormCard editingJob={editingJob} onDone={afterSave} onCancel={closeForm} />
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
