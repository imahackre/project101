import type { MascotMood } from '../engine/mascot';

interface RaquoMascotProps {
  mood: MascotMood;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: 56,
  md: 82,
  lg: 108,
} as const;

export function RaquoBrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className="raquo-brand-mark shrink-0"
    >
      {/* Rounded emblem badge */}
      <rect width="64" height="64" rx="18" fill="#2E9E6B" />
      <rect x="2" y="2" width="60" height="56" rx="16" fill="#35AE76" />
      {/* Ears */}
      <path d="M12 24L15 11L26 17Z" fill="#3E4B63" stroke="#232C3D" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M52 24L49 11L38 17Z" fill="#3E4B63" stroke="#232C3D" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M15.5 21L17.2 14.5L22.5 18Z" fill="#F2D7C1" />
      <path d="M48.5 21L46.8 14.5L41.5 18Z" fill="#F2D7C1" />
      {/* Head */}
      <ellipse cx="32" cy="36" rx="21" ry="18" fill="#53637E" />
      {/* Cheek fur */}
      <path d="M12 36C12 45 20 52 32 52C44 52 52 45 52 36C47 39 42 40 32 40C22 40 17 39 12 36Z" fill="#DCE4EE" />
      {/* Forehead stripe */}
      <path d="M32 18C30 22 29.5 27 30 33H34C34.5 27 34 22 32 18Z" fill="#252F42" />
      {/* Iconic raccoon mask */}
      <ellipse cx="22.5" cy="35" rx="7.6" ry="5.8" transform="rotate(-10 22.5 35)" fill="#252F42" />
      <ellipse cx="41.5" cy="35" rx="7.6" ry="5.8" transform="rotate(10 41.5 35)" fill="#252F42" />
      {/* Eyes */}
      <circle cx="23.2" cy="34.5" r="3.1" fill="#FFFFFF" />
      <circle cx="40.8" cy="34.5" r="3.1" fill="#FFFFFF" />
      <circle cx="23.8" cy="34.5" r="1.7" fill="#182030" />
      <circle cx="41.4" cy="34.5" r="1.7" fill="#182030" />
      <circle cx="24.5" cy="33.6" r="0.7" fill="#FFFFFF" />
      <circle cx="42.1" cy="33.6" r="0.7" fill="#FFFFFF" />
      {/* Muzzle & nose */}
      <ellipse cx="32" cy="43.2" rx="7.5" ry="5.6" fill="#FAF6F0" />
      <ellipse cx="32" cy="40.8" rx="3.4" ry="2.4" fill="#232C3D" />
      <path d="M29.2 45.2C30.4 46.6 33.6 46.6 34.8 45.2" stroke="#232C3D" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export function RaquoMascot({ mood, size = 'md', className = '' }: RaquoMascotProps) {
  const px = SIZE_MAP[size];

  return (
    <div className={`raquo-mascot-wrap raquo-mood-${mood} ${className}`.trim()} aria-hidden="true">
      <svg
        width={px}
        height={px}
        viewBox="0 0 120 120"
        fill="none"
        className="raquo-mascot-svg"
      >
        {/* Soft ambient backdrop halo */}
        <circle cx="60" cy="64" r="46" className="mascot-halo" />

        {/* Fluffy striped raccoon tail peeking on the right */}
        <g className="mascot-tail">
          <path
            d="M84 86C101 84 111 72 108 58C105 47 93 48 89 59C86 67 83 75 78 80Z"
            fill="#566682"
            stroke="#232C3D"
            strokeWidth="2.6"
            strokeLinejoin="round"
          />
          <path d="M93 52C98 54 103 57 106 62" stroke="#252F42" strokeWidth="5.2" strokeLinecap="round" />
          <path d="M89 64C95 66 101 69 104 74" stroke="#252F42" strokeWidth="5.2" strokeLinecap="round" />
          <path d="M84 75C89 77 94 80 97 83" stroke="#252F42" strokeWidth="4.6" strokeLinecap="round" />
        </g>

        {/* Cozy torso */}
        <path
          d="M35 104C35 84 45 74 60 74C75 74 85 84 85 104C85 108 82 110 78 110H42C38 110 35 108 35 104Z"
          fill="#4A5A75"
          stroke="#232C3D"
          strokeWidth="2.6"
        />
        {/* Soft belly patch */}
        <ellipse cx="60" cy="96" rx="14" ry="11" fill="#DCE4EE" />

        {/* Mood torso accessories: neckerchief / cozy scarf */}
        {mood === 'cozy' ? (
          <g>
            <rect x="37" y="75" width="46" height="11" rx="5.5" fill="#E69A2E" stroke="#232C3D" strokeWidth="2.2" />
            <path d="M68 83H79V98C79 100 77 101 75 100L71 97L67 100C66 101 64 100 64 98V83Z" fill="#D4841A" stroke="#232C3D" strokeWidth="2.2" />
            <line x1="45" y1="76" x2="45" y2="85" stroke="#F8D28C" strokeWidth="2.2" strokeLinecap="round" />
            <line x1="56" y1="76" x2="56" y2="85" stroke="#F8D28C" strokeWidth="2.2" strokeLinecap="round" />
          </g>
        ) : (
          <path
            d="M42 78C48 84 72 84 78 78L60 90L42 78Z"
            fill={mood === 'active' ? '#2A8C82' : '#2E9E6B'}
            stroke="#232C3D"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        )}

        {/* Ears */}
        <g className="mascot-ears">
          <path d="M27 42L30 20L46 30Z" fill="#46546B" stroke="#232C3D" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M93 42L90 20L74 30Z" fill="#46546B" stroke="#232C3D" strokeWidth="2.6" strokeLinejoin="round" />
          <path d="M31.5 38L33.5 25.5L42.5 31.5Z" fill="#F1D5BC" />
          <path d="M88.5 38L86.5 25.5L77.5 31.5Z" fill="#F1D5BC" />
        </g>

        {/* Head base */}
        <ellipse cx="60" cy="54" rx="33" ry="27" fill="#566682" stroke="#232C3D" strokeWidth="2.6" />

        {/* Soft silver-cream cheek fluff */}
        <path
          d="M28 54C28 68 41 79 60 79C79 79 92 68 92 54C84 60 75 61 60 61C45 61 36 60 28 54Z"
          fill="#E4EBF2"
        />

        {/* Center forehead dark stripe */}
        <path d="M60 28C57 34 56.5 41 57.5 49H62.5C63.5 41 63 34 60 28Z" fill="#252F42" />

        {/* Bandit eye masks */}
        <ellipse cx="44" cy="53" rx="12.5" ry="9.5" transform="rotate(-11 44 53)" fill="#252F42" />
        <ellipse cx="76" cy="53" rx="12.5" ry="9.5" transform="rotate(11 76 53)" fill="#252F42" />

        {/* Expressive eyes by mood */}
        {mood === 'sleepy' && (
          <g>
            <path d="M38 53.5C40.5 56.5 47.5 56.5 50 53.5" stroke="#FAF6F0" strokeWidth="2.8" strokeLinecap="round" />
            <path d="M70 53.5C72.5 56.5 79.5 56.5 82 53.5" stroke="#FAF6F0" strokeWidth="2.8" strokeLinecap="round" />
          </g>
        )}

        {(mood === 'resting' || mood === 'celebrating') && (
          <g>
            <path d="M38 54C40.5 49.5 47.5 49.5 50 54" stroke="#FAF6F0" strokeWidth="2.9" strokeLinecap="round" />
            <path d="M70 54C72.5 49.5 79.5 49.5 82 54" stroke="#FAF6F0" strokeWidth="2.9" strokeLinecap="round" />
          </g>
        )}

        {mood === 'cozy' && (
          <g>
            <circle cx="44.5" cy="53.5" r="4.8" fill="#FFFFFF" />
            <circle cx="75.5" cy="53.5" r="4.8" fill="#FFFFFF" />
            <circle cx="45" cy="54.2" r="2.7" fill="#182030" />
            <circle cx="76" cy="54.2" r="2.7" fill="#182030" />
            <circle cx="46.2" cy="52.8" r="1.1" fill="#FFFFFF" />
            <circle cx="77.2" cy="52.8" r="1.1" fill="#FFFFFF" />
            <path d="M38.5 49.5L50 51" stroke="#252F42" strokeWidth="2.5" strokeLinecap="round" />
            <path d="M81.5 49.5L70 51" stroke="#252F42" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        )}

        {(mood === 'steady' || mood === 'curious' || mood === 'focused' || mood === 'active') && (
          <g>
            <circle cx="44.5" cy="52.8" r="5.2" fill="#FFFFFF" />
            <circle cx="75.5" cy="52.8" r="5.2" fill="#FFFFFF" />
            <circle cx={mood === 'curious' ? 46 : 45.2} cy="52.8" r="2.9" fill="#182030" />
            <circle cx={mood === 'curious' ? 77 : 76.2} cy="52.8" r="2.9" fill="#182030" />
            <circle cx="46.4" cy="51.2" r="1.2" fill="#FFFFFF" />
            <circle cx="77.4" cy="51.2" r="1.2" fill="#FFFFFF" />
          </g>
        )}

        {/* Muzzle, nose & warm mouth */}
        <ellipse cx="60" cy="65.5" rx="12" ry="8.5" fill="#FAF6F0" />
        <ellipse cx="60" cy="61.5" rx="5.2" ry="3.6" fill="#232C3D" />
        <ellipse cx="58.6" cy="60.4" rx="1.4" ry="0.8" fill="#5A6C88" />
        {mood === 'celebrating' || mood === 'active' ? (
          <path d="M54.5 67.2C56.8 71.5 63.2 71.5 65.5 67.2Z" fill="#D97A6C" stroke="#232C3D" strokeWidth="1.8" strokeLinejoin="round" />
        ) : (
          <path d="M55.5 68C57.5 70.3 62.5 70.3 64.5 68" stroke="#232C3D" strokeWidth="2.2" strokeLinecap="round" />
        )}

        {/* Subtle rosy cheeks for warm expressions */}
        {(mood === 'celebrating' || mood === 'cozy' || mood === 'steady' || mood === 'resting') && (
          <g opacity="0.45">
            <ellipse cx="36" cy="63" rx="4.2" ry="2.4" fill="#E89387" />
            <ellipse cx="84" cy="63" rx="4.2" ry="2.4" fill="#E89387" />
          </g>
        )}

        {/* Mood Headgear & Props */}
        {mood === 'sleepy' && (
          <g>
            {/* Cozy woodland nightcap */}
            <path
              d="M34 35C40 16 64 10 83 22C88 26 91 31 94 37L79 34C67 28 49 29 34 35Z"
              fill="#2E9E6B"
              stroke="#232C3D"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <path d="M33 35C47 29 72 29 86 35" stroke="#FAF6F0" strokeWidth="5.5" strokeLinecap="round" />
            <circle cx="95" cy="38" r="5" fill="#FAF6F0" stroke="#232C3D" strokeWidth="2.2" />
            {/* Tiny crescent moon */}
            <path
              d="M19 25C15 26 13 30 15 34C17 38 22 39 25 36C21 36 18 33 18 29C18 27 18.5 26 19 25Z"
              fill="#F3B84B"
            />
          </g>
        )}

        {mood === 'focused' && (
          <g>
            {/* Crisp round study glasses */}
            <circle cx="44.5" cy="52.8" r="9.4" fill="rgba(255,255,255,0.12)" stroke="#F2B94B" strokeWidth="2.6" />
            <circle cx="75.5" cy="52.8" r="9.4" fill="rgba(255,255,255,0.12)" stroke="#F2B94B" strokeWidth="2.6" />
            <path d="M54 52.5C56.5 50.8 63.5 50.8 66 52.5" stroke="#F2B94B" strokeWidth="2.6" strokeLinecap="round" />
          </g>
        )}

        {mood === 'active' && (
          <g>
            {/* Sporty sage headband */}
            <path d="M31 41C44 35 76 35 89 41" stroke="#2A8C82" strokeWidth="6.5" strokeLinecap="round" />
            <path d="M32 41C45 35.8 75 35.8 88 41" stroke="#A7F3D0" strokeWidth="1.6" strokeLinecap="round" />
          </g>
        )}

        {/* Paws + held items */}
        {mood === 'celebrating' ? (
          <g>
            <ellipse cx="29" cy="79" rx="7" ry="6" transform="rotate(-24 29 79)" fill="#3E4B63" stroke="#232C3D" strokeWidth="2.2" />
            <ellipse cx="91" cy="79" rx="7" ry="6" transform="rotate(24 91 79)" fill="#3E4B63" stroke="#232C3D" strokeWidth="2.2" />
            {/* Calm woodland leaf accents */}
            <path d="M21 56C25 50 31 50 31 56C27 59 23 59 21 56Z" fill="#35AE76" />
            <path d="M99 54C95 48 89 48 89 54C93 57 97 57 99 54Z" fill="#F3B84B" />
          </g>
        ) : mood === 'cozy' || mood === 'resting' ? (
          <g>
            {/* Warm chamomile tea mug */}
            <rect x="49" y="88" width="22" height="17" rx="4" fill="#FAF6F0" stroke="#232C3D" strokeWidth="2.2" />
            <path d="M71 92H75C77.2 92 77.2 100 75 100H71" stroke="#232C3D" strokeWidth="2.2" />
            <path d="M55 83C55 80 57 80 57 77" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" />
            <path d="M62 83C62 80 64 80 64 77" stroke="#94A3B8" strokeWidth="1.8" strokeLinecap="round" />
            <ellipse cx="45" cy="96" rx="6.5" ry="5.2" fill="#3E4B63" stroke="#232C3D" strokeWidth="2.2" />
            <ellipse cx="75" cy="96" rx="6.5" ry="5.2" fill="#3E4B63" stroke="#232C3D" strokeWidth="2.2" />
          </g>
        ) : mood === 'curious' ? (
          <g>
            {/* Tiny field notebook */}
            <rect x="44" y="86" width="26" height="19" rx="3.5" fill="#F3B84B" stroke="#232C3D" strokeWidth="2.2" />
            <line x1="50" y1="92" x2="64" y2="92" stroke="#232C3D" strokeWidth="2" strokeLinecap="round" />
            <line x1="50" y1="97" x2="60" y2="97" stroke="#232C3D" strokeWidth="2" strokeLinecap="round" />
            <ellipse cx="42" cy="96" rx="6" ry="5" fill="#3E4B63" stroke="#232C3D" strokeWidth="2.2" />
            <ellipse cx="72" cy="96" rx="6" ry="5" fill="#3E4B63" stroke="#232C3D" strokeWidth="2.2" />
          </g>
        ) : (
          <g>
            <ellipse cx="42" cy="94" rx="6.5" ry="5.2" fill="#3E4B63" stroke="#232C3D" strokeWidth="2.2" />
            <ellipse cx="78" cy="94" rx="6.5" ry="5.2" fill="#3E4B63" stroke="#232C3D" strokeWidth="2.2" />
          </g>
        )}
      </svg>
    </div>
  );
}
