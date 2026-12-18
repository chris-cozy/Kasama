import { useEffect, useRef, useState } from 'react'
import { Crosshair, Minus, Plus, RotateCcw } from 'lucide-react'
import type { Soul, Preferences } from '../../shared/client'
import { createScene } from './scene'
import './studio.css'

type Props={s:Soul, prefs:Preferences, visible:boolean, quiet:boolean, openSettings:()=>void}

function monitorControls(host: HTMLElement, scene: ReturnType<typeof createScene>) {
  const events = new AbortController()
  const {signal} = events
  let drag: {id:number, x:number, y:number} | null = null

  function release(event?: PointerEvent) {
    if (!drag || (event && event.pointerId !== drag.id)) return
    const {id} = drag
    drag = null
    delete host.dataset.dragging
    if (host.hasPointerCapture(id)) host.releasePointerCapture(id)
  }

  host.addEventListener('pointerdown', e=>{
    if (drag || !e.isPrimary || e.button !== 0) return
    host.setPointerCapture(e.pointerId)
    host.dataset.dragging = 'true'
    drag = {id:e.pointerId, x:e.clientX, y:e.clientY}
  },{signal})
  host.addEventListener('pointermove', e=>{
    if (!drag || drag.id !== e.pointerId) return
    if (!(e.buttons & 1)) return release(e)
    scene.drag(e.clientX - drag.x, e.clientY - drag.y)
    drag.x = e.clientX
    drag.y = e.clientY
  },{signal})
  host.addEventListener('pointerup',release,{signal})
  host.addEventListener('pointercancel',release,{signal})
  host.addEventListener('lostpointercapture',release,{signal})
  host.addEventListener('dblclick',scene.center,{signal})
  window.addEventListener('blur',()=>release(),{signal})
  document.addEventListener('visibilitychange',()=>release(),{signal})
  host.addEventListener('keydown', e=>{
    if (e.ctrlKey || e.metaKey || e.altKey) return
    switch (e.key) {
      case 'ArrowLeft': scene.turn(-3,0); break
      case 'ArrowRight': scene.turn(3,0); break
      case 'ArrowUp': scene.turn(0,3); break
      case 'ArrowDown': scene.turn(0,-3); break
      case 'Home': scene.center(); break
      default: return
    }
    e.preventDefault()
  },{signal})
  return ()=>{ events.abort(); release() }
}

export default function Studio({s,prefs,visible,quiet,openSettings}:Props) {
  const [zoom,setZoom] = useState(false)
  const [status,setStatus] = useState<'loading'|'ready'|'failed'>('loading')
  const host = useRef<HTMLDivElement>(null), indicator = useRef<HTMLDivElement>(null)
  const scene = useRef<ReturnType<typeof createScene>|null>(null)
  const screen = prefs.monitor
  const failed = status==='failed'
  useEffect(()=>setZoom(false),[screen])
  useEffect(()=>{
    if (failed || !host.current || !indicator.current) return
    const onError = ()=>setStatus('failed')
    try {
      scene.current = createScene(host.current,indicator.current,()=>setStatus('ready'),onError)
    } catch { onError() }
    return ()=>{
      scene.current?.dispose()
      scene.current=null
    }
  },[failed])
  useEffect(()=>{
    scene.current?.update({s,visible,screen,zoom,quiet})
  },[s,visible,screen,zoom,quiet,failed])

  const interactive = screen && visible && status==='ready'
  useEffect(()=>{
    if (interactive && host.current && scene.current) return monitorControls(host.current,scene.current)
  },[interactive])

  return <section className="ss-studio pc-room" aria-label={s.name+' in 3D'} data-screen={screen}>
    <div className="ss-studio-stage">
      <div className="ss-studio-host" ref={host} tabIndex={interactive?0:undefined}
        role={interactive?'group':undefined} aria-label={interactive?'Monitor camera':undefined}
        aria-description={interactive?'Drag or use the arrow keys to look around. Double-click or press Home to center.':undefined}>
        <div ref={indicator} className="ss-work-indicator" hidden={quiet||status!=='ready'||!s.work} role="img"
          aria-label={s.work==='conversation'?'Handling conversation':'Thinking'}>
          {s.work==='conversation'
            ? <svg viewBox="0 0 48 40" aria-hidden="true"><path d="M8 3h32a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H20L9 38v-7H8a5 5 0 0 1-5-5V8a5 5 0 0 1 5-5Z"/><circle cx="14" cy="17" r="2"/><circle cx="24" cy="17" r="2"/><circle cx="34" cy="17" r="2"/></svg>
            : <svg className="ss-cloud" viewBox="0 0 48 44" aria-hidden="true"><path d="M10 29C-1 26 1 11 10 10 10 0 26 0 30 6 43 1 51 19 41 25 39 34 23 35 19 29Z"/><circle cx="12" cy="36" r="3"/><circle cx="7" cy="42" r="1.5"/></svg>}
        </div>
      </div>
      {failed ? <div className="ss-studio-fallback"><div>
        <span role="alert">3D room unavailable</span>
        <button className="ss-again" onClick={()=>setStatus('loading')}><RotateCcw size={15}/>Retry</button>
        <button onClick={openSettings}>Room settings</button>
      </div></div> : status==='loading' ? <span className="ss-studio-loader" role="status">Opening the room…</span> :
        !quiet && <div className="ss-view-controls">
          <button className="ss-studio-zoom" onClick={()=>setZoom(!zoom)} aria-label={zoom?'Zoom out':'Zoom in'}>
            {zoom?<Minus size={17}/>:<Plus size={17}/>} {zoom?'Room':'Close-up'}
          </button>
          {screen && <button className="ss-studio-zoom" onClick={()=>scene.current?.center()}
            aria-label="Center camera" title="Center camera (Home)">
            <Crosshair size={17}/> Center
          </button>}
        </div>}
    </div>
  </section>
}
