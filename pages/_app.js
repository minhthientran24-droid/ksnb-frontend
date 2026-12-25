import { useEffect } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import { logMenuView } from "../lib/api";
import TetTheme from "../components/TetTheme";
import "../styles/globals.css";

export default function App({ Component, pageProps }) {
  const router = useRouter();
  // Nhật ký hoạt động: ghi mỗi lần user mở 1 trang/menu (backend tự bỏ qua trang không phải menu + trùng trong 3 giây).
  // Chốt 04/12: chỉ ghi khi user THẬT SỰ nhìn thấy màn hình. Tab mở ngầm (trình duyệt khôi phục nhiều tab cùng lúc, tab cũ tự tải lại) thì đợi tới khi user
  // chuyển sang tab đó mới ghi — tránh log "mở menu" hàng loạt trong cùng 1-2 giây không phải do user chủ động.
  useEffect(() => {
    if (!router.isReady) return undefined;
    const path = router.pathname;
    if (typeof document === "undefined" || document.visibilityState === "visible") { logMenuView(path); return undefined; }
    const onVis = () => {
      if (document.visibilityState === "visible") { document.removeEventListener("visibilitychange", onVis); logMenuView(path); }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [router.isReady, router.pathname]);

  // Đăng ký service worker để web đủ điều kiện "Cài đặt như app" trên
  // điện thoại (PWA) — xem public/sw.js, không cache dữ liệu nghiệp vụ.
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
  }, []);

  return (
    <>
      <Head>
        <title>KSNB Long Châu</title>
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
        <meta name="theme-color" content="#1B3B80" />
        <link rel="manifest" href="/manifest.json" />
        <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="KSNB Long Châu" />
      </Head>
      <Component {...pageProps} />
      <TetTheme />
    </>
  );
}
