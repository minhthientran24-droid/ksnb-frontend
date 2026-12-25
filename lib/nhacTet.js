// Nhạc đón năm mới không lời: giai điệu "Auld Lang Syne" (dân ca Scotland, thuộc phạm vi công cộng), phát bằng Web Audio — không cần file nhạc.
const N = { C3: 130.81, F3: 174.61, A3: 220, Bb2: 116.54, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, C5: 523.25, D5: 587.33 };
const NHIP = 60 / 92; // giây cho 1 phách

// [nốt, số phách]
const GIAI_DIEU = [
  ["C4", 1],
  ["F4", 1.5], ["E4", 0.5], ["F4", 1], ["A4", 1], ["G4", 1.5], ["F4", 0.5], ["G4", 1], ["A4", 1],
  ["F4", 1.5], ["F4", 0.5], ["A4", 1], ["C5", 1], ["D5", 3], ["D5", 1],
  ["C5", 1.5], ["A4", 0.5], ["A4", 1], ["F4", 1], ["G4", 1.5], ["F4", 0.5], ["G4", 1], ["A4", 1],
  ["F4", 1.5], ["D4", 0.5], ["D4", 1], ["C4", 1], ["F4", 3], ["D5", 1],
  ["C5", 1.5], ["A4", 0.5], ["A4", 1], ["F4", 1], ["G4", 1.5], ["F4", 0.5], ["G4", 1], ["D5", 1],
  ["C5", 1.5], ["A4", 0.5], ["A4", 1], ["C5", 1], ["D5", 3], ["D5", 1],
  ["C5", 1.5], ["A4", 0.5], ["A4", 1], ["F4", 1], ["G4", 1.5], ["F4", 0.5], ["G4", 1], ["A4", 1],
  ["F4", 1.5], ["D4", 0.5], ["D4", 1], ["C4", 1], ["F4", 4],
];
// Bè trầm: mỗi ô nhịp 4 phách một nốt (bắt đầu sau nốt lấy đà)
const TRAM = ["F3", "C3", "F3", "Bb2", "F3", "C3", "Bb2", "F3", "F3", "C3", "F3", "Bb2", "F3", "C3", "Bb2", "F3"];

// onPhat: gọi khi nhạc THẬT SỰ kêu (trình duyệt có thể chặn tới khi người dùng chạm vào trang)
export function taoNhacTet(onPhat) {
  const Ctx = typeof window !== "undefined" && (window.AudioContext || window.webkitAudioContext);
  if (!Ctx) return null;
  const ctx = new Ctx();
  const ra = ctx.createGain();
  ra.gain.value = 0.16;
  ra.connect(ctx.destination);
  let hen = null;

  function not(tanSo, luc, dai, to, loai) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = loai;
    o.frequency.value = tanSo;
    g.gain.setValueAtTime(0.0001, luc);
    g.gain.exponentialRampToValueAtTime(to, luc + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, luc + dai);
    o.connect(g).connect(ra);
    o.start(luc);
    o.stop(luc + dai + 0.05);
  }

  function xepBai() {
    const dau = ctx.currentTime + 0.15;
    let t = dau;
    for (const [ten, phach] of GIAI_DIEU) {
      const dai = phach * NHIP;
      not(N[ten], t, dai * 1.15, 0.9, "triangle"); // tiếng hộp nhạc
      not(N[ten] * 2, t, dai * 0.6, 0.18, "sine");
      t += dai;
    }
    TRAM.forEach((ten, i) => {
      const luc = dau + NHIP + i * 4 * NHIP;
      not(N[ten], luc, 4 * NHIP, 0.35, "sine");
      not(N[ten] * 2, luc + 2 * NHIP, 2 * NHIP, 0.16, "sine");
    });
    hen = setTimeout(xepBai, (t - ctx.currentTime + 1.5) * 1000); // hết bài thì lặp lại
  }

  let tat = false;
  // Chỉ xếp nốt khi âm thanh đã chạy được, tránh các vòng nhạc dồn lên nhau trong lúc bị chặn
  const chay = () => {
    ctx.resume().then(() => {
      if (tat) return;
      if (document.hidden) { ctx.suspend(); return; }
      if (!hen) xepBai();
      onPhat?.();
    }).catch(() => {});
  };
  const theoTab = () => { if (document.hidden) ctx.suspend(); else chay(); };
  return {
    play() {
      document.addEventListener("visibilitychange", theoTab);
      if (!document.hidden) chay();
    },
    stop() {
      tat = true;
      clearTimeout(hen);
      hen = null;
      document.removeEventListener("visibilitychange", theoTab);
      ctx.close().catch(() => {});
    },
  };
}

// Nhạc admin tải lên: phát lần lượt từng bài, hết danh sách thì quay lại bài đầu. onHong: không bài nào phát được.
export function taoNhacFile(urls, onHong, onPhat) {
  if (typeof window === "undefined" || !urls.length) return null;
  const audio = new Audio();
  audio.volume = 0.6;
  let i = 0;
  let loi = 0;
  const keu = () => { if (!document.hidden) audio.play().catch(() => {}); };
  const nap = () => { audio.src = urls[i]; keu(); };
  audio.onplaying = () => onPhat?.();
  const tiep = () => { i = (i + 1) % urls.length; nap(); };
  audio.onended = () => { loi = 0; tiep(); };
  audio.onerror = () => { loi += 1; if (loi < urls.length) tiep(); else onHong?.(); };
  const theoTab = () => { if (document.hidden) audio.pause(); else keu(); };
  return {
    play() {
      if (!audio.src) nap(); else keu();
      document.addEventListener("visibilitychange", theoTab);
    },
    stop() {
      document.removeEventListener("visibilitychange", theoTab);
      audio.onended = null;
      audio.onerror = null;
      audio.onplaying = null;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    },
  };
}
