// "Ghi nhớ đăng nhập" (chốt 27/12): lưu email + mật khẩu NGAY TRÊN MÁY người dùng (IndexedDB) để lần sau điền sẵn.
// Mật khẩu được mã hoá AES-GCM bằng khoá không xuất ra ngoài được, nên mở công cụ trình duyệt cũng không đọc thấy chữ.
const DB = "ksnb_ghi_nho";
const KHO = "kv";
const KHOA = "dang_nhap";

function moKho() {
  return new Promise((ok, loi) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(KHO);
    req.onsuccess = () => ok(req.result);
    req.onerror = () => loi(req.error);
  });
}

async function thaoTac(mode, lam) {
  const db = await moKho();
  try {
    return await new Promise((ok, loi) => {
      const tx = db.transaction(KHO, mode);
      const req = lam(tx.objectStore(KHO));
      tx.oncomplete = () => ok(req.result);
      tx.onerror = tx.onabort = () => loi(tx.error);
    });
  } finally {
    db.close();
  }
}

export async function luuDangNhap(email, password) {
  try {
    const banGhi = { email };
    // Trình duyệt không hỗ trợ mã hoá (trang không chạy https) -> chỉ nhớ email, không lưu mật khẩu dạng chữ thường.
    if (window.crypto?.subtle) {
      banGhi.key = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
      banGhi.iv = crypto.getRandomValues(new Uint8Array(12));
      banGhi.data = await crypto.subtle.encrypt({ name: "AES-GCM", iv: banGhi.iv }, banGhi.key, new TextEncoder().encode(password));
    }
    await thaoTac("readwrite", (kho) => kho.put(banGhi, KHOA));
  } catch (e) { /* không lưu được thì thôi, vẫn đăng nhập bình thường */ }
}

export async function docDangNhap() {
  try {
    const banGhi = await thaoTac("readonly", (kho) => kho.get(KHOA));
    if (!banGhi) return null;
    let password = "";
    if (banGhi.data) {
      const goc = await crypto.subtle.decrypt({ name: "AES-GCM", iv: banGhi.iv }, banGhi.key, banGhi.data);
      password = new TextDecoder().decode(goc);
    }
    return { email: banGhi.email, password };
  } catch (e) {
    return null;
  }
}

export async function xoaDangNhap() {
  try {
    await thaoTac("readwrite", (kho) => kho.delete(KHOA));
  } catch (e) { /* bỏ qua */ }
}

// Sau khi đổi mật khẩu (hoặc mật khẩu đã lưu không còn đúng): giữ lại email, bỏ mật khẩu cũ.
export async function quenMatKhauDaNho() {
  try {
    const banGhi = await thaoTac("readonly", (kho) => kho.get(KHOA));
    if (banGhi) await thaoTac("readwrite", (kho) => kho.put({ email: banGhi.email }, KHOA));
  } catch (e) { /* bỏ qua */ }
}
