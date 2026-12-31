import type { ReactNode } from 'react'
import { useSettings } from '../settings/SettingsContext'

export interface ChartItem {
  id?: number // потрібен, коли підписи можуть збігатися
  label: string
  value: number
}

interface Props {
  title: string
  note?: string
  labelTitle: string // заголовок першого стовпця таблиці
  items: ChartItem[]
  format: (value: number) => string
}

// Картка графіка: заголовок, малюнок і ті самі числа таблицею
function ChartCard({ title, note, labelTitle, items, format, children }: Props & { children: ReactNode }) {
  const { t } = useSettings()
  return (
    <figure className="card min-w-0 p-5">
      <figcaption>
        <h3>{title}</h3>
        {note && <p className="text-muted text-sm">{note}</p>}
      </figcaption>
      <div aria-hidden="true">{children}</div>
      <details>
        <summary className="cursor-pointer py-2.5 text-link">{t.admin.showTable}</summary>
        <table className="data-table data-table--plain mt-3">
          <thead>
            <tr>
              <th scope="col">{labelTitle}</th>
              <th scope="col">{title}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item.id ?? item.label}>
                <td>{item.label}</td>
                <td>{format(item.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  )
}

// Підбирає крок сітки: 1, 2 або 5 із потрібною кількістю нулів
function gridStep(max: number) {
  const rough = max / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  return ([1, 2, 5, 10].find((n) => n * power >= rough) ?? 10) * power
}

// Стовпчики за днями
export function ColumnChart(props: Props) {
  const { items, format } = props
  const max = Math.max(...items.map((item) => item.value), 1)
  const step = gridStep(max)
  const lines = Math.ceil(max / step)
  const top = lines * step

  return (
    <ChartCard {...props}>
      <div className="relative mt-6 mb-7 ml-11 h-48">
        {Array.from({ length: lines + 1 }, (_, index) => (
          <div key={index} className="absolute inset-x-0 border-t border-line" style={{ bottom: `${(index / lines) * 100}%` }}>
            <span className="absolute end-full me-2 -translate-y-1/2 text-xs text-muted">{format(index * step)}</span>
          </div>
        ))}
        <div className="absolute inset-0 flex">
          {items.map((item, index) => (
            <div key={item.id ?? item.label} className="group relative flex flex-1 items-end justify-center">
              <div className="w-[min(24px,100%-2px)] rounded-t-sm bg-accent-2 group-hover:brightness-115" style={{ height: `${(item.value / top) * 100}%` }} />
              {/* Підписуємо кожен четвертий день, щоб написи не злипалися */}
              {index % 4 === 1 && <span className="absolute top-[calc(100%+0.4rem)] text-xs whitespace-nowrap text-muted">{item.label}</span>}
              <div className="pointer-events-none absolute bottom-[calc(100%+0.25rem)] z-1 hidden rounded-lg border border-control bg-page px-2.5 py-1.5 text-sm whitespace-nowrap group-hover:block group-nth-[-n+3]:start-0 group-nth-last-[-n+3]:end-0">
                {item.label}: <strong>{format(item.value)}</strong>
              </div>
            </div>
          ))}
        </div>
      </div>
    </ChartCard>
  )
}

// Горизонтальні смуги від більшої до меншої
export function RowChart(props: Props) {
  const items = [...props.items].sort((a, b) => b.value - a.value)
  const max = Math.max(...items.map((item) => item.value), 1)

  return (
    <ChartCard {...props} items={items}>
      <div className="my-5 grid gap-3.5">
        {items.map((item) => (
          <div key={item.id ?? item.label} className="group">
            <div className="flex justify-between gap-4">
              <span>{item.label}</span>
              <strong>{props.format(item.value)}</strong>
            </div>
            <div className="mt-1 h-3 min-w-0.5 rounded-e-sm bg-accent-2 group-hover:brightness-115" style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
        ))}
      </div>
    </ChartCard>
  )
}
