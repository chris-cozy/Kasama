import {memo, useLayoutEffect, useRef, useState, type Dispatch, type RefObject, type SetStateAction} from 'react'
import {ArrowDown, ChevronRight, EyeOff, Maximize2, Minimize2, Search, X} from 'lucide-react'
import {authenticate, formatTime, sendMessage, type Soul} from '../shared/client'
import {Pixel} from '../app/Pixels'
import {SunsetPortrait} from '../room/illustrated/Sunset'
import type {PanelPage} from '../panels/CompanionPanel'

type Conversation=Soul['messages']
interface Props {
  s: Soul
  page: PanelPage|null
  open: (page:PanelPage|null)=>void
  field: RefObject<HTMLTextAreaElement|null>
  draft: string
  setDraft: Dispatch<SetStateAction<string>>
  quiet: boolean
  setQuiet: (quiet:boolean)=>void
  three: boolean
  warning: string
  warn: (error:string)=>void
}

// Keep a long conversation out of the draft and activity render paths.
const Lines=memo(function Lines({name,messages}:{name:string;messages:Conversation}){
  return messages.map(({fromAgent,text,timestamp},i)=>
    <div key={timestamp+'-'+i} className={fromAgent?'pc-line':'pc-line pc-out'}>
      <div className="pc-bubble" dir="auto">
        <span className="pc-sr">{fromAgent?name:'You'}: </span><bdi>{text}</bdi>
        <time dateTime={timestamp} title={timestamp}>{formatTime(timestamp)}</time>
      </div>
    </div>)
})

