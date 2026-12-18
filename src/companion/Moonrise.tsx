import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {useDrag} from './useDrag'
import {Starlight} from './Starlight'
import {StarlightArt} from './StarlightArt'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { ArrowUp, BookHeart, Box, Ellipsis, Library, MessageCircle, Minus, Search, Settings, UserRound, X } from 'lucide-react'
import { formatTime, openMain, sendMessage, updatePrefs, type Preferences, type Soul } from '../shared/client'
import './moonrise.css'

const tools = [
  ['profile', 'Profile', UserRound], ['journal', 'Journal', BookHeart],
  ['library', 'Library', Library], ['room', 'Room', Box], ['settings', 'Settings', Settings],
] as const

function Speech({text,still,open}:{text:string,still:boolean,open:()=>void}){
  const fill=useRef<HTMLElement>(null),previous=useRef<{width:number,height:number}|null>(null)
  useLayoutEffect(()=>{
    const node=fill.current
    if(!node)return
    const width=node.offsetWidth,height=node.offsetHeight
    const from=previous.current
    previous.current={width,height}
    if(still||!from||!width||!height)return
    const transition=node.animate([
      {scale:from.width/width+' '+from.height/height},{scale:'1 1'}
    ],{duration:235,easing:'cubic-bezier(.22,.75,.24,1)'})
    return ()=>transition.cancel()
  },[text,still])
  return <div className="mr-bubble">
    <button className="mr-speech" aria-live="polite" title="Open conversation" onClick={open}>
      <i ref={fill} aria-hidden="true"/>
      <span key={text}>{text}</span>
    </button>
  </div>
}

// Keep the exiting panel painted but remove it from keyboard and pointer navigation.
function usePanel(open:boolean,still:boolean){
  const [mounted,setMounted]=useState(open)
  useEffect(()=>{
    if(open||still){setMounted(open);return}
    const timer=setTimeout(()=>setMounted(false),160)
    return ()=>clearTimeout(timer)
  },[open,still])
  return open||(!still&&mounted)
}

const Transcript = memo(function Transcript({messages}:{messages:Soul['messages']}) {
  return messages.map((m,i)=><article key={m.timestamp+'-'+i} data-role={m.fromAgent?'agent':'user'}>
    <p dir="auto">{m.text}</p>
    <time dateTime={m.timestamp}>{formatTime(m.timestamp)}</time>
  </article>)
})

function Chat({s, status, open, close}: {s:Soul, status:string, open:boolean, close:()=>void}) {
  const {moved,handlers} = useDrag()
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const log = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const follow = useRef(true)
  const latest = s.messages.at(-1)
  useLayoutEffect(() => {
    const el = log.current
    if (!open || !el) return
    let width = el.clientWidth, height = el.clientHeight
    function onScroll() {
      // Reflow can dispatch scroll before ResizeObserver. Keep the pre-resize intent.
      if (!el || width !== el.clientWidth || height !== el.clientHeight) return
      follow.current = el.scrollHeight - el.scrollTop - height < 28
    }
    const observer = new ResizeObserver(() => {
      width = el.clientWidth
      height = el.clientHeight
      if (follow.current) el.scrollTop = el.scrollHeight
    })
    observer.observe(el)
    el.addEventListener('scroll', onScroll)
    return () => {
      observer.disconnect()
      el.removeEventListener('scroll', onScroll)
    }
  }, [open])
  const blocked = !draft.trim() || !!s.pending || sending || s.status!=='online'
  useLayoutEffect(() => {
    if (open) {
      follow.current = true
      input.current?.focus({preventScroll:true})
    }
  }, [open])
  useLayoutEffect(() => {
    if (open && follow.current && log.current) log.current.scrollTop = log.current.scrollHeight
  }, [open, latest?.timestamp, latest?.text, s.pending?.status, error])

  async function send() {
    if (blocked) return
    follow.current = true
    setError('')
    setSending(true)
    try {
      await sendMessage(draft.trim())
      setDraft(previous => previous === draft ? '' : previous)
    } catch (reason) {
      setError(String(reason))
    } finally {
      setSending(false)
    }
  }

  return <section inert={!open} className="mr-chat mr-glass" aria-label="Conversation">
    <header {...handlers}>
      <button className="mr-person" data-drag-handle title="Open profile · Drag to move" aria-description={s.expression||undefined}
        onClick={e=>{if(!e.detail||!moved.current)openMain('profile')}}>
        <span><StarlightArt s={s} icon/></span>
        <div><strong>{s.name}</strong><small>{status}</small></div>
      </button>
      <button title="Search messages" aria-label="Search messages" onClick={()=>openMain('history')}><Search/></button>
      <button title="Close chat" aria-label="Close chat" onClick={close}><Minus/></button>
    </header>
    <div ref={log} role="log" className="mr-log">
      {!latest && !s.pending && <span className="mr-empty">Start a conversation with {s.name}</span>}
      <Transcript messages={s.messages}/>
      {s.pending && <article data-role="user" data-pending>
        <p dir="auto">{s.pending.text}</p>
        <time>{s.pending.status}</time>
      </article>}
    </div>
    {(error||s.error) && <div role="alert" className="mr-error">{error||s.error}</div>}
    <form onSubmit={e=>{e.preventDefault();void send()}}>
      <input ref={input} aria-label="Message" value={draft} placeholder={'Message '+s.name+'…'}
        maxLength={4000} onChange={e=>{setDraft(e.target.value);setError('')}}/>
      <button disabled={blocked} aria-label="Send message"><ArrowUp size={20}/></button>
    </form>
  </section>
}

