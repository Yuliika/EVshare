import { useSettings } from '../settings/SettingsContext'

// Анімована батарея
export function Battery({ percent, charging }: { percent: number; charging: boolean }) {
  const { t } = useSettings()
  const value = Math.floor(percent)

  return (
    <div
      className="relative me-3.5 h-36 rounded-[18px] border-3 border-control p-2 after:absolute after:-end-3.5 after:top-1/2 after:h-12 after:w-2.5 after:-translate-y-1/2 after:rounded-e-md after:bg-control"
      role="progressbar"
      aria-label={t.charging.battery}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={100}
    >
      <div className={`relative h-full overflow-hidden rounded-control bg-ok transition-[width] duration-1000 ease-linear ${charging ? 'after:absolute after:inset-0 after:animate-shine after:bg-shine' : ''}`} style={{ width: `${percent}%` }} />
      <div className="absolute inset-0 grid place-items-center">
        <span className="rounded-control bg-card px-3.5 py-1 text-4xl font-bold tabular-nums">{value}%</span>
      </div>
    </div>
  )
}
