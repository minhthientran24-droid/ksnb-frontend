import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/router";
import { login, getToken, getUser } from "../lib/api";
import { luuDangNhap, docDangNhap, xoaDangNhap, quenMatKhauDaNho } from "../lib/ghiNhoDangNhap";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [ghiNho, setGhiNho] = useState(false);
  const daNho = useRef(null); // tài khoản đang được ghi nhớ trên máy này

  useEffect(() => {
    docDangNhap().then((d) => {
      if (!d) return;
      daNho.current = d;
      setGhiNho(true);
      setEmail((cu) => cu || d.email);
      setPassword((cu) => cu || d.password);
    });
  }, []);

  // Đăng nhập xong quay lại trang đang định vào (?next=/kiem-ke-lab/xxx). Chỉ nhận đường dẫn nội bộ ("/..." không phải "//...").
  const nextRaw = typeof router.query.next === "string" ? router.query.next : "";
  const nextPath = nextRaw.startsWith("/") && !nextRaw.startsWith("//") && !nextRaw.startsWith("/login") ? nextRaw : "/";
  // User loại LAB (chốt 18/11): đăng nhập xong vào thẳng menu Nhận hàng Long Châu LAB, không qua trang chủ.
  const homeFor = (u) => (u?.role === "lab" || u?.role === "admin_lab" ? "/nhan-hang-lab" : nextPath);

  // Nếu đã đăng nhập rồi thì vào thẳng trang chủ (hoặc trang định vào)
  if (typeof window !== "undefined" && getToken() && router.isReady) {
    router.replace(homeFor(getUser()));
    return null;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await login(email, password);
      // Mật khẩu tạm (bắt đổi ngay) thì không lưu.
      if (ghiNho && !data.must_change_password) await luuDangNhap(email, password);
      else if (!ghiNho) await xoaDangNhap();
      router.push(data.must_change_password ? "/doi-mat-khau" : homeFor(getUser()));
    } catch (err) {
      // Mật khẩu đã lưu không còn đúng (đã đổi / được reset) -> xoá để khỏi điền sẵn sai lần sau.
      const d = daNho.current;
      if (d && d.email === email && d.password === password && String(err.message).includes("Sai email hoặc mật khẩu")) {
        await quenMatKhauDaNho();
        daNho.current = null;
        setPassword("");
      }
      setError(err.message || "Đăng nhập thất bại");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="login-logo">
          <div className="logo-text">
            FPT Retail
            <br />
            <small style={{ fontWeight: 500, opacity: 0.7 }}>Nhà Thuốc Long Châu</small>
          </div>
        </div>
        <div className="login-title">Cổng thông tin KSNB</div>
        <div className="login-sub">
          Đăng nhập để truy cập báo cáo &amp; dashboard kiểm soát nội bộ
        </div>

        {error && <div className="login-error">{error}</div>}

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>Tên đăng nhập (email)</label>
            <input
              type="email"
              name="username"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                // Gõ sang tài khoản khác thì bỏ mật khẩu đã điền sẵn của tài khoản cũ.
                const d = daNho.current;
                if (d && password && password === d.password && e.target.value !== d.email) setPassword("");
              }}
              placeholder="thientm@fpt.com"
            />
          </div>
          <div className="field">
            <label>Mật khẩu</label>
            <input
              type="password"
              name="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </div>
          <label className="login-nho">
            <input
              type="checkbox"
              checked={ghiNho}
              onChange={(e) => {
                setGhiNho(e.target.checked);
                if (!e.target.checked) { daNho.current = null; xoaDangNhap(); }
              }}
            />
            Ghi nhớ đăng nhập trên máy này
          </label>
          <button className="login-btn" type="submit" disabled={loading}>
            {loading ? "Đang đăng nhập..." : "Đăng nhập"}
          </button>
        </form>
        <div className="login-foot">KSNBlongchau.com · Nội bộ Phòng KSNB</div>
      </div>
    </div>
  );
}
