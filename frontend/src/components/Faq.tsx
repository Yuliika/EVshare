import styles from './Faq.module.css'
import { Icon } from './Icon'

// Часті запитання. <details> відкривається без JavaScript і сам працює з клавіатурою
export function Faq({ items }: { items: { question: string; answer: string }[] }) {
  return (
    <div className={styles.list}>
      {items.map((item) => (
        <details key={item.question} className="card">
          <summary>
            {item.question}
            <Icon name="chevron" />
          </summary>
          <p>{item.answer}</p>
        </details>
      ))}
    </div>
  )
}
