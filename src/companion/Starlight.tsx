import {useEffect,useRef,useState,type PointerEvent} from 'react'
import type {Soul} from '../shared/client'
import {StarlightArt} from './StarlightArt'
import {holdMs,onCrown,Stroke,Swing,Teasing,type Reaction} from './gestures'
import {useDrag} from './useDrag'
import './starlight.css'

type Props={s:Soul; speaking?:boolean; visible:boolean}

export function Starlight({s,speaking,visible}:Props) {
  const button=useRef<HTMLButtonElement>(null)
  const [reaction,setReaction]=useState<Reaction>('idle')
  const [tap,recordTap]=useState(0)
  const teasing=useRef(new Teasing()), stroke=useRef(new Stroke()), swing=useRef(new Swing())
  const contact=useRef<{x:number;y:number;pat:boolean}|null>(null)
  const hold=useRef(0), reset=useRef(0)
  function show(next:Reaction,ms=0){
    clearTimeout(reset.current)
    setReaction(next)
    if(ms) reset.current=window.setTimeout(()=>setReaction('idle'),ms)
  }
  function pet(ms=0){
    teasing.current.soothe()
    show('pat',ms)
  }
  function point(e:PointerEvent<HTMLElement>){
    const svg=button.current?.querySelector('svg')
    const matrix=svg?.getScreenCTM()
    if(!matrix) return
    return new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
  }
  const {handlers,moved}=useDrag({
    press(e){
      const p=point(e)
      contact.current={x:e.screenX,y:e.screenY,pat:false}
      stroke.current=new Stroke()
      if(p&&onCrown(p.x,p.y)) hold.current=window.setTimeout(()=>{
        if(contact.current&&!moved.current){
          contact.current.pat=true
          pet()
        }
      },holdMs)
    },
    petting:()=>!!contact.current?.pat,
    drag(e){
      clearTimeout(hold.current)
      const c=contact.current
      if(!c)return
      if(!s.still && (c.x!==e.screenX||c.y!==e.screenY))
        swing.current.move(e.screenX-c.x,e.screenY-c.y,performance.now())
      c.x=e.screenX
      c.y=e.screenY
      show('held')
    },
    release(dragged){
      clearTimeout(hold.current)
      if(dragged) {
        swing.current.release()
        show('land',540)
      } else if(contact.current?.pat) {
        moved.current=true // Suppress the synthetic click following a long press.
        pet(850)
      }
      contact.current=null
    }
  })

  function hover(e:PointerEvent<HTMLButtonElement>){
    handlers.onPointerMove(e)
    if(!e.isPrimary || !visible || contact.current || e.buttons) return
    const p=point(e)
    if(!p)return
    if(!onCrown(p.x,p.y)) stroke.current=new Stroke()
    else if(stroke.current.sample(p.x,performance.now()))pet(1100)
  }

  useEffect(()=>{
    if(!visible) {
      setReaction('idle')
      teasing.current.soothe()
      contact.current=null
      stroke.current=new Stroke()
    }
    return ()=>{clearTimeout(hold.current);clearTimeout(reset.current)}
  },[visible])

  return <button {...handlers} ref={button} className="mr-doll sl-doll" data-reaction={reaction}
    aria-label={'Greet '+s.name} aria-description="Tap repeatedly to tease. Stroke or hold the hair to pet. Drag to move."
    title="Tap to tease · Stroke or hold the hair to pet · Drag to move"
    onPointerMove={hover}
    onPointerLeave={()=>{stroke.current=new Stroke()}}
    onClick={e=>{
      if(e.detail && moved.current)return
      const next=teasing.current.tap(performance.now())
      show(next,next==='pout'?2350:1350)
      recordTap(n=>n+1)
    }}>
    <StarlightArt s={s} tap={tap} swing={swing.current} speaking={speaking} reaction={reaction} paused={!visible||s.still}/>
  </button>
}
