// Hình trang trí Tết 2027 (Đinh Mùi) tự vẽ bằng SVG: hoa mai, hoa đào, cành hoa, bánh chưng, linh vật dê.

function Canh({ mau, vien, duong }) {
  return [0, 72, 144, 216, 288].map((a) => <path key={a} d={duong} fill={mau} stroke={vien} strokeWidth="0.8" transform={`rotate(${a})`} />);
}

function Nhi({ tim, cham }) {
  return (
    <>
      <circle r="4" fill={tim} />
      {[0, 51, 102, 153, 204, 255, 306].map((a) => (
        <g key={a} transform={`rotate(${a})`}>
          <line x1="0" y1="-3" x2="0" y2="-8" stroke={tim} strokeWidth="0.6" />
          <circle cy="-8.4" r="1.1" fill={cham} />
        </g>
      ))}
    </>
  );
}

const MAI = "M0,0 C-8,-6 -11,-17 -5,-20 C-2,-21.5 -1,-19 0,-18 C1,-19 2,-21.5 5,-20 C11,-17 8,-6 0,0Z";
const DAO = "M0,0 C-11,-5 -13,-17 -6,-20.5 C-3,-22 -1,-19.5 0,-17.5 C1,-19.5 3,-22 6,-20.5 C13,-17 11,-5 0,0Z";

// loai: "mai" | "dao" ; nu = nụ hoa
export function Hoa({ loai = "mai", size = 26, x, y, rotate = 0, nu = false }) {
  const mai = loai === "mai";
  const ruot = nu ? (
    <>
      <circle r="7" fill={mai ? "#F5B800" : "#F0608F"} />
      <circle cx="-2" cy="-2" r="3.5" fill={mai ? "#FFE066" : "#FF9DBB"} />
      <path d="M-5,4 Q0,11 5,4 Q0,7 -5,4Z" fill="#5C8A2E" />
    </>
  ) : (
    <>
      <Canh mau={mai ? "#FFD21E" : "#FF9BBB"} vien={mai ? "#E8A400" : "#E5648F"} duong={mai ? MAI : DAO} />
      <Nhi tim={mai ? "#F08C00" : "#C9285E"} cham={mai ? "#B35C00" : "#FFE27A"} />
    </>
  );
  if (x !== undefined) return <g transform={`translate(${x},${y}) rotate(${rotate}) scale(${size / 42})`}>{ruot}</g>;
  return <svg width={size} height={size} viewBox="-22 -22 44 44" aria-hidden="true">{ruot}</svg>;
}

const LA = [[84, 84, 40], [144, 130, -30], [190, 56, 70], [226, 100, -50], [262, 36, 20], [120, 66, -70], [208, 138, 15], [160, 76, 110]];
const BONG = [
  [52, 88, 34, 10], [96, 96, 26, 40], [66, 54, 28, -15], [128, 150, 32, 25], [150, 118, 22, 60], [170, 62, 36, -30], [218, 124, 30, 0],
  [196, 150, 22, 20], [232, 74, 26, 50], [246, 28, 32, -10], [280, 84, 28, 35], [298, 22, 24, 0],
];
const NU = [[116, 72, 20], [142, 168, 18], [204, 52, 20], [268, 96, 18], [44, 60, 16]];

// Nhánh rủ dài xuống sát mép màn hình
const LA_RU = [[282, 80, 120], [276, 170, 55], [272, 246, 125], [280, 338, 65]];
const BONG_RU = [[288, 62, 30, 15], [272, 108, 26, -20], [292, 146, 34, 35], [270, 192, 30, 0], [286, 234, 24, -30], [266, 274, 32, 20], [284, 320, 28, 45], [268, 358, 24, -10]];
const NU_RU = [[296, 98, 18], [264, 224, 17], [278, 396, 19]];

// Cành hoa mọc từ góc phải trên; cành bên trái lật ngang bằng CSS
export function CanhHoa({ loai, className }) {
  return (
    <svg className={className} viewBox="0 0 320 420" aria-hidden="true">
      <g fill="none" stroke={loai === "mai" ? "#6B4226" : "#5A3326"} strokeLinecap="round">
        <path d="M322,4 C262,26 214,30 168,62 C134,86 98,92 52,88" strokeWidth="7" />
        <path d="M236,30 C222,62 232,86 218,124" strokeWidth="4.5" />
        <path d="M170,62 C152,96 156,116 128,150" strokeWidth="4" />
        <path d="M110,88 C96,70 86,58 66,54" strokeWidth="3" />
        <path d="M222,104 C206,116 198,130 196,150" strokeWidth="2.5" />
        <path d="M278,20 C274,48 286,60 280,84" strokeWidth="3" />
        <path d="M304,8 C272,70 300,132 278,200 C260,262 292,320 276,394" strokeWidth="4" />
      </g>
      {[...LA, ...LA_RU].map(([x, y, r], i) => (
        <path key={i} d="M0,0 C6,-8 18,-8 24,0 C18,8 6,8 0,0Z" fill={i % 2 ? "#6FA83A" : "#88BD4A"} transform={`translate(${x},${y}) rotate(${r})`} />
      ))}
      {[...BONG, ...BONG_RU].map(([x, y, s, r], i) => <Hoa key={i} loai={loai} x={x} y={y} size={s} rotate={r} />)}
      {[...NU, ...NU_RU].map(([x, y, s], i) => <Hoa key={`n${i}`} loai={loai} x={x} y={y} size={s} nu />)}
    </svg>
  );
}

