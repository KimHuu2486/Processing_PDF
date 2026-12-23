/** Stand-ins for the user's pages: the only colour the interface should show. */
const PALETTES = [
  ["#1f4e5f", "#e8b04a"],
  ["#7a3b2e", "#d9c9a3"],
  ["#2f5d3a", "#c7d8b6"],
  ["#4b3f72", "#e2b6cf"],
];

export function SamplePage({ number }: { number: number }) {
  const [ink, tint] = PALETTES[number % PALETTES.length]!;
  const kind = number % 5;
  const lines = Array.from({ length: kind === 1 ? 7 : 14 }, (_, index) => index);
  return (
    <svg viewBox="0 0 210 297" className="block size-full" aria-hidden>
      <rect width="210" height="297" fill="#fff" />
      {kind === 1 ? (
        <>
          <rect x="20" y="24" width="170" height="104" fill={tint} />
          <path d="M20 128 76 70l34 32 30-24 50 50Z" fill={ink} />
        </>
      ) : (
        <rect x="20" y="26" width={kind === 0 ? 150 : 96} height={kind === 0 ? 16 : 9} fill={ink} />
      )}
      {lines.map((index) => (
        <rect
          key={index}
          x="20"
          y={(kind === 1 ? 144 : 56) + index * 14}
          width={index % 5 === 4 ? 96 : 170 - ((index * number) % 4) * 7}
          height="5"
          fill="#c6c8cc"
        />
      ))}
      {kind === 3 && (
        <g fill={ink}>
          <rect x="14" y="196" width="100" height="72" fill="#fff" />
          <rect x="20" y="222" width="22" height="40" fill={tint} />
          <rect x="52" y="202" width="22" height="60" />
          <rect x="84" y="232" width="22" height="30" fill={tint} />
        </g>
      )}
    </svg>
  );
}
