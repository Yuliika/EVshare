interface Props {
  label: string
  hint?: string
  value: string // текст із поля; на число перетворюємо під час збереження
  onChange: (value: string) => void
  required?: boolean
  min?: string
  max: string
  step?: string
}

// Поле для числа з підписом і підказкою
export function NumberField({
  label,
  hint,
  onChange,
  required = true,
  min = '0',
  step = '0.01',
  ...rest
}: Props) {
  return (
    <label className="field">
      {label}
      <input
        type="number"
        required={required}
        min={min}
        step={step}
        {...rest}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint && <small>{hint}</small>}
    </label>
  )
}
