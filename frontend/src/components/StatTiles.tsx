// Ряд карток із головними числами
export function StatTiles({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="mt-8 grid grid-cols-[repeat(auto-fit,minmax(min(100%,12rem),1fr))] gap-4">
      {items.map((item) => (
        <div key={item.label} className="card tile">
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  )
}
