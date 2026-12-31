import { fileUrl, type User } from '../api'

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
    <span className={`grid flex-none place-items-center overflow-hidden rounded-full bg-accent leading-none font-bold text-on-accent ${large ? 'size-26 text-[2.2rem]' : 'size-11'}`} aria-hidden="true">
      {user.avatarUrl ? (
        <img src={fileUrl(user.avatarUrl)} alt="" className="size-full object-cover" />
      ) : (
        initials(user.name)
      )}
    </span>
  )
}
