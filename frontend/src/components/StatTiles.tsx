// Ряд карток із головними числами
export function StatTiles({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="tiles">
      {items.map((item) => (
        <div key={item.label} className="card tile">
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