export function Messenger({s,page,open,field,draft,setDraft,quiet,setQuiet,three,warning,warn}:Props) {
  const {name,messages,expression,room,work,pending}=s
  const [expanded,expand]=useState(false)
  const [above,setAbove]=useState(false)
  const [unread,setUnread]=useState(false)
  const [dismissed,dismiss]=useState(false)
  const transcript=useRef<HTMLDivElement>(null)
  const follow=useRef(true)
  const sending=useRef(false)
  const hideButton=useRef<HTMLButtonElement>(null)
  const restoreButton=useRef<HTMLButtonElement>(null)
  const latest=messages.at(-1)
  const online=s.status==='online'
  const state=s.status==='starting'?'Connecting…':!online?'Offline':work==='conversation'?'In conversation':work==='thinking'?'Thinking':
    !room?'Room unavailable':!room.enabled?'Room off':room.paused?'Paused':s.activity
  const error=warning||(!dismissed&&s.error)
  const canSend=online&&!pending&&!!draft.trim()

  function jump() {
    const el=transcript.current!
    follow.current=true
    el.scrollTop=el.scrollHeight
    el.dataset.start=String(el.scrollTop<5)
    setAbove(false)
    setUnread(false)
  }
  function track() {
    const el=transcript.current!
    const stuck=el.scrollHeight-el.scrollTop-el.clientHeight<24
    follow.current=stuck
    el.dataset.start=String(el.scrollTop<5)
    setAbove(!stuck)
    if(stuck)setUnread(false)
  }
  useLayoutEffect(()=>{
    const observer=new ResizeObserver(()=>{if(follow.current)jump()})
    observer.observe(transcript.current!)
    observer.observe(transcript.current!.firstElementChild!)
    return ()=>observer.disconnect()
  },[])
  useLayoutEffect(()=>{
    if(follow.current||!latest?.fromAgent||pending)jump()
    else setUnread(true)
  },[latest?.timestamp,latest?.text,messages.length,pending?.text])
  useLayoutEffect(()=>{expand(false)},[three])
  useLayoutEffect(()=>{if(page)expand(false)},[page])
  useLayoutEffect(()=>{dismiss(false)},[s.error])
  useLayoutEffect(()=>{
    const el=field.current!
    const fit=()=>{
      el.style.height='auto'
      el.style.height=el.scrollHeight+'px'
    }
    fit()
    let width=el.clientWidth
    const observer=new ResizeObserver(()=>{
      if(width===el.clientWidth)return
      width=el.clientWidth
      fit()
    })
    observer.observe(el)
    return ()=>observer.disconnect()
  },[draft,quiet,field])
  async function submit() {
    if(!canSend||sending.current)return
    sending.current=true
    warn('')
    try {
      await sendMessage(draft.trim())
      setDraft(current=>current===draft?'':current)
      if(document.hasFocus())field.current?.focus()
    } catch(e){warn(String(e))}
    finally{sending.current=false}
  }
  function toggle() {
    setQuiet(!quiet)
    const target=quiet?hideButton:restoreButton
    requestAnimationFrame(()=>target.current?.focus({preventScroll:true}))
  }
  const sizeLabel=expanded?'Restore chat size':'Expand chat'
  return <>
    <section className="pc-window" id="pocket-chat" aria-label={'Conversation with '+name} data-wide={expanded} inert={quiet}
      onKeyDown={event=>{
        if(event.key==='Escape'&&expanded&&!event.nativeEvent.isComposing)expand(false)
      }}>
      <header className="pc-top">
        <button className="pc-person" title="Companion profile" aria-label={'Open '+name+'’s profile'}
          onClick={()=>open(page==='profile'?null:'profile')} aria-expanded={page==='profile'}>
          <div className="arc-avatar"><SunsetPortrait/></div>
          <div className="pc-contact">
            <div><strong>{name}</strong><ChevronRight size={17}/></div>
            <div className="pc-status" title={[state,expression].filter(Boolean).join(' · ')}>
              <i data-paused={!online||room?.paused} title={online?'Connected':'Offline'}/>{state}{expression&&<span> · {expression}</span>}
            </div>
          </div>
        </button>
        <div className="pc-tools">
          <button aria-label="Search messages" title="Search messages" data-tool="history"
            onClick={()=>open(page==='history'?null:'history')} aria-expanded={page==='history'}><Search size={20}/></button>
          <button aria-label={sizeLabel} title={sizeLabel} aria-expanded={expanded} onClick={()=>{if(page)open(null);expand(!expanded)}}>
            {expanded?<Minimize2 size={19}/>:<Maximize2 size={19}/>}
          </button>
          <button ref={hideButton} aria-label="Hide interface" title="Hide interface" onClick={toggle}><EyeOff size={20}/></button>
        </div>
      </header>
      <div className="pc-chats">
        <div className="pc-log" role="log" aria-label="Messages" ref={transcript} tabIndex={0} onScroll={track}>
          <div className="pc-stream">
            {!messages.length&&!pending&&<div className="pc-empty">
              <Pixel icon="chat" size={34}/>
              <strong>{online?'Say hello to '+name:'Waiting for a connection'}</strong>
              {online&&<span>Your conversation will appear here.</span>}
            </div>}
            <Lines name={name} messages={messages}/>
            {pending&&<>
              <div className="pc-line pc-out"><div className="pc-bubble" dir="auto">{pending.text}</div></div>
              <div className="pc-line"><div className="pc-bubble pc-typing">
                <i/><i/><i/><small>{pending.status}</small>
              </div></div>
            </>}
          </div>
        </div>
        {above&&<button className="arc-key pc-jump" onClick={jump}><ArrowDown size={16}/>{unread?'New message':'Latest'}</button>}
      </div>
      <div className="arc-composer">
        {(s.status==='offline'||error)&&<div role="alert" className="pc-warning">
          <span>{error||'Connection lost. Reconnect to send messages.'}</span>
          {!online?<button onClick={()=>void authenticate('retry').catch(e=>warn(String(e)))}>Retry</button>:
            <button aria-label="Dismiss error" onClick={()=>{warn('');dismiss(true)}}><X size={17}/></button>}
        </div>}
        <div className="arc-input">
          <textarea ref={field} rows={1} maxLength={4000} aria-label="Message" placeholder={'Message '+name+'…'} value={draft}
            onChange={e=>setDraft(e.target.value)}
            onKeyDown={e=>{
              if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.keyCode!==229){
                e.preventDefault()
                if(!e.repeat)void submit()
              }
            }}/>
        </div>
        <button className="arc-key arc-submit" disabled={!canSend} onClick={submit} aria-label="Send">
          <span>Send</span><Pixel icon="send" size={21}/>
        </button>
      </div>
    </section>
    {quiet&&<button className="arc-key pc-restore" ref={restoreButton} aria-label="Show chat" aria-controls="pocket-chat" onClick={toggle}>
      <Pixel icon="chat" size={23}/> Show chat
    </button>}
  </>
}
