import type { ReactNode } from 'react'

interface Props {
  name: string // спільна назва групи: вибрати можна лише один варіант
  checked: boolean
  onChange: () => void
  text: string
  lang?: string
  children?: ReactNode // малюнок над підписом
}

// Варіант вибору у вигляді картки: тема, мова, спосіб бронювання
export function OptionCard({ name, checked, onChange, text, lang, children }: Props) {
  return (
    <label className="cursor-pointer overflow-hidden rounded-xl border border-control bg-page has-checked:border-accent has-checked:ring-1 has-checked:ring-accent has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent-2">
      {children}
      <span className="flex min-h-11.5 items-center gap-2.5 px-3.5 py-2.5" lang={lang}>
        <input
          type="radio"
          className="size-4.5 flex-none accent-accent"
          name={name}
          checked={checked}
          onChange={onChange}
        />
        {text}
      </span>
    </label>
  )
}
