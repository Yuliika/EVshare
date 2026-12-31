import { Icon } from './Icon'

// Часті запитання. <details> відкривається без JavaScript і сам працює з клавіатурою
export function Faq({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <div className="grid max-w-208 gap-3">
      {items.map((item) => (
        <details key={item.question} className="group card">
          <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 rounded-card px-5 py-3 font-semibold hover:bg-accent-soft [&_svg]:text-accent [&_svg]:transition-transform [&_svg]:duration-200 group-open:[&_svg]:rotate-180 [&::-webkit-details-marker]:hidden">
            {item.question}
            <Icon name="chevron" />
          </summary>
          <p className="max-w-176 px-5 pt-1 pb-5 text-muted">{item.answer}</p>
        </details>
      ))}
    </div>
  )
}
