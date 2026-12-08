interface AvaliaLogoProps {
  size?: number;
}

export function AvaliaLogo({ size = 22 }: AvaliaLogoProps) {
  const pixels = Math.round(size * 1.75);
  return (
    <img
      className="avalia-symbol"
      src="/avalia-symbol.webp"
      width={pixels}
      height={pixels}
      alt=""
      draggable={false}
    />
  );
}
