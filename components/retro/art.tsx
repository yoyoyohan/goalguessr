/** Shirt, sky and rays, so an album page isn't one picture over and over. */
const PRINTS = [
  ["#155c40", "#f0b32f", "#e67a2c"],
  ["#2b3a68", "#e67a2c", "#d23f2c"],
  ["#b5301f", "#7fb58d", "#5f9a72"],
  ["#1c1a17", "#d23f2c", "#b5301f"],
  ["#e67a2c", "#3f8f9f", "#2f7584"],
];

/** The picture on the scorer's card. It is nobody in particular, on purpose. */
export function CardArt({ solved, variant = 0 }: { solved: boolean; variant?: number }) {
  const [shirt, sky, ray] = PRINTS[variant % PRINTS.length];
  const rays = Array.from({ length: 12 }, (_, i) => {
    const [a, b] = [(i / 12) * Math.PI * 2, ((i + 0.5) / 12) * Math.PI * 2];
    return `M60 74L${(60 + Math.cos(a) * 150).toFixed(1)} ${(74 + Math.sin(a) * 150).toFixed(1)}L${(60 + Math.cos(b) * 150).toFixed(1)} ${(74 + Math.sin(b) * 150).toFixed(1)}Z`;
  }).join("");
  return (
    <svg viewBox="0 0 120 140" className="art" aria-hidden="true">
      <rect width="120" height="140" fill={solved ? sky : "#b9b29c"} />
      <path d={rays} fill={solved ? ray : "#a59e88"} />
      <g fill="none" stroke="#1c1a17" strokeLinecap="round" strokeLinejoin="round">
        <path d={solved ? "M42 88L22 44M78 88L98 44" : "M42 90L30 122M78 90L90 122"} strokeWidth="19" />
        <path d={solved ? "M42 88L22 44M78 88L98 44" : "M42 90L30 122M78 90L90 122"} stroke="#d99a63" strokeWidth="13" />
        <path d={solved ? "M42 88L33 68M78 88L87 68" : "M42 90L37 104M78 90L83 104"} strokeWidth="21" />
        <path d={solved ? "M42 88L33 68M78 88L87 68" : "M42 90L37 104M78 90L83 104"} stroke={shirt} strokeWidth="15" />
      </g>
      <path d="M36 82Q60 72 84 82L82 142H38Z" fill={shirt} stroke="#1c1a17" strokeWidth="3" />
      <path d="M50 77L60 90L70 77" fill="#f8efd8" stroke="#1c1a17" strokeWidth="3" strokeLinejoin="round" />
      <circle cx="60" cy="54" r="18" fill="#d99a63" stroke="#1c1a17" strokeWidth="3" />
      <path d="M41 56Q38 30 60 30T79 56Q74 44 60 45T41 56Z" fill="#1c1a17" />
    </svg>
  );
}

const EMBLEMS: Record<string, string> = {
  debut: "M44 34V68M44 36H66L60 44L66 52H44",
  eye: "M26 50Q50 28 74 50Q50 72 26 50ZM50 43A7 7 0 1 0 50 57A7 7 0 1 0 50 43",
  late: "M50 30A20 20 0 1 0 50 70A20 20 0 1 0 50 30M50 38V50L59 56",
  clean: "M38 68V44Q38 38 43 38V54M43 40Q43 32 48 32V52M48 36Q48 30 53 30V52M53 36Q53 32 58 32V58L64 50Q69 48 68 54L58 68Z",
  hat: "M28 62H72M36 62V36H64V62M36 54H64",
  form: "M28 66L42 50L52 58L72 34M60 34H72V46",
  ten: "M34 32H58V62H34ZM42 32V26H68V56H58",
  clock: "M50 34A18 18 0 1 0 50 70A18 18 0 1 0 50 34M50 42V52H58M44 27H56M50 27V34",
  nerve: "M54 26L36 54H49L45 74L64 45H51Z",
  perfect: "M50 28L56.5 43L73 44.5L60.5 55L64.5 71L50 62L35.5 71L39.5 55L27 44.5L43.5 43Z",
};

