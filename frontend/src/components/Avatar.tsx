import { fileUrl, type User } from '../api'
import styles from './Avatar.module.css'

// Перші літери імені: «Олена Водій» → «ОВ»
function initials(name: string) {
  const words = name.trim().split(/\s+/)
  return words
    .slice(0, 2)
    .map((word) => [...word][0]) // [...word] не ріже навпіл емодзі й рідкісні символи
    .join('')
    .toUpperCase()
}

// Фото в колі, а якщо його немає — ініціали.
// Ім'я завжди написано поруч, тож для програм читання з екрана аватарка зайва
export function Avatar({ user, large = false }: { user: User; large?: boolean }) {
  return (
    <span className={`${styles.avatar} ${large ? styles.large : ''}`} aria-hidden="true">
      {user.avatarUrl ? <img src={fileUrl(user.avatarUrl)} alt="" /> : initials(user.name)}
    </span>
  )
}
