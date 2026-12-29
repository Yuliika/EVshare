import type { ReactNode } from 'react'
import { useSettings } from '../settings/SettingsContext'
import styles from './Charts.module.css'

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
    <figure className={`card ${styles.chart}`} style={{ margin: 0 }}>
      <figcaption>
        <h3>{title}</h3>
        {note && <p className={`muted ${styles.note}`}>{note}</p>}
      </figcaption>
      <div aria-hidden="true">{children}</div>
      <details className={styles.details}>
        <summary>{t.admin.showTable}</summary>
        <table className="table table--plain">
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
      <div className={styles.plot}>
        {Array.from({ length: lines + 1 }, (_, index) => (
          <div key={index} className={styles.gridLine} style={{ bottom: `${(index / lines) * 100}%` }}>
            <span>{format(index * step)}</span>
          </div>
        ))}
        <div className={styles.columns}>
          {items.map((item, index) => (
            <div key={item.id ?? item.label} className={styles.column}>
              <div className={styles.bar} style={{ height: `${(item.value / top) * 100}%` }} />
              {/* Підписуємо кожен четвертий день, щоб написи не злипалися */}
              {index % 4 === 1 && <span className={styles.dayLabel}>{item.label}</span>}
              <div className={styles.tooltip}>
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
      <div className={styles.rows}>
        {items.map((item) => (
          <div key={item.id ?? item.label} className={styles.row}>
            <div className={styles.rowText}>
              <span>{item.label}</span>
              <strong>{props.format(item.value)}</strong>
            </div>
            <div className={styles.rowBar} style={{ width: `${(item.value / max) * 100}%` }} />
          </div>
        ))}
      </div>
    </ChartCard>
  )
}
