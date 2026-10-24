import { ImageResponse } from "next/og";

/**
 * Ícone da tela inicial do iPhone ("Adicionar à Tela de Início").
 * O iPhone exige PNG e arredonda os cantos sozinho, então o fundo vai até a borda.
 */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#F7931E",
        }}
      >
        <svg width="116" height="116" viewBox="0 0 24 24">
          <path
            d="M13 3 5.5 13.5H12L11 21l7.5-10.5H12z"
            fill="#14161A"
            stroke="#14161A"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    ),
    size
  );
}
