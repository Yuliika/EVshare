import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from 'react'
import { useSettings } from '../settings/SettingsContext'
import styles from './BottomSheet.module.css'

// Три положення панелі: лише заголовок, пів екрана, увесь екран
export const SNAPS = ['peek', 'half', 'full'] as const
export type Snap = (typeof SNAPS)[number]

interface Props {
  snap: Snap
  onSnap: (snap: Snap) => void
  title: ReactNode
  scrollRef: Ref<HTMLDivElement>
  children: ReactNode
}

// Висувна панель знизу екрана (на телефоні). Її тягнуть за верхній край.
// На комп'ютері це звичайна колонка ліворуч: усе вирішують стилі
export function BottomSheet({ snap, onSnap, title, scrollRef, children }: Props) {
  const { t } = useSettings()
  const sheetRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef<{ y: number; height: number; moved: boolean } | null>(null)
  const draggedRef = useRef(false) // щойно тягнули: наступний click не рахуємо
  const [dragging, setDragging] = useState(false)

  function start(event: PointerEvent) {
    draggedRef.current = false
    dragRef.current = { y: event.clientY, height: sheetRef.current!.offsetHeight, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  // Під час руху міняємо висоту напряму, без React: так панель не відстає від пальця
  function move(event: PointerEvent) {
    const drag = dragRef.current
    if (!drag) return
    const shift = drag.y - event.clientY
    if (!drag.moved && Math.abs(shift) < 6) return // палець лише здригнувся
    drag.moved = true
    draggedRef.current = true
    setDragging(true)
    sheetRef.current!.style.height = `${drag.height + shift}px`
  }

  // Відпустили: панель стає в найближче положення
  function end() {
    const drag = dragRef.current
    dragRef.current = null
    if (!drag?.moved) return
    const sheet = sheetRef.current!
    const part = sheet.offsetHeight / sheet.parentElement!.clientHeight
    sheet.style.height = ''
    setDragging(false)
    onSnap(part < 0.3 ? 'peek' : part < 0.7 ? 'half' : 'full')
  }

  // Клавіатура: стрілки вгору й униз
  function key(event: KeyboardEvent) {
    const step = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0
    if (!step) return
    event.preventDefault()
    onSnap(SNAPS[Math.min(2, Math.max(0, SNAPS.indexOf(snap) + step))])
  }

  return (
    <div
      ref={sheetRef}
      className={`${styles.sheet} ${styles[snap]} ${dragging ? styles.dragging : ''}`}
    >
      <div className={styles.head}>
        <div className={styles.title}>{title}</div>
        <button
          type="button"
          className={styles.grip}
          aria-label={t.map.resize}
          aria-expanded={snap !== 'peek'}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onKeyDown={key}
          onClick={() => {
            // Після перетягування браузер теж надсилає click
            if (!draggedRef.current) onSnap(snap === 'peek' ? 'half' : 'peek')
          }}
        />
      </div>
      <div ref={scrollRef} className={styles.body}>
        {children}
      </div>
    </div>
  )
}
