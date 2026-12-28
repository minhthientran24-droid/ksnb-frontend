import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import Link from "next/link";
import { getUser, getMyAllowedMenusCached } from "../lib/api";

const NAV_ITEMS = [
  { href: "/", icon: "🏠", label: "Trang chủ" },
  { href: "/chat-nhom", icon: "💬", label: "Chat nhóm", hideForRoles: ["admin", "editor", "editor_base", "viewer"] }, // chốt 22/10: chỉ super_admin
  { href: "/bao-cao", icon: "▤", label: "Báo cáo tháng", hideForRoles: ["editor_base"] },
  { href: "/ho-tro-kiem-ke", icon: "🧰", label: "Hỗ Trợ Kiểm Kê" },
  // Chốt 09/09 — menu mới, nhiều tab hỗ trợ xử lý cho shop, dành cho TẤT
  // CẢ role (không có hideForRoles), tab đầu tiên "Hỗ trợ check lệch tồn VX".
  { href: "/ho-tro-shop", icon: "🛟", label: "Hỗ trợ shop" },
  // Chốt 28/12 — mở cho MỌI loại user, kể cả Guest/LAB (không qua phân quyền).
  { href: "/ho-tro-gpp", icon: "💊", label: "Hỗ Trợ GPP", moiUser: true },
  // Chốt 18/11 — "Kiểm kê LAB" đã dời vào menu LAB HOUSE (tab con, tạm chỉ super_admin).
  { href: "/tong-hop-mail", icon: "🤖", label: "Tổng hợp mail AI" }, // menu thử nghiệm: chỉ super_admin (backend menu_permissions DEFAULT_DENY)
  // Chốt 08/10 — tra cứu thông tin shop theo Mã shop, dành cho TẤT CẢ role
  // (không hideForRoles, menu_permissions mặc định cho phép mọi role).
  { href: "/tra-cuu-thong-tin", icon: "🔎", label: "Tra cứu thông tin" },
  { href: "/theo-doi-kiem-ke", icon: "▦", label: "Theo dõi kiểm kê" },
  // Chốt 23/09 — dời từ ADMIN_ITEMS lên đây (đứng ngay sau bản gốc "Theo
  // dõi chủ đề" cho dễ tìm) vì anh Thiện đã mở quyền dùng cho editor/
  // editor_base/viewer qua menu_permissions — không còn là menu riêng
  // admin nữa, nên bỏ hẳn hideForRoles hardcode, để menu_permissions
  // (allowed_menus) quyết định hoàn toàn, giống hệt các menu "bản thật"
  // khác trong danh sách này.
  { href: "/theo-doi-chu-de-v2", icon: "🎯", label: "Theo dõi chủ đề" },
  // Chốt 26/10 — menu thử nghiệm CHỈ super_admin: giao dịch Nhập khác / Xuất khác kéo từ EHO
  { href: "/xknk-eho", icon: "🔄", label: "Đồng bộ EHO", hideForRoles: ["editor", "editor_base", "viewer"] },
  { href: "/de-xuat-kiem-ke", icon: "📮", label: "Đề xuất kiểm kê", hideForRoles: ["editor_base", "viewer"] },
  // Chốt 23/09 — cùng lý do dời lên như "Theo dõi chủ đề" ở trên.
  { href: "/ghi-nhan-case-v2", icon: "🚨", label: "Ghi nhận case vi phạm" },
  { href: "/nhan-su", icon: "🧑‍💼", label: "Giới thiệu nhân sự KSNB" },
  { href: "/hoat-dong", icon: "🎉", label: "Hoạt động phòng ban" },
  { href: "/lich-nghi", icon: "🏖️", label: "Lịch làm việc & nghỉ phép" },
  // Trang tự giới hạn nội dung theo role (chỉ admin/super_admin thấy 3 tab
  // Chia lịch/Dời lịch/Phân loại shop, "editor" chỉ thấy tab "Thống kê" —
  // chốt 27/08) — để ở NAV_ITEMS (không phải ADMIN_ITEMS) để hiện được cho editor.
  { href: "/lich-lam-viec", icon: "🗓️", label: "Phân công KSNB kiểm kê", hideForRoles: ["viewer", "editor_base"] },
];

