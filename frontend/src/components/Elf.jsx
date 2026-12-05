/**
 * A small elf sitting on an edge (New Year mode, home hero cards): pointed
 * hat with a pom-pom, pointed ears, hands on the edge and legs hanging over
 * it. The legs carry the classes `legL` / `legR` from `legClass` so the page
 * can swing them. `hat` / `coat` pick the colours; `flip` mirrors the elf.
 */
export default function Elf({ className, legClass = {}, hat = '#2FA36B', coat = '#E2496A', flip = false }) {
  return (
    <svg
      className={className}
      viewBox="0 0 40 54"
      width="40"
      height="54"
      aria-hidden="true"
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
    >
      {/* Legs: striped stockings and curled shoes, hanging over the edge. */}
      <g className={legClass.legL}>
        <path d="M15 37 L14 47" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        <path d="M15 37 L14.6 40.5 M14.3 43.5 L14 47" stroke={hat} strokeWidth="4" strokeLinecap="butt" />
        <path d="M11 48.5 Q13 46 16.5 47.5 Q15 51 11.5 50.5 Q9 50 9.5 48 Z" fill="#3B2A22" />
      </g>
      <g className={legClass.legR}>
        <path d="M24 37 L25 47" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        <path d="M24 37 L24.4 40.5 M24.7 43.5 L25 47" stroke={hat} strokeWidth="4" strokeLinecap="butt" />
        <path d="M23 47.5 Q26.5 46 28.5 48.5 Q29.5 50 27.5 50.5 Q24 51 23 47.5 Z" fill="#3B2A22" />
      </g>
      {/* Coat, belt and the hands gripping the edge. */}
      <path d="M12 38 Q12 27 20 26 Q28 27 28 38 Z" fill={coat} />
      <rect x="12" y="33" width="16" height="2.6" rx="1" fill="#2B2B33" />
      <rect x="18.4" y="32.6" width="3.2" height="3.4" rx=".6" fill="none" stroke="#F5C04A" strokeWidth="1" />
      <path d="M13 30 Q9 33 9.5 38" stroke={coat} strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <path d="M27 30 Q31 33 30.5 38" stroke={coat} strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <circle cx="9.6" cy="38.4" r="1.9" fill="#F6C9A8" />
      <circle cx="30.4" cy="38.4" r="1.9" fill="#F6C9A8" />
      {/* Head and pointed ears. */}
      <path d="M12.6 19 L7 15.5 L12.4 22.4 Z" fill="#F0B896" />
      <path d="M27.4 19 L33 15.5 L27.6 22.4 Z" fill="#F0B896" />
      <circle cx="20" cy="20.5" r="7.4" fill="#F6C9A8" />
      <circle cx="16" cy="23" r="1.6" fill="#F49A9A" opacity=".7" />
      <circle cx="24" cy="23" r="1.6" fill="#F49A9A" opacity=".7" />
      <circle cx="17.3" cy="20" r="1" fill="#2B2B33" />
      <circle cx="22.7" cy="20" r="1" fill="#2B2B33" />
      <path d="M18 23.6 Q20 25.4 22 23.6" stroke="#9A4B3C" strokeWidth="1" fill="none" strokeLinecap="round" />
      {/* Hat: a long point flopping over, white band and pom-pom. */}
      <path d="M12.2 16.5 Q13 7 21 4 Q29 1.5 35 6 Q30 6 27.8 9 Q28 13 27.8 16.5 Z" fill={hat} />
      <rect x="11.4" y="14.6" width="17.2" height="3.6" rx="1.8" fill="#fff" />
      <circle cx="35" cy="6.4" r="2.6" fill="#fff" />
    </svg>
  );
}
