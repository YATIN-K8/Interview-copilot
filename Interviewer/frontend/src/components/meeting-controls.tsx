import { useEffect, useRef, useState } from 'react'
import { Pin, PinOff } from 'lucide-react'
import { tileMoveHandler } from './tile-move'

export function useVideoTiles() {
  const [pinnedId, setPinnedId] = useState<string | null>(null)
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 })
  const dragStart = useRef({ x: 0, y: 0, offsetX: 0, offsetY: 0 })
  const [isDragging, setIsDragging] = useState(false)

  const handlePointerDown = (e: React.PointerEvent) => {
    setIsDragging(true)
    dragStart.current = { x: e.clientX, y: e.clientY, offsetX: dragOffset.x, offsetY: dragOffset.y }
  }

  useEffect(() => {
    if (!isDragging) return
    const handlePointerMove = (e: PointerEvent) => {
      setDragOffset({
        x: dragStart.current.offsetX + (e.clientX - dragStart.current.x),
        y: dragStart.current.offsetY + (e.clientY - dragStart.current.y)
      })
    }
    const handlePointerUp = () => setIsDragging(false)
    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp); window.addEventListener("pointercancel", handlePointerUp)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp); window.removeEventListener("pointercancel", handlePointerUp)
    }
  }, [isDragging])

  function pinButton(id: string, isUnpinned: boolean) {
    return (
      <button 
        className="pin-button" aria-label={pinnedId === id ? "Unpin participant" : "Pin participant"}
      aria-keyshortcuts={isUnpinned ? "ArrowLeft ArrowRight ArrowUp ArrowDown Home" : undefined}
      title={isUnpinned ? "Move with arrow keys, reset with Home" : undefined}
      onKeyDown={isUnpinned ? tileMoveHandler(setDragOffset) : undefined}
        onPointerDown={e => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          setPinnedId(pinnedId === id ? null : id)
        }}
      >
        {pinnedId === id ? <PinOff size={14} /> : <Pin size={14} />}
      </button>
    )
  }

  return { pinnedId, dragOffset, isDragging, handlePointerDown, pinButton }
}

export function useSidePanel(initialWidth: number) {
  const [width, setWidth] = useState(initialWidth)
  const isResizing = useRef(false)

  const handlePointerDown = (e: React.PointerEvent) => {
    isResizing.current = true
    e.preventDefault()
  }

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      if (!isResizing.current) return
      const newWidth = window.innerWidth - e.clientX
      const maxW = window.innerWidth * 0.35
      setWidth(Math.max(300, Math.min(newWidth, maxW)))
    }
    const handlePointerUp = () => {
      isResizing.current = false
    }
    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp); window.addEventListener("pointercancel", handlePointerUp)
    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp); window.removeEventListener("pointercancel", handlePointerUp)
    }
  }, [])
  const resizeHandle = (
      <div role="separator" aria-label="Resize side panel" aria-orientation="vertical"
          aria-valuenow={width} aria-valuemin={300} aria-valuemax={Math.max(width, typeof window === "undefined" ? width : Math.floor(window.innerWidth * 0.35))}
          tabIndex={0} onKeyDown={event => {
            if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return
            event.preventDefault()
            const delta = event.key === "ArrowLeft" ? 16 : -16
            setWidth(previous => Math.max(300, Math.min(Math.max(previous, window.innerWidth * 0.35), previous + delta)))
          }}
        onPointerDown={handlePointerDown}
        style={{
          position: 'absolute', top: 0, bottom: 0, left: -4, width: 8, touchAction: "none", cursor: 'col-resize', zIndex: 10
        }}
      />
  )
  return { width, resizeHandle }
}
