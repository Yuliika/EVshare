
// Ілюстрація першого екрана: місто, зарядна станція й авто, у яке тече струм.
// Кольори беруться з теми, тому малюнок гарний і вдень, і вночі
export function HeroArt() {
  return (
    <svg viewBox="0 0 640 500" className="h-auto w-full" aria-hidden="true">
      <defs>
        <linearGradient id="hero-car" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#0284c7" />
        </linearGradient>
        <linearGradient id="hero-post" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#34d399" />
          <stop offset="1" stopColor="#16a34a" />
        </linearGradient>
        <radialGradient id="hero-glow">
          <stop offset="0" stopColor="#4ade80" stopOpacity="0.4" />
          <stop offset="1" stopColor="#4ade80" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Сяйво, місяць або сонце */}
      <circle cx="400" cy="230" r="230" fill="url(#hero-glow)" />
      <circle cx="150" cy="96" r="36" fill="var(--accent-2)" opacity="0.35" />
      <circle cx="150" cy="96" r="24" fill="var(--accent-2)" opacity="0.6" />

      {/* Місто далі й ближче */}
      <path
        d="M20 380V250h46v-44h40v60h36v-88h52v70h30v-42l26-22 26 22v60h34v-96h48v66h40v-40h50v70h34v-52h46v64h36v102z"
        fill="var(--art-blue)"
      />
      <path
        d="M20 380v-72h58v-34h50v44h42v-62h58v52h60v-30h44v48h56v-66h54v58h48v-34h58v40h36v56z"
        fill="var(--art-green)"
      />
      {/* Вікна */}
      <g fill="var(--warn)" opacity="0.75">
        <path d="M92 290h8v10h-8zM108 290h8v10h-8zM186 272h8v10h-8zM204 272h8v10h-8zM186 292h8v10h-8zM304 294h8v10h-8zM404 270h8v10h-8zM422 270h8v10h-8zM422 290h8v10h-8zM520 292h8v10h-8z" />
      </g>

      {/* Вітряк: лопаті повільно обертаються */}
      <path d="M560 380 565 190h6l5 190z" fill="var(--text-muted)" />
      <g className="origin-[568px_190px] animate-blades">
        <path
          d="M568 190q-9-36 0-70 9 34 0 70zM568 190q36 10 60 35-34-9-60-35zM568 190q-26 26-60 35 24-25 60-35z"
          fill="var(--art-post)"
        />
      </g>
      <circle cx="568" cy="190" r="6" fill="var(--text-muted)" />

      {/* Дорога */}
      <rect x="0" y="378" width="640" height="122" rx="18" fill="var(--art-dark)" opacity="0.9" />
      <path d="M36 456h568" stroke="#94a3b8" strokeWidth="5" strokeDasharray="38 26" />

      {/* Зарядна станція */}
      <rect x="452" y="222" width="82" height="184" rx="16" fill="url(#hero-post)" />
      <rect x="440" y="400" width="106" height="12" rx="6" fill="#334155" />
      <rect x="464" y="236" width="58" height="42" rx="8" fill="#0b1120" />
      <rect x="471" y="250" width="44" height="14" rx="4" fill="none" stroke="#f1f5f9" strokeWidth="2" />
      <rect className="origin-[474px_0] animate-level" x="474" y="253" width="38" height="8" rx="2" fill="#4ade80" />
      <path d="M498 296 474 334h16l-5 32 27-42h-17z" fill="#f1f5f9" />

      {/* Кабель: пунктир біжить від станції до авто */}
      <path
        d="M452 318C412 318 432 402 398 402S386 336 366 336"
        fill="none"
        stroke="#334155"
        strokeWidth="10"
        strokeLinecap="round"
      />
      <path
        className="animate-cable [stroke-dasharray:10_16]"
        d="M452 318C412 318 432 402 398 402S386 336 366 336"
        fill="none"
        stroke="#4ade80"
        strokeWidth="4"
        strokeLinecap="round"
      />

      {/* Авто */}
      <ellipse cx="224" cy="414" rx="176" ry="9" fill="#000" opacity="0.35" />
      <path
        d="M66 396q-14 0-14-14v-26q0-20 21-25l44-10 48-41q13-11 31-11h72q20 0 35 12l45 38 28 7q20 5 20 24v32q0 14-14 14z"
        fill="url(#hero-car)"
      />
      <path d="M138 320l38-32q8-7 19-7h22v39zM229 281h36q14 0 25 9l35 30h-96z" fill="#0b1120" opacity="0.85" />
      <path d="M223 326v62M242 338h18" stroke="#075985" strokeWidth="3" strokeLinecap="round" />
      <path d="M54 352h18q8 0 8 8t-8 8H52z" fill="#fde68a" />
      <rect x="378" y="346" width="14" height="24" rx="4" fill="#f87171" />
      <circle cx="366" cy="336" r="8" fill="#4ade80" />
      {[126, 322].map((x) => (
        <g key={x}>
          <circle cx={x} cy="394" r="29" fill="#0b1120" />
          <circle cx={x} cy="394" r="16" fill="#cbd5e1" />
          <circle cx={x} cy="394" r="6" fill="#475569" />
        </g>
      ))}

      {/* Іскри */}
      <g className="animate-sparks" fill="var(--accent)">
        <path d="M404 176l-10 17h7l-3 13 12-18h-8zM306 130l-8 13h5l-2 11 10-15h-7zM428 116l-7 12h5l-2 9 9-13h-6z" />
      </g>
    </svg>
  )
}
