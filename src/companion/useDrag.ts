import {useEffect, useRef, type PointerEvent} from 'react'
import {invoke} from '@tauri-apps/api/core'

type Gestures = {
  press: (e:PointerEvent<HTMLElement>)=>void
  petting: ()=>boolean
  drag: (e:PointerEvent<HTMLElement>)=>void
  release: (dragged:boolean)=>void
}

// Keep pointer capture through release. A quick drag can finish before
// Windows enters its modal move loop, so also place the final sampled point.
export function useDrag(gestures?:Gestures) {
  const press = useRef<{id:number, x:number, y:number, anchor:[number,number]}|null>(null)
  const moved = useRef(false)
  const frame = useRef(0)
  useEffect(()=>()=>cancelAnimationFrame(frame.current),[])
  function onPointerDown(e: PointerEvent<HTMLElement>) {
    if (!e.isPrimary || e.button!==0) return
    // Capture on the profile button itself so a tap still clicks it. Leave other controls alone.
    const handle=(e.target as Element).closest('button') ?? e.currentTarget
    if (handle!==e.currentTarget && !handle.hasAttribute('data-drag-handle')) return
    e.preventDefault()
    moved.current=false
    press.current={id:e.pointerId,x:e.screenX,y:e.screenY,anchor:[e.clientX,e.clientY]}
    handle.setPointerCapture(e.pointerId)
    gestures?.press(e)
  }
  function move(e: PointerEvent<HTMLElement>) {
    const p=press.current
    if (!p || p.id!==e.pointerId) return
    if (gestures?.petting()) return
    if (!moved.current && Math.hypot(e.screenX-p.x,e.screenY-p.y)<5) return
    moved.current=true
    gestures?.drag(e)
    if (!frame.current) frame.current=requestAnimationFrame(()=>{
      frame.current=0
      void invoke('move_companion',{anchor:p.anchor,finished:false})
    })
  }
  function stop(e: PointerEvent<HTMLElement>) {
    const p=press.current
    if (!p || p.id!==e.pointerId) return
    if (e.type==='pointerup') move(e)
    cancelAnimationFrame(frame.current)
    frame.current=0
    press.current=null
    if (moved.current) void invoke('move_companion',{anchor:p.anchor,finished:true})
    gestures?.release(moved.current)
  }
  return {moved,handlers:{onPointerDown,onPointerMove:move,onPointerUp:stop,onPointerCancel:stop,onLostPointerCapture:stop}}
}
