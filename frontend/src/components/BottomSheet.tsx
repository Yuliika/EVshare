import { useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type Ref } from 'react'
import { useSettings } from '../settings/SettingsContext'

// Три положення панелі: лише заголовок, пів екрана, увесь екран
export // Висота в кожному положенні (лише на телефоні)
const HEIGHT = { peek: 'h-18', half: 'h-1/2', full: 'h-full' }

const SNAPS = ['peek', 'half', 'full'] as const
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
      className={`absolute inset-x-0 bottom-0 z-2 flex max-h-[calc(100%-8.25rem)] min-h-18 flex-col overflow-hidden rounded-t-[20px] border-t border-line bg-page shadow-[0_-8px_28px_rgb(2_6_23/0.35)] lg:static lg:h-auto lg:max-h-none lg:min-h-0 lg:rounded-none lg:border-0 lg:shadow-none ${HEIGHT[snap]} ${dragging ? '' : 'transition-[height] duration-250 ease-out'}`}
    >
      <div className="relative flex-none">
        <div className="flex min-h-[4.4rem] items-center px-5 pt-4.5 pb-1 lg:block lg:min-h-0 lg:p-0">{title}</div>
        <button
          type="button"
          className="absolute inset-0 size-full cursor-grab touch-none rounded-t-[20px] before:absolute before:top-2.5 before:left-1/2 before:h-1.25 before:w-11 before:-translate-x-1/2 before:rounded-full before:bg-control focus-visible:-outline-offset-4 lg:hidden"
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
      <div ref={scrollRef} className={`relative min-h-0 flex-1 overflow-y-auto overscroll-contain ${snap === 'peek' && !dragging ? 'max-lg:invisible' : ''}`}>
        {children}
      </div>
    </div>
  )
}