/** A round enamel pin. Empty ones wait in the cabinet as outlines. */
export function BadgeArt({ id, won }: { id: string; won: boolean }) {
  const points = Array.from({ length: 32 }, (_, i) => {
    const [a, r] = [(i / 32) * Math.PI * 2, i % 2 ? 46 : 41];
    return `${(50 + Math.cos(a) * r).toFixed(1)} ${(50 + Math.sin(a) * r).toFixed(1)}`;
  }).join("L");
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true">
      <path d={`M${points}Z`} fill={won ? "#f0b32f" : "#0c3a29"} stroke={won ? "#8a5a10" : "#ffffff40"} strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="50" cy="50" r="33" fill={won ? "#d23f2c" : "none"} stroke={won ? "#f8efd8" : "#ffffff40"} strokeWidth="3" />
      <path d={EMBLEMS[id]} fill="none" stroke={won ? "#f8efd8" : "#ffffff59"} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const burst = (x: number, y: number, n = 14) =>
  Array.from({ length: n }, (_, i) => {
    const [a, b] = [(i / n) * Math.PI * 2, ((i + 0.5) / n) * Math.PI * 2];
    return `M${x} ${y}L${(x + Math.cos(a) * 900).toFixed(1)} ${(y + Math.sin(a) * 900).toFixed(1)}L${(x + Math.cos(b) * 900).toFixed(1)} ${(y + Math.sin(b) * 900).toFixed(1)}Z`;
  }).join("");

function Ball({ x, y, r, base = "#f8efd8", patch = "#1c1a17" }: { x: number; y: number; r: number; base?: string; patch?: string }) {
  const five = Array.from({ length: 5 }, (_, i) => -Math.PI / 2 + (i * Math.PI * 2) / 5);
  const at = (a: number, k: number) => `${(x + Math.cos(a) * r * k).toFixed(1)} ${(y + Math.sin(a) * r * k).toFixed(1)}`;
  return (
    <g stroke={patch} strokeWidth="3" strokeLinejoin="round">
      <circle cx={x} cy={y} r={r} fill={base} />
      <path d={`M${five.map((a) => at(a, 0.4)).join("L")}Z`} fill={patch} />
      <path d={five.map((a) => `M${at(a, 0.4)}L${at(a, 0.72)}`).join("")} fill="none" />
      <path d={five.map((a) => `M${at(a, 0.72)}L${at(a - 0.32, 0.97)}L${at(a + 0.32, 0.97)}Z`).join("")} fill={patch} />
    </g>
  );
}

const LINE = { stroke: "#1c1a17", strokeWidth: 4, strokeLinejoin: "round", strokeLinecap: "round" } as const;

/** Programme covers for the other ways to play. */
export function Cover({ id }: { id: "stoppage" | "golden" | "eye" | "next" | "fixtures" | "friend" | "draw" }) {
  const [sky, ray] = { stoppage: ["#d23f2c", "#b5301f"], golden: ["#2b3a68", "#35487f"], eye: ["#e67a2c", "#d96b1e"], next: ["#155c40", "#1d6b4b"], fixtures: ["#3f8f9f", "#2f7584"], friend: ["#f0b32f", "#e3a21d"], draw: ["#7fb58d", "#6ba57c"] }[id];
  return (
    <svg viewBox="0 0 200 130" aria-hidden="true">
      <rect x="-900" y="-200" width="2000" height="600" fill={sky} />
      <path d={burst(100, 70)} fill={ray} />
      {id === "stoppage" && (
        <g {...LINE}>
          <path d="M92 12H108V26H92Z" fill="#f0b32f" />
          <path d="M138 32L147 41" strokeWidth="9" />
          <circle cx="100" cy="74" r="47" fill="#f0b32f" />
          <circle cx="100" cy="74" r="36" fill="#f8efd8" />
          <path d="M100 74V46A28 28 0 0 1 128 74Z" fill="#d23f2c" stroke="none" />
          <path d="M100 43V48M100 100V105M69 74H74M126 74H131M100 74V52" fill="none" />
          <circle cx="100" cy="74" r="4" fill="#1c1a17" />
        </g>
      )}
      {id === "golden" && (
        <>
          <path d="M34 130V30H166V130" fill="none" stroke="#f8efd8" strokeWidth="7" strokeLinejoin="round" />
          <path d={`${[52, 70, 88, 106, 124, 142].map((x) => `M${x} 33V130`).join("")}${[48, 64, 80, 96, 112].map((y) => `M37 ${y}H163`).join("")}`} stroke="#f8efd866" strokeWidth="2" />
          <Ball x={100} y={76} r={34} base="#f0b32f" patch="#6b430a" />
        </>
      )}
      {id === "eye" && (
        <g {...LINE}>
          <path d="M22 72Q100 -8 178 72Q100 152 22 72Z" fill="#f8efd8" />
          <Ball x={100} y={72} r={33} />
          <path d="M52 22L42 8M100 14V-2M148 22L158 8" fill="none" strokeWidth="7" />
        </g>
      )}
      {id === "next" && (
        <g {...LINE}>
          <path d="M30 128V26H170V128" fill="none" stroke="#f8efd8" strokeWidth="8" />
          <path d="M77 30V126M123 30V126M34 77H166" fill="none" stroke="#f8efd8" strokeWidth="3" strokeDasharray="7 8" />
          <path d="M126 30H166V74H126Z" fill="#f0b32f" stroke="none" />
          <text x="146" y="65" textAnchor="middle" fontSize="38" fontFamily="Shrikhand, Georgia, serif" fill="#1c1a17" stroke="none">
            ?
          </text>
          <Ball x={74} y={102} r={21} />
        </g>
      )}
      {id === "fixtures" && (
        <g {...LINE}>
          <path d="M66 26L150 16L160 108L76 118Z" fill="#f0b32f" />
          <path d="M48 22H136V116H48Z" fill="#f8efd8" />
          <path d="M48 22H136V46H48Z" fill="#d23f2c" />
          <path d="M68 14V30M116 14V30" strokeWidth="7" />
          <path d="M62 62H72M87 62H97M112 62H122M62 80H72M87 80H97M62 98H72" strokeWidth="8" />
          <path d="M108 84L115 92L128 76" stroke="#155c40" strokeWidth="6" fill="none" />
        </g>
      )}
      {id === "draw" && (
        <g {...LINE}>
          <path d="M40 24L156 14L166 112L50 122Z" fill="#1d7049" />
          <path d="M70 21L73 46L125 42L122 17M82 20L83 30L112 28L111 18" fill="none" stroke="#f8efd8" strokeWidth="3.5" />
          <circle cx="76" cy="92" r="9" fill="#22355f" stroke="#f8efd8" />
          <path d="M112 60H128V76H112Z" fill="#d23f2c" />
          <path d="M88 86Q112 100 128 84" fill="none" stroke="#8fd6ff" strokeDasharray="9 8" />
          <path d="M130 84L168 40L182 52L143 95L127 99Z" fill="#f0b32f" />
          <path d="M168 40L176 31Q184 30 190 42L182 52Z" fill="#d23f2c" />
          <path d="M130 84L143 95L127 99Z" fill="#f8efd8" />
        </g>
      )}
      {id === "friend" && (
        <g {...LINE}>
          {[["#2b3a68", 62, -8], ["#d23f2c", 138, 8]].map(([c, x, turn]) => (
            <g key={x} transform={`translate(${x} 74) rotate(${turn})`}>
              <path d="M-15 -42L-44 -26L-34 -4L-24 -10V42H24V-10L34 -4L44 -26L15 -42Q0 -30 -15 -42Z" fill={String(c)} />
              <path d="M-15 -42Q0 -30 15 -42" stroke="#f8efd8" fill="none" strokeWidth="5" />
            </g>
          ))}
          <circle cx="100" cy="72" r="19" fill="#f8efd8" />
          <text x="100" y="80" textAnchor="middle" fontSize="22" fontFamily="Shrikhand, Georgia, serif" fill="#1c1a17" stroke="none">
            vs
          </text>
        </g>
      )}
    </svg>
  );
}