const ADMIN_ITEMS = [
  { href: "/tai-len-du-lieu", icon: "⬆️", label: "Tải lên dữ liệu", hideForRoles: ["editor", "editor_base", "viewer"] },
  { href: "/quan-ly-tai-khoan", icon: "🔑", label: "Quản lý tài khoản", hideForRoles: ["editor", "editor_base", "viewer"] },
  { href: "/lab-house", icon: "🧪", label: "LAB HOUSE", hideForRoles: ["editor_base", "viewer"] }, // chốt 18/11: đổi tên từ "Giám sát GPS"; Giám sát GPS là tab con; chốt 27/11: mở cho admin + editor
  { href: "/nhan-hang-lab", icon: "📦", label: "Nhận hàng Long Châu LAB", hideForRoles: ["admin", "editor", "editor_base", "viewer"] }, // chốt 18/11: user loại LAB luôn thấy; admin quản lý (mặc định chỉ super_admin)
  { href: "/nhat-ky-hoat-dong", icon: "📊", label: "Nhật ký hoạt động", hideForRoles: ["admin", "editor", "editor_base", "viewer"] },
];
// Chốt 16/10 — 2 menu bản cũ (Ver1) dời xuống CUỐI CÙNG của sidebar, chỉ super_admin thấy (từ 22/10; trước đó cả admin)
// (hideForRoles khi chưa tải xong phân quyền; sau đó theo menu_permissions: editor/editor_base/viewer = false).
const LEGACY_ITEMS = [
  { href: "/theo-doi-chu-de", icon: "☰", label: "Theo dõi chủ đề Ver1", hideForRoles: ["admin", "editor", "editor_base", "viewer"] },
  { href: "/ghi-nhan-case", icon: "📝", label: "Ghi nhận case vi phạm Ver1", hideForRoles: ["admin", "editor", "editor_base", "viewer"] },
];
// Chốt 26/10 — menu RIÊNG của Guest Account, đứng DƯỚI CÙNG. Guest chỉ thấy đúng mục này; super_admin thấy mọi mục;
// role khác chỉ thấy khi super_admin tick quyền "/tra-cuu-truy-thu" (mặc định ẩn).
const GUEST_ITEMS = [
  { href: "/tra-cuu-truy-thu", icon: "💰", label: "Tra cứu thông tin Truy thu", guestMenu: true, hideForRoles: ["admin", "editor", "editor_base", "viewer"] },
  { href: "/thong-ke-kiem-ke", icon: "📊", label: "Thống kê Kiểm Kê", guestMenu: true, hideForRoles: ["admin", "editor", "editor_base", "viewer"] },
  { href: "/quan-ly-tk", icon: "⚙️", label: "Cài đặt TK", guestMenu: true, hideForRoles: ["admin", "editor", "editor_base", "viewer"] },
];
// Chốt 13/12 — "Gửi mail BCKS" đứng DƯỚI CÙNG sidebar, chỉ super_admin thấy (khoá cứng + backend menu_permissions chặn các role khác).
const BOTTOM_ITEMS = [
  { href: "/gui-mail-bcks", icon: "📧", label: "Gửi mail BCKS", superOnly: true },
];
const STORAGE_KEY = "ksnb_sidebar_collapsed";

