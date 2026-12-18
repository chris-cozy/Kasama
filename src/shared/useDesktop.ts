import {useEffect,useMemo,useState} from 'react'
import {invoke} from '@tauri-apps/api/core'
import {listen} from '@tauri-apps/api/event'
import type {UnlistenFn} from '@tauri-apps/api/event'
import {embodiment} from './activity'
import type {Snapshot,Preferences,Page,Soul} from './client'

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
type WindowState = {prefs:Preferences; visible:boolean; target:{page:Page;seq:number}|null; revision:number}

export function useDesktop() {
  const [data,setData] = useState<Snapshot|null>(null)
  const [win,setWin] = useState<WindowState|null>(null)
  const [osStill,setStill] = useState(reduced.matches)
  const [,tick] = useState(0)
  const [failure,setFailure] = useState(false)
  useEffect(()=>{
    let live = true
    const cleanup:UnlistenFn[] = []
    const motion = ()=>setStill(reduced.matches)
    reduced.addEventListener('change',motion)
    const onWindow = (w:WindowState)=> setWin(prev=>!prev || w.revision >= prev.revision ? w : prev)
    // Subscribe before reading the snapshot. Room-only events can omit history.
    let current:Snapshot|null = null
    const buffer:Partial<Snapshot>[] = []
    function apply(change: Partial<Snapshot>) {
      if(!current) {buffer.push(change);return}
      if(change.revision === undefined || change.revision <= current.revision) return
      current = {...current,...change}
      setData(current)
    }
    async function attach<T>(name:string, fn:(v:T)=>void) {
      const stop = await listen<T>(name,e=>{if(live) fn(e.payload)})
      if(live) cleanup.push(stop)
      else stop()
    }
    async function init() {
      await Promise.all([attach('soul-state',apply),attach('desktop-window',onWindow)])
      const [state,windowState] = await Promise.all([invoke<Snapshot>('snapshot'),invoke<WindowState>('window_state')])
      if(!live) return
      onWindow(windowState)
      current=state
      setData(current)
      buffer.forEach(apply)
    }
    init().catch(()=>{if(live) setFailure(true)})
    return ()=>{live=false;cleanup.forEach(stop=>stop());reduced.removeEventListener('change',motion)}
  },[])
  const stamp = data?.room?.server_time
  const serverNow = useMemo(()=>{
    const received = performance.now()
    return ()=> (stamp ?? 0) + (performance.now()-received)/1000
  },[stamp])
  const expiry = data?.room?.active_work?.expires_at
  useEffect(()=>{
    if(!expiry || !win?.visible) return
    const delay=(expiry-serverNow())*1000
    if(delay>0) {
      const id=setTimeout(()=>tick(n=>n+1),delay+5)
      return ()=>clearTimeout(id)
    }
  },[expiry,serverNow,win?.visible])
  const soul:Soul|null = data && win && {
    ...data,...embodiment(data.room,data.status==='online',serverNow),
    still:osStill || win.prefs.reduce || !win.visible,
    name:data.agentName || data.agent?.name?.trim() || data.room?.agent_name?.trim() || 'Companion',
    expression:(data.agent?.global_expression || '').replace(/^neutral_listening$/i, 'Neutral').replace(/_/g,' ').replace(/^./,c=>c.toUpperCase())
  }
  return {soul,win,failure}
}
