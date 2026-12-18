import {useLayoutEffect, useRef, useState} from 'react'
import {createPortal} from 'react-dom'
import {ChevronLeft, ChevronRight, X} from 'lucide-react'
import type {Soul} from '../../shared/client'
import type {PanelPage} from '../../panels/CompanionPanel'
import {Pixel} from '../../app/Pixels'
import {Sunset, sunset} from './Sunset'

interface BedroomProps {
  s: Soul
  visible: boolean
  quiet: boolean
  composing: boolean
  profile: boolean
  suggest: (text:string)=>void
  explore: ()=>void
  open: (page:PanelPage)=>void
}

export function Bedroom({s, visible, quiet, composing, profile, suggest, explore, open}:BedroomProps) {
  const {name, work, activity}=s
  const resting=activity==='Resting'
  const [thinking,setThinking]=useState(false)
  const thoughtButton=useRef<HTMLButtonElement>(null)
  const field=useRef<HTMLDivElement>(null)
  const pendingPan=useRef<number|null>(null)
  const [pan,setPan]=useState({left:false,right:false})
  const navigation=()=>{
    const {scrollLeft, scrollWidth, clientWidth}=field.current!
    const left=scrollLeft>3, right=scrollWidth-clientWidth-scrollLeft>3
    setPan(prev=>prev.left===left&&prev.right===right?prev:{left,right})
  }
  function panScene(direction:number) {
    const el=field.current!
    const last=el.scrollWidth-el.clientWidth
    const toCenter=(el.scrollLeft-last/2)*direction < -3
    if(!quiet){
      pendingPan.current=direction
      explore()
      return
    }
    if(!toCenter && el.clientWidth<el.clientHeight) explore()
    el.scrollTo({left:toCenter?last/2:direction<0?0:last,behavior:s.still?'instant':'smooth'})
  }
  useLayoutEffect(()=>{
    const el=field.current!
    const center=()=>{
      const target=pendingPan.current
      pendingPan.current=null
      el.scrollLeft=(el.scrollWidth-el.clientWidth)/2
      el.scrollTop=0
      if(target)el.scrollTo({left:target<0?0:el.scrollWidth,behavior:s.still?'instant':'smooth'})
      navigation()
    }
    center()
    let size=el.scrollWidth+':'+el.clientWidth
    const observer=new ResizeObserver(()=>{
      const next=el.scrollWidth+':'+el.clientWidth
      if(size!==next){size=next;center()}
    })
    observer.observe(el)
    observer.observe(el.firstElementChild!)
    return ()=>observer.disconnect()
  },[quiet,s.still])
  function propose(text:string) {
    suggest(text)
    const el=field.current!
    el.scrollTo({left:(el.scrollWidth-el.clientWidth)/2,behavior:s.still?'instant':'smooth'})
  }
  useLayoutEffect(()=>{if(quiet)setThinking(false)},[quiet])
  const note=thinking && !quiet && <aside className="arc-note" onMouseDown={event=>{if(!(event.target as Element).closest('button'))event.preventDefault()}}>
    <button className="pc-close-note" aria-label="Close thought" onClick={()=>{setThinking(false);thoughtButton.current?.focus()}}><X size={18}/></button>
    <strong>{name}’s thought</strong><p>{s.thought?.thought||'No recent thought.'}</p>
    <button onClick={()=>{setThinking(false); open('journal')}}>Open journal →</button>
  </aside>
  return <>
    <div className="arc-field" style={{'--sunset':'url('+sunset+')'} as React.CSSProperties} ref={field} onScroll={navigation} onFocus={e=>{
      if (e.target.matches(':focus-visible')) {
        if (e.target.classList.contains('arc-cat') && field.current!.clientWidth < field.current!.clientHeight) explore()
        if (e.target.matches('.arc-spot')){
          const box=e.target.getBoundingClientRect()
          if(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)?.closest('.pc-window')) explore()
        }
        e.target.scrollIntoView({inline:'center',block:'nearest'})
      }
    }}>
      <div className="arc-art" data-pose={activity}>
      <Sunset s={s} visible={visible} composing={composing} profile={profile}/>
      <button className="arc-spot arc-cat" title="Say hello to Miso" aria-label="Ask about Miso" onClick={()=>propose('Miso looks so cozy.')}>
        <span aria-hidden="true">z<sup>z</sup></span>
      </button>
      <button className="arc-spot arc-sunset" aria-label="Watch the sunset" title="Watch the sunset" onClick={()=>propose('Should we watch the sunset?')}><Pixel icon="spark" size={21}/></button>
      {!resting&&<>
      <button className="arc-spot arc-book" aria-label="Open book" title="Open book" onClick={()=>open('library')}><Pixel icon="spark" size={20}/></button>
      {activity==='Reading'&&<button className="arc-spot sun-novel" aria-label="Open current reading" onClick={()=>open('library')}/>}
      </>}
      <button className="arc-spot arc-person" aria-label={'View '+name+'’s profile'} title={'View '+name+'’s profile'} onClick={()=>open('profile')}/>
      <div className="arc-mind" hidden={quiet} onKeyDown={e=>{if(e.key==='Escape'){setThinking(false); thoughtButton.current?.focus()}}}
        onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget) && !(e.relatedTarget as Element|null)?.closest?.('.arc-note'))setThinking(false)}}>
        <button className="arc-think" ref={thoughtButton} onClick={()=>setThinking(!thinking)} aria-label={work==='conversation'?'In conversation · Latest thought':work==='thinking'?'Thinking · Latest thought':'Latest thought'} title="Latest thought" aria-expanded={thinking}>
          <span aria-hidden="true">{work==='conversation'?<Pixel icon="chat" size={25}/>:work==='thinking'?<span className="arc-dots"><i/><i/><i/></span>:<Pixel icon={activity==='Reading'?'journal':activity==='Playing'?'room':activity==='Resting'?'star':'heart'} size={25}/>}</span>
        </button>
        {note && createPortal(note,field.current!.parentElement!)}
      </div>
    </div>
  </div>
  {pan.left&&<button className="arc-pan arc-left" aria-label="Look left" onClick={()=>panScene(-1)}><ChevronLeft size={22}/></button>}
  {pan.right&&<button className="arc-pan arc-right" aria-label="Look right" onClick={()=>panScene(1)}><ChevronRight size={22}/></button>}
  </>
}