export default function Sidebar() {
  const router = useRouter();
  const [myRole, setMyRole] = useState(null);
  // Danh sách menu_key được phép — cấu hình động qua "Quản lý phân quyền"
  // (chốt 31/08). null = chưa tải xong, tạm dùng hideForRoles hardcode ở
  // trên làm phương án hiển thị ngay (đỡ chớp menu rỗng lúc đầu) — super_admin
  // luôn full quyền, khỏi cần gọi API.
  const [allowedMenus, setAllowedMenus] = useState(null);
  const [collapsed, setCollapsed] = useState(false);
  // Menu dạng ngăn kéo (drawer) riêng cho mobile — độc lập với "collapsed"
  // (tính năng thu gọn còn icon dành cho desktop, không dùng trên mobile).
  const [mobileOpen, setMobileOpen] = useState(false);
  // Tooltip tên menu khi thu gọn (chốt 30/08) — dùng position:fixed + toạ
  // độ tính tay lúc hover thay vì absolute lồng trong .sb-item, vì .sb-item
  // (overflow:hidden) và .sb-nav (overflow-y:auto, kéo theo overflow-x bị
  // ép thành "auto" luôn theo spec CSS) đều CẮT MẤT tooltip cũ — tooltip
  // trước giờ chưa từng hiện ra được dù code đã có sẵn.
  const [hoveredTip, setHoveredTip] = useState(null); // {label, top, left}

  useEffect(() => {
    const me = getUser();
    setMyRole(me?.role || null);
    const saved = typeof window !== "undefined" && localStorage.getItem(STORAGE_KEY);
    if (saved === "1") setCollapsed(true);
    if (me && me.role !== "super_admin") {
      getMyAllowedMenusCached().then((r) => setAllowedMenus(r.allowed_menus || [])).catch(() => {});
    }
  }, []);

  // Tự đóng menu ngăn kéo mỗi khi chuyển trang, đỡ phải tự tay đóng.
  useEffect(() => {
    setMobileOpen(false);
  }, [router.pathname]);

  function toggleCollapsed() {
    const next = !collapsed;
    setCollapsed(next);
    setHoveredTip(null);
    localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
  }

  const isActive = (href) =>
    href === "/" ? router.pathname === "/" : router.pathname.startsWith(href);

  // super_admin: luôn thấy hết. Đã tải xong danh sách động: theo đúng danh
  // sách đó. Chưa tải xong: tạm theo hideForRoles hardcode (không chớp menu).
  function isVisible(item) {
    if (item.superOnly) return myRole === "super_admin"; // khoá cứng: không phụ thuộc phân quyền động
    if (item.moiUser || myRole === "super_admin") return true;
    if (myRole === "lab") return item.href === "/nhan-hang-lab" || item.href === "/quan-ly-tk"; // user LAB: menu Nhận hàng Long Châu LAB + Quản lý TK (đổi mật khẩu) (chốt 18/11)
    if (myRole === "admin_lab") return ["/lab-house", "/nhan-hang-lab", "/quan-ly-tk"].includes(item.href); // Admin Lab: LAB HOUSE + Nhận hàng LAB + Quản lý TK (chốt 20/11)
    if (myRole === "guest") return item.guestMenu === true; // Guest Account: chỉ thấy menu riêng của Guest (chốt 26/10)
    if (allowedMenus) return allowedMenus.includes(item.href);
    return !item.hideForRoles?.includes(myRole);
  }

  function handleItemMouseEnter(e, item) {
    if (!collapsed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setHoveredTip({ label: item.label, top: rect.top + rect.height / 2, left: rect.right + 10 });
  }
  function handleItemMouseLeave() {
    setHoveredTip(null);
  }

  function renderItem(item) {
    return (
      <Link key={item.href} href={item.href}>
        <div
          className={`sb-item ${isActive(item.href) ? "active" : ""}`}
          onMouseEnter={(e) => handleItemMouseEnter(e, item)}
          onMouseLeave={handleItemMouseLeave}
        >
          <span className="ic">{item.icon}</span>
          <span className="sb-item-label">{item.label}</span>
        </div>
      </Link>
    );
  }

  const visibleNavItems = NAV_ITEMS.filter(isVisible);
  const visibleAdminItems = ADMIN_ITEMS.filter(isVisible);
  const visibleLegacyItems = LEGACY_ITEMS.filter(isVisible);
  const visibleGuestItems = GUEST_ITEMS.filter(isVisible);
  const visibleBottomItems = BOTTOM_ITEMS.filter(isVisible);

  return (
    <>
      <button
        className="sb-mobile-toggle"
        aria-label="Mở menu"
        onClick={() => setMobileOpen((v) => !v)}
      >
        ☰
      </button>
      {mobileOpen && <div className="sb-mobile-backdrop" onClick={() => setMobileOpen(false)} />}

      <aside className={`sidebar ${collapsed ? "collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
        <div className="sb-logo">
          {!collapsed && <div className="logo-text"><span className="ten-day">Phòng Kiểm Soát Nội Bộ</span><span className="ten-gon">Phòng KSNB</span></div>}
        </div>

        <nav className="sb-nav">
          {visibleNavItems.map(renderItem)}

          {visibleAdminItems.length > 0 && (
            <>
              <div style={{ height: 1, background: "rgba(255,255,255,0.08)", margin: "10px 14px" }} />
              {visibleAdminItems.map(renderItem)}
            </>
          )}

          {visibleLegacyItems.length > 0 && (
            <>
              <div style={{ height: 1, background: "rgba(255,255,255,0.08)", margin: "10px 14px" }} />
              {visibleLegacyItems.map(renderItem)}
            </>
          )}

          {visibleGuestItems.length > 0 && (
            <>
              <div style={{ height: 1, background: "rgba(255,255,255,0.08)", margin: "10px 14px" }} />
              {visibleGuestItems.map(renderItem)}
            </>
          )}

          {visibleBottomItems.length > 0 && (
            <>
              <div style={{ height: 1, background: "rgba(255,255,255,0.08)", margin: "10px 14px" }} />
              {visibleBottomItems.map(renderItem)}
            </>
          )}
        </nav>

        <div className="sb-toggle" onClick={toggleCollapsed}>
          <span className="sb-toggle-icon">{collapsed ? "»" : "«"}</span>
          <span className="sb-toggle-label">Thu gọn menu</span>
        </div>
      </aside>

      {collapsed && hoveredTip && (
        <div className="sb-tooltip-fixed" style={{ top: hoveredTip.top, left: hoveredTip.left }}>
          {hoveredTip.label}
        </div>
      )}
    </>
  );
}