function hide() { void updatePrefs({companion:false}) }

export default function Moonrise({s, prefs, visible}: {s:Soul,prefs:Preferences,visible:boolean}) {
  const [chat,talk] = useState(false), [menu,more] = useState(false)
  const [reacted,react] = useState(false)
  const [unread,markUnread] = useState(false), [preview,showPreview] = useState('')
  const previous = useRef(s.replySeq)
  const moreButton = useRef<HTMLButtonElement>(null),chatButton = useRef<HTMLButtonElement>(null)
  const showMenu = usePanel(menu,s.still), showChat = usePanel(chat,s.still)
  const latest = s.messages.at(-1)

  function closeChat() { talk(false);requestAnimationFrame(()=>chatButton.current?.focus({preventScroll:true})) }
  function closeMenu() { more(false);moreButton.current?.focus({preventScroll:true}) }
  function enterChat() { talk(true);more(false);markUnread(false);showPreview('') }
  useEffect(() => {
    if (!visible) { talk(false);more(false);showPreview('');react(false);markUnread(false) }
    if (!prefs.previews) showPreview('')
  },[visible,prefs.previews])
  useEffect(() => {
    function onKey(e:KeyboardEvent) {
      if (e.key!=='Escape' || e.isComposing) return
      if (menu) closeMenu()
      else if (chat) closeChat()
      else hide()
    }
    window.addEventListener('keydown',onKey)
    return ()=>window.removeEventListener('keydown',onKey)
  },[menu,chat])
  useEffect(() => {
    const old = previous.current
    previous.current = s.replySeq
    if (s.replySeq<=old || !visible) return
    react(true)
    if (chat) return
    markUnread(true)
    if (prefs.previews && latest?.fromAgent) showPreview(latest.text.slice(0,140))
  },[s.replySeq,latest?.fromAgent,latest?.text,visible,chat,prefs.previews])
  useEffect(() => {
    if (!reacted) return
    const timer=setTimeout(()=>react(false),2100)
    return ()=>clearTimeout(timer)
  },[reacted,s.replySeq])
  useEffect(() => {
    if (!preview) return
    const timer=setTimeout(()=>showPreview(''),7500)
    return ()=>clearTimeout(timer)
  },[preview,s.replySeq])
  const online = s.status==='online'
  const status = !online ? 'Offline' : s.work==='conversation' ? 'Chatting' : s.work==='thinking' ? 'Thinking' :
    !s.room ? 'Room unavailable' : !s.room.enabled ? 'Room off' : s.room.paused ? 'Paused' : s.activity
  const speech = (prefs.previews && preview) || (unread ? 'New reply' : s.pending ? s.pending.status : 'Chat with '+s.name)

  return <main className="mr mr-mini" data-still={s.still} onPointerDown={e=>{
    if (!(e.target as Element).closest('.mr-more, .mr-options')) more(false)
  }}>
    <div className="mr-area">
      <div className="mr-friend" inert={chat}>
        <Speech text={speech} still={s.still} open={enterChat}/>
        <Starlight key={s.agent?.id} s={s} speaking={reacted} visible={visible&&!chat}/>
        <div className="mr-name mr-glass" data-offline={!online}>
          <button onClick={()=>openMain('profile')} title={s.name+(s.expression?' · '+s.expression:'')} aria-label="Profile">
            <i/><b>{s.name}</b><small aria-live="polite">{status}</small>
          </button>
          <button ref={chatButton} data-unread={unread} title="Chat" aria-label={unread?'Chat, new reply':'Chat'}
            aria-expanded={chat} onClick={enterChat}><MessageCircle/></button>
          <button ref={moreButton} className="mr-options" title="More" aria-label="More" aria-expanded={menu}
            onClick={()=>more(!menu)}><Ellipsis/></button>
          <button onClick={hide} title="Hide companion" aria-label="Hide companion"><X/></button>
        </div>
        {showMenu && <div className="mr-more mr-glass" inert={!menu}>
          {tools.map(([dest,title,Icon])=>
            <button key={dest} onClick={()=>{closeMenu();openMain(dest)}}><Icon/>{title}</button>)}
        </div>}
      </div>
      {showChat && <Chat s={s} status={status} open={chat} close={closeChat}/>}
    </div>
    <div className="mr-grip" title="Drag to resize" aria-hidden="true" onPointerDown={e=>{
      if (!e.isPrimary || e.button!==0) return
      e.preventDefault()
      void getCurrentWindow().startResizeDragging('SouthEast')
    }}/>
  </main>
}
