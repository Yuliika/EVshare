import type { PropertyType } from '../api'

// Краєвиди позаду будинків: пагорби, місто, ліс, вода
const SCENES = [
  <path key="hills" d="M0 78 Q55 40 110 70 T210 58 T320 72 V120 H0z" />,
  <path key="city" d="M0 82h22V58h26v18h18V44h30v34h16V62h24v20h26V50h22v28h20V60h30v18h22V48h28v32h20V66h16v54H0z" />,
  <path key="forest" d="M0 88 L20 52 L40 88 L58 44 L80 88 L104 56 L124 88 L150 40 L176 88 L200 58 L220 88 L244 46 L268 88 L290 54 L320 88 V120 H0z" />,
  <path key="water" d="M0 74q20-9 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0V120H0z" />,
]

// Вікна будинку: кілька рядів однакових прямокутників
function Windows({ x, y, columns, rows }: { x: number; y: number; columns: number; rows: number }) {
  return Array.from({ length: columns * rows }, (_, index) => (
    <rect
      key={index}
      className="fill-card opacity-80"
      x={x + (index % columns) * 11}
      y={y + Math.floor(index / columns) * 12}
      width="6"
      height="7"
      rx="1"
    />
  ))
}

// Заглушка замість фото. Житловий комплекс — два будинки, бізнес-центр — скляна вежа.
// Краєвид залежить від номера, тож у кожного об'єкта він сталий
export function PropertyArt({ id, type }: { id: number; type: PropertyType }) {
  return (
    <svg
      viewBox="0 0 320 120"
      preserveAspectRatio="xMidYMax slice"
      className={`absolute inset-0 size-full rtl:-scale-x-100 ${
        type === 'business'
          ? 'bg-linear-200/srgb from-art-blue to-art-green text-accent-2'
          : 'bg-linear-160/srgb from-art-green to-art-blue text-accent'
      }`}
      aria-hidden="true"
    >
      <circle className="fill-current opacity-35" cx={60 + ((id * 47) % 170)} cy="30" r="15" />
      <g className="fill-current opacity-22">{SCENES[id % 4]}</g>
      {type === 'business' ? (
        <g>
          <path className="fill-current opacity-55" d="M132 108V26l46-12v94z" />
          <Windows x={139} y={32} columns={3} rows={6} />
          <rect className="fill-current opacity-55" x="178" y="58" width="34" height="50" />
          <Windows x={184} y={65} columns={2} rows={3} />
        </g>
      ) : (
        <g>
          <path className="fill-current opacity-55" d="M116 108V44l20-12 20 12v64z" />
          <Windows x={122} y={50} columns={3} rows={4} />
          <path className="fill-current opacity-55" d="M164 108V56l20-12 20 12v52z" />
          <Windows x={170} y={62} columns={3} rows={3} />
        </g>
      )}
      <path className="fill-card opacity-75" d="M0 100 Q160 84 320 100 V120 H0z" />
      {/* Зарядна колонка */}
      <g transform="translate(236 34)">
        <path className="fill-none stroke-art-post stroke-4 [stroke-linecap:round]" d="M34 28 q18 2 16 24 t-14 20" />
        <rect className="fill-art-post" width="36" height="72" rx="7" />
        <rect className="fill-accent-2" x="6" y="7" width="24" height="18" rx="3" />
        <path className="fill-accent" d="M20 33 11 48h6l-2 12 11-16h-6z" />
      </g>
    </svg>
  )
}
