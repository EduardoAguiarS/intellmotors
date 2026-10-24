import { useId } from "react";

/*
 * Selo dourado com a foto do dono no meio (estilo "selo de qualidade"):
 * bordas onduladas douradas, anel marrom, anel dourado claro e a foto recortada em círculo.
 * Nos tamanhos maiores (detailed) aparecem coroa no alto e três estrelas embaixo.
 *
 * Componente puro (sem servidor): usado na loja e também na prévia do painel.
 */

const LOBES = 18;
const LOBE_R = 7.5;
const LOBE_POS = Array.from({ length: LOBES }, (_, i) => {
  const a = (i / LOBES) * Math.PI * 2 - Math.PI / 2;
  return { cx: +(50 + 42.5 * Math.cos(a)).toFixed(2), cy: +(50 + 42.5 * Math.sin(a)).toFixed(2) };
});

/** estrela de 5 pontas centrada em (cx, cy) */
function starPath(cx: number, cy: number, r: number) {
  const pts = Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    return `${(cx + rr * Math.cos(a)).toFixed(2)},${(cy + rr * Math.sin(a)).toFixed(2)}`;
  });
  return `M${pts.join("L")}Z`;
}
const STARS = [44, 50, 56].map((x) => starPath(x, 84.6, 2.3));

const PHOTO_R = 31.5;

/*
 * Sombra desenhada DENTRO do SVG (cópia desfocada do formato ondulado), e não com filter: drop-shadow
 * do CSS: no Safari do iPhone a sombra do CSS é cortada num retângulo do tamanho da imagem.
 * O desenho ganha uma margem para a sombra caber, e margens negativas mantêm o espaço ocupado
 * igual a `size` × `size` (o selo não muda de tamanho nem empurra nada).
 */
const SHADOWS = {
  none: { pad: 2, bottom: 2, dy: 0, blur: 0, opacity: 0 },
  soft: { pad: 5, bottom: 8, dy: 2, blur: 1.8, opacity: 0.32 },
  float: { pad: 14, bottom: 24, dy: 7, blur: 5.5, opacity: 0.38 },
} as const;

export function OwnerSeal({
  photo,
  name = "Binho",
  size = 40,
  detailed,
  shadow = "soft",
  className = "",
}: {
  photo: string | null;
  name?: string;
  size?: number;
  detailed?: boolean;
  /** soft = sombra curta (padrão); float = selo "flutuando" (botão do WhatsApp) */
  shadow?: keyof typeof SHADOWS;
  className?: string;
}) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const showDetail = detailed ?? size >= 56;
  const g = (k: string) => `seal-${id}-${k}`;
  const sh = SHADOWS[shadow];
  const px = size / 100; // px por unidade do desenho
  const vbW = 100 + sh.pad * 2;
  const vbH = 100 + sh.pad + sh.bottom;

  return (
    <svg
      viewBox={`${-sh.pad} ${-sh.pad} ${vbW} ${vbH}`}
      width={vbW * px}
      height={vbH * px}
      role="img"
      aria-label={`Selo ${name}`}
      className={`inline-block shrink-0 align-middle ${className}`}
      style={{ margin: `${-sh.pad * px}px ${-sh.pad * px}px ${-sh.bottom * px}px` }}
    >
      <defs>
        <filter id={g("shadow")} x="-30%" y="-30%" width="160%" height="170%">
          <feGaussianBlur stdDeviation={sh.blur} />
        </filter>
        <linearGradient id={g("gold")} gradientUnits="userSpaceOnUse" x1="15" y1="6" x2="85" y2="94">
          <stop offset="0" stopColor="#FFE68C" />
          <stop offset=".45" stopColor="#F6BE3E" />
          <stop offset="1" stopColor="#D58A0E" />
        </linearGradient>
        <linearGradient id={g("dark")} gradientUnits="userSpaceOnUse" x1="20" y1="15" x2="80" y2="85">
          <stop offset="0" stopColor="#C98A1C" />
          <stop offset="1" stopColor="#7E4A05" />
        </linearGradient>
        <linearGradient id={g("light")} gradientUnits="userSpaceOnUse" x1="25" y1="18" x2="75" y2="82">
          <stop offset="0" stopColor="#FFE07A" />
          <stop offset="1" stopColor="#E3A02A" />
        </linearGradient>
        <radialGradient id={g("shine")} cx="35%" cy="25%" r="60%">
          <stop offset="0" stopColor="#FFFFFF" stopOpacity=".55" />
          <stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
        </radialGradient>
        <clipPath id={g("clip")}>
          <circle cx="50" cy="50" r={PHOTO_R} />
        </clipPath>
      </defs>

      {/* sombra no mesmo formato ondulado */}
      {sh.opacity > 0 && (
        <g fill={`rgba(80,45,0,${sh.opacity})`} filter={`url(#${g("shadow")})`} transform={`translate(0 ${sh.dy})`}>
          <circle cx="50" cy="50" r="44" />
          {LOBE_POS.map((p, i) => (
            <circle key={i} cx={p.cx} cy={p.cy} r={LOBE_R} />
          ))}
        </g>
      )}

      {/* bordas onduladas */}
      <g fill={`url(#${g("gold")})`}>
        <circle cx="50" cy="50" r="44" />
        {LOBE_POS.map((p, i) => (
          <circle key={i} cx={p.cx} cy={p.cy} r={LOBE_R} />
        ))}
      </g>
      <circle cx="50" cy="50" r="44" fill={`url(#${g("shine")})`} />

      {/* anéis */}
      <circle cx="50" cy="50" r="38" fill={`url(#${g("dark")})`} />
      <circle cx="50" cy="50" r="35.5" fill={`url(#${g("light")})`} />

      {/* foto (ou a inicial, se ainda não houver foto) */}
      <circle cx="50" cy="50" r={PHOTO_R} fill="#F6EBCF" />
      {photo ? (
        <image
          href={photo}
          x={50 - PHOTO_R}
          y={50 - PHOTO_R}
          width={PHOTO_R * 2}
          height={PHOTO_R * 2}
          preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${g("clip")})`}
        />
      ) : (
        <text x="50" y="51" textAnchor="middle" dominantBaseline="central" fontSize="30" fontWeight="800" fill="#9A5E0A">
          {name.slice(0, 1).toUpperCase()}
        </text>
      )}
      <circle cx="50" cy="50" r={PHOTO_R} fill="none" stroke="#8C5508" strokeWidth="1.4" />

      {showDetail && (
        <>
          {/* coroa no alto */}
          <path d="M44.6 19.2 43.6 12.9 47.2 15.6 50 11.6 52.8 15.6 56.4 12.9 55.4 19.2Z" fill="#7E4A05" stroke="#FFE07A" strokeWidth=".6" strokeLinejoin="round" />
          {/* três estrelas embaixo */}
          {STARS.map((d, i) => (
            <path key={i} d={d} fill="#7E4A05" />
          ))}
        </>
      )}
    </svg>
  );
}