function MotBanh({ x, y, s, nghieng }) {
  return (
    <g transform={`translate(${x},${y}) rotate(${nghieng}) scale(${s})`}>
      <rect x="-40" y="-40" width="80" height="80" rx="7" fill="#3F7F33" stroke="#24521D" strokeWidth="2.5" />
      <path d="M-40,-33 L0,-4 L-40,30Z" fill="#4E9440" />
      <path d="M40,-30 L6,2 L40,34Z" fill="#356E2B" />
      <path d="M-30,40 L2,10 L32,40Z" fill="#478A39" />
      {[-30, -8, 16, 30].map((v) => <path key={v} d={`M${v},-38 Q${v + 6},0 ${v - 2},38`} fill="none" stroke="#2F6626" strokeWidth="1" opacity="0.7" />)}
      {[-16, 16].map((v) => (
        <g key={v} stroke="#F2DC93" strokeWidth="4" strokeLinecap="round">
          <line x1={v} y1="-42" x2={v} y2="42" />
          <line x1="-42" y1={v} x2="42" y2={v} />
        </g>
      ))}
      <rect x="-13" y="-13" width="26" height="26" rx="2" fill="#D2232A" stroke="#FFD75E" strokeWidth="2" transform="rotate(45)" />
      <text y="4.5" textAnchor="middle" fontSize="12" fontWeight="900" fill="#FFE27A">Tết</text>
    </g>
  );
}

export function BanhChung({ className }) {
  return (
    <svg className={className} viewBox="0 0 140 112" aria-hidden="true">
      <ellipse cx="72" cy="103" rx="62" ry="7" fill="#000" opacity="0.14" />
      <MotBanh x={92} y={52} s={0.82} nghieng={9} />
      <MotBanh x={50} y={62} s={0.92} nghieng={-6} />
    </svg>
  );
}

// Linh vật dê đi ngang (quay mặt sang phải): lông trắng kem, sừng cong, áo choàng đỏ viền vàng, khăn - chuông.
// Chân, đuôi, đầu cử động bằng CSS (.de-chan, .de-duoi, .de-dau).
const NET = "#9A7152";

function Chan({ x, lop, toi }) {
  return (
    <g className={`de-chan ${lop}`} style={{ transformOrigin: `${x + 8}px 128px` }}>
      <rect x={x} y="124" width="16" height="46" rx="8" fill={toi ? "#EBDAC2" : "#FFF8EC"} stroke={NET} strokeWidth="2.5" />
      <path d={`M${x},160 h16 v4 q0,8 -8,8 q-8,0 -8,-8 Z`} fill="#7A4A2B" />
    </g>
  );
}

