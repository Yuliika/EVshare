import styles from './StationArt.module.css'

// Краєвиди для заглушок: пагорби, місто, ліс, вода
const SCENES = [
  <path key="hills" d="M0 78 Q55 40 110 70 T210 58 T320 72 V120 H0z" />,
  <path key="city" d="M0 82h22V58h26v18h18V44h30v34h16V62h24v20h26V50h22v28h20V60h30v18h22V48h28v32h20V66h16v54H0z" />,
  <path key="forest" d="M0 88 L20 52 L40 88 L58 44 L80 88 L104 56 L124 88 L150 40 L176 88 L200 58 L220 88 L244 46 L268 88 L290 54 L320 88 V120 H0z" />,
  <path key="water" d="M0 74q20-9 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0V120H0z" />,
]

// Заглушка замість фото станції. Малюнок залежить від номера, тож у кожної станції він сталий
export function StationArt({ id }: { id: number }) {
  return (
    <svg
      viewBox="0 0 320 120"
      preserveAspectRatio="xMidYMax slice"
      className={`${styles.art} ${id % 2 ? styles.green : styles.blue}`}
      aria-hidden="true"
    >
      <circle className={styles.sun} cx={60 + ((id * 47) % 170)} cy="34" r="17" />
      <g className={styles.back}>{SCENES[id % 4]}</g>
      <path className={styles.ground} d="M0 100 Q160 84 320 100 V120 H0z" />
      {/* Зарядна колонка */}
      <g transform="translate(236 34)">
        <path className={styles.cable} d="M34 28 q18 2 16 24 t-14 20" />
        <rect className={styles.post} width="36" height="72" rx="7" />
        <rect className={styles.screen} x="6" y="7" width="24" height="18" rx="3" />
        <path className={styles.bolt} d="M20 33 11 48h6l-2 12 11-16h-6z" />
      </g>
    </svg>
  )
}
