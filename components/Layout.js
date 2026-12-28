import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Sidebar from "./Sidebar";
import BirthdayPopup from "./BirthdayPopup";
import { getToken, getUser, clearSession, getMyAllowedMenusCached, avatarSrc, getMyProfile, updateStoredUser } from "../lib/api";

// Chức danh + ảnh đại diện lấy từ hồ sơ tài khoản (chốt 26/10) — nạp 1 lần mỗi lần mở web, phiên cũ chưa lưu chức danh cũng tự có.
let _profileSynced = false;

const GUEST_HOME = "/tra-cuu-truy-thu"; // trang đầu của Guest Account
const GUEST_PAGES = ["/tra-cuu-truy-thu", "/thong-ke-kiem-ke", "/quan-ly-tk", "/doi-mat-khau"]; // các trang Guest được vào
const OPEN_PAGES = ["/ho-tro-gpp"]; // trang mở cho MỌI loại user, không qua phân quyền (chốt 28/12)

// Rút gọn pathname về đúng menu_key gốc (VD "/bao-cao/2026-08" ->
// "/bao-cao") — khớp danh mục menu bên backend (menu_permissions.py).
function menuKeyFromPathname(pathname) {
  if (!pathname || pathname === "/") return "/";
  const first = pathname.split("/").filter(Boolean)[0];
  return "/" + first;
}

// Chốt 23/09 lần 2 — đổi hiển thị từ "Ver <mã commit> · Cập nhật <ngày
// giờ>" sang thuần số "Ver:<tháng>.<ngày>.<giờ><phút>" (VD commit lúc
// 08:05 ngày 23/09 -> "Ver:9.23.0805") theo đúng yêu cầu anh Thiện —
// nhìn chuyên nghiệp hơn, và bản thân số đã nói lên ngày giờ nên không
// cần thêm phần "Cập nhật ..." riêng nữa. Tháng KHÔNG đệm số 0 (9, không
// phải 09), ngày/giờ/phút đệm đủ 2 chữ số. Vẫn giữ mã commit + giờ ISO
// đầy đủ ở tooltip (hover) để tra chính xác khi cần, không hiện ra ngoài.
function AppVersionTag() {
  const version = process.env.NEXT_PUBLIC_APP_VERSION;
  const commitTime = process.env.NEXT_PUBLIC_APP_COMMIT_TIME;
  if (!commitTime) return null;
  const d = new Date(commitTime);
  if (isNaN(d.getTime())) return null;
  const pad = (n) => String(n).padStart(2, "0");
  const verText = `${d.getMonth() + 1}.${pad(d.getDate())}.${pad(d.getHours())}${pad(d.getMinutes())}`;
  return (
    <span
      title={`Mã commit: ${version || "?"} — ${commitTime}`}
      style={{ fontSize: 11, color: "var(--text-400, #8B93A5)", whiteSpace: "nowrap", margin: "0 8px" }}
    >
      Ver:{verText}
    </span>
  );
}

export default function Layout({ crumb, children }) {
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }
    const u = getUser();
    // Bắt đổi mật khẩu trước khi vào bất kỳ trang nào khác
    if (u?.must_change_password && router.pathname !== "/doi-mat-khau") {
      router.replace("/doi-mat-khau");
      return;
    }
    setUser(u);

    if (OPEN_PAGES.includes(router.pathname)) {
      setChecked(true);
      return;
    }

    // Guest Account (chốt 26/10): chỉ được vào menu riêng của Guest, mọi đường dẫn khác chuyển về đó.
    if (u?.role === "guest") {
      if (!GUEST_PAGES.includes(router.pathname)) {
        router.replace(GUEST_HOME);
        return;
      }
      setChecked(true);
      return;
    }

    // User loại LAB (chốt 18/11): chỉ được vào menu Nhận hàng Long Châu LAB + Quản lý TK (+ đổi mật khẩu), mọi đường dẫn khác chuyển về đó.
    if (u?.role === "lab") {
      if (!["/nhan-hang-lab", "/quan-ly-tk", "/doi-mat-khau"].includes(router.pathname)) {
        router.replace("/nhan-hang-lab");
        return;
      }
      setChecked(true);
      return;
    }

    // Admin Lab (chốt 20/11): chỉ LAB HOUSE + Nhận hàng Long Châu LAB + Quản lý TK (+ đổi mật khẩu).
    if (u?.role === "admin_lab") {
      if (!["/lab-house", "/nhan-hang-lab", "/quan-ly-tk", "/doi-mat-khau"].includes(router.pathname)) {
        router.replace("/nhan-hang-lab");
        return;
      }
      setChecked(true);
      return;
    }

    // Chặn vào thẳng URL nếu role không có quyền menu này (chốt 31/08, xem
    // "Quản lý phân quyền") — super_admin luôn qua, "/" (Trang chủ) luôn
    // cho qua (tránh vòng lặp chuyển hướng nếu lỡ tự khoá cả Trang chủ).
    const menuKey = menuKeyFromPathname(router.pathname);
    if (u && u.role !== "super_admin" && menuKey !== "/" && router.pathname !== "/doi-mat-khau") {
      getMyAllowedMenusCached()
        .then((r) => {
          if (!(r.allowed_menus || []).includes(menuKey)) {
            router.replace("/");
            return;
          }
          setChecked(true);
        })
        // Lỗi mạng khi kiểm tra quyền — không khoá oan người dùng ra khỏi
        // trang, cứ cho vào (đúng tinh thần: đây là chặn ở frontend, không
        // phải lớp bảo mật API chính).
        .catch(() => setChecked(true));
      return;
    }
    setChecked(true);
  }, [router]);

  useEffect(() => {
    if (_profileSynced || !getToken()) return;
    _profileSynced = true;
    getMyProfile()
      .then((p) => updateStoredUser({ position: p.position || "", avatar_url: p.avatar_url || null }))
      .catch(() => { _profileSynced = false; });
  }, []);

  // Ảnh đại diện vừa đổi (trang Quản lý TK) -> cập nhật thanh trên cùng ngay, không cần tải lại trang.
  useEffect(() => {
    const onUpdated = () => setUser(getUser());
    window.addEventListener("ksnb-user-updated", onUpdated);
    return () => window.removeEventListener("ksnb-user-updated", onUpdated);
  }, []);

  function handleLogout() {
    clearSession();
    router.replace("/login");
  }

  // Tránh chớp nội dung trước khi biết đã đăng nhập hay chưa
  if (!checked) return null;

  const initials = (user?.full_name || "?")
    .split(" ")
    .slice(-2)
    .map((w) => w[0])
    .join("")
    .toUpperCase();

  return (
    <div className="shell">
      <Sidebar />
      <div className="main">
        <div className="topbar">
          <div className="tb-crumb">
            <span className="tb-goc">{user?.role === "lab" || user?.role === "admin_lab" ? "Long Châu Lab" : "KSNB Long Châu"} &nbsp;/&nbsp;{" "}</span>
            <span className="crumb-current">{crumb}</span>
          </div>
          <div className="tb-user">
            <div className="avatar" style={user?.avatar_url ? { background: `url(${avatarSrc(user.avatar_url)}) center/cover`, color: "transparent" } : undefined}>{initials}</div>
            <div className="tb-user-name">
              <span>{user?.full_name}</span>
              {user?.position && <span className="tb-user-pos">{user.position}</span>}
            </div>
            {user?.role !== "lab" && <AppVersionTag />}
            <button className="logout-btn" onClick={handleLogout}>
              Đăng xuất
            </button>
          </div>
        </div>
        <div className="content">{children}</div>
      </div>
      <BirthdayPopup />
    </div>
  );
}