export function LinhVatDe({ className }) {
  return (
    <svg className={className} viewBox="0 0 210 180" aria-hidden="true">
      <ellipse cx="102" cy="173" rx="72" ry="5" fill="#000" opacity="0.14" />
      {/* chân phía xa */}
      <Chan x={60} lop="b" toi />
      <Chan x={122} lop="a" toi />
      {/* đuôi */}
      <path className="de-duoi" d="M40,96 C22,92 18,74 30,68 C34,80 42,82 52,86 Z" fill="#FFF8EC" stroke={NET} strokeWidth="2.5" style={{ transformOrigin: "46px 90px" }} />
      {/* thân lông xù */}
      <path d="M42,112 C28,96 38,78 56,80 C60,66 80,62 92,72 C102,60 126,64 132,78 C152,76 162,94 152,110 C164,126 150,146 130,142 C122,156 98,156 90,146 C76,158 54,152 52,138 C36,140 30,122 42,112 Z" fill="#FFF8EC" stroke={NET} strokeWidth="2.5" />
      {/* áo choàng đỏ */}
      <path d="M64,74 Q96,62 126,76 L122,126 Q94,138 66,124 Z" fill="#D7262E" stroke="#9E1118" strokeWidth="2" />
      <path d="M66,116 Q94,130 122,118" fill="none" stroke="#FFD75E" strokeWidth="4" />
      <circle cx="94" cy="98" r="15" fill="#FFD75E" />
      <text x="94" y="103.5" textAnchor="middle" fontSize="15" fontWeight="900" fill="#C0151D">Lộc</text>
      {/* chân phía gần */}
      <Chan x={74} lop="a" />
      <Chan x={136} lop="b" />
      {/* đầu */}
      <g className="de-dau" style={{ transformOrigin: "142px 90px" }}>
        <path d="M140,36 C132,6 102,2 94,22 C90,34 102,42 110,34" fill="none" stroke="#D59A34" strokeWidth="10" strokeLinecap="round" />
        <path d="M156,34 C160,8 138,-2 128,8" fill="none" stroke="#E8B451" strokeWidth="9" strokeLinecap="round" />
        <ellipse cx="124" cy="62" rx="21" ry="10" fill="#FFF8EC" stroke={NET} strokeWidth="2.5" transform="rotate(-28 124 62)" />
        <ellipse cx="124" cy="62" rx="12" ry="4.5" fill="#FFC2C9" transform="rotate(-28 124 62)" />
        <ellipse cx="156" cy="64" rx="36" ry="34" fill="#FFF8EC" stroke={NET} strokeWidth="2.5" />
        <ellipse cx="180" cy="76" rx="20" ry="16" fill="#F6E3C8" stroke={NET} strokeWidth="2" />
        <path d="M140,36 q6,-12 13,-3 q7,-11 13,0 q9,-5 8,8 q-18,6 -34,-5Z" fill="#FFF8EC" stroke={NET} strokeWidth="2.2" />
        <ellipse cx="158" cy="58" rx="6.5" ry="8.5" fill="#35241A" />
        <circle cx="160.5" cy="54.5" r="2.8" fill="#fff" />
        <ellipse cx="152" cy="77" rx="8" ry="5" fill="#FF9AA8" opacity="0.75" />
        <ellipse cx="189" cy="71" rx="2.6" ry="3.2" fill="#7A4A2B" />
        <path d="M172,83 Q181,91 191,82" fill="none" stroke="#7A4A2B" strokeWidth="2.4" strokeLinecap="round" />
        <path d="M168,92 q4,16 13,1 q-7,3 -13,-1Z" fill="#FFF8EC" stroke={NET} strokeWidth="2" />
      </g>
      {/* khăn quàng + chuông */}
      <path d="M134,88 Q146,104 164,98" fill="none" stroke="#D7262E" strokeWidth="7" strokeLinecap="round" />
      <circle cx="150" cy="108" r="8" fill="#FFCB2E" stroke="#B8860B" strokeWidth="2" />
      <path d="M144,109 h12 M150,110 v5" stroke="#8A6200" strokeWidth="1.8" />
    </svg>
  );
}

// Đèn lồng đỏ viền vàng, tua rua
export function DenLong({ className }) {
  return (
    <svg className={className} viewBox="0 0 80 200" aria-hidden="true">
      <path d="M40,0 V34" stroke="#FFD75E" strokeWidth="2.5" />
      <rect x="25" y="32" width="30" height="11" rx="3" fill="#F2B632" stroke="#A86B00" strokeWidth="1.5" />
      <ellipse cx="40" cy="80" rx="36" ry="39" fill="#D7262E" stroke="#FFD75E" strokeWidth="2" />
      {[24, 12].map((r) => <ellipse key={r} cx="40" cy="80" rx={r} ry="39" fill="none" stroke="#FFB238" strokeWidth="1.4" opacity="0.85" />)}
      <path d="M40,41 V119" stroke="#FFB238" strokeWidth="1.4" opacity="0.85" />
      <ellipse cx="28" cy="66" rx="8" ry="14" fill="#fff" opacity="0.18" />
      <circle cx="40" cy="80" r="13" fill="#FFD75E" />
      <text x="40" y="85.5" textAnchor="middle" fontSize="15" fontWeight="900" fill="#B3141B">Lộc</text>
      <rect x="25" y="117" width="30" height="11" rx="3" fill="#F2B632" stroke="#A86B00" strokeWidth="1.5" />
      <path d="M40,128 V144" stroke="#FFD75E" strokeWidth="2.5" />
      <circle cx="40" cy="147" r="6" fill="#F2B632" />
      {[-12, -7, -2, 3, 8, 12].map((d) => <path key={d} d={`M${40 + d / 3},151 Q${40 + d},170 ${40 + d},${190 - Math.abs(d)}`} fill="none" stroke="#E0353C" strokeWidth="2.6" strokeLinecap="round" />)}
    </svg>
  );
}

// Mây lành màu vàng kim
export function MayVang({ className }) {
  return (
    <svg className={className} viewBox="0 0 120 50" aria-hidden="true">
      <g fill="none" stroke="#FFD75E" strokeWidth="3.2" strokeLinecap="round">
        <path d="M4,38 H76 C92,38 92,18 78,18 C70,18 66,26 72,30 C75,32 79,30 78,27" />
        <path d="M34,38 C22,36 22,20 36,20 C38,6 62,4 66,20" />
        <path d="M40,30 C36,26 40,20 46,22 C50,24 48,29 44,28" />
        <path d="M14,46 H104" />
      </g>
    </svg>
  );
}
