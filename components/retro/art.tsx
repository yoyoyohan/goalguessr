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
    return `M60 74L${60 + Math.cos(a) * 150} ${74 + Math.sin(a) * 150}L${60 + Math.cos(b) * 150} ${74 + Math.sin(b) * 150}Z`;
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
