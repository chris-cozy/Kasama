import {useLayoutEffect, useRef, useState} from 'react'
import {LogOut, Maximize2, Minimize2, Search, Settings, X} from 'lucide-react'
import {authenticate, formatTime, type Preferences, type Soul} from '../shared/client'
import {Pixel} from '../app/Pixels'
import {SunsetPortrait} from '../room/illustrated/Sunset'
import {Reading} from './Reading'
import './panels.css'
import './companion.css'

const pages={
  profile:['Companion profile','heart'],
  journal:['Journal','journal'],
  library:['Library','library'],
  settings:['Settings',null],
  history:['Conversation history','chat'],
} as const

export type PanelPage=keyof typeof pages
type Options={s:Soul;prefs:Preferences;change:(patch:Partial<Preferences>)=>void}
interface Props extends Options {
  page:PanelPage|null
  quiet:boolean
  close:()=>void
  expanded:boolean
  expand:(full:boolean)=>void
}

export function CompanionPanel({s,prefs,page,quiet,close,expanded,expand,change}:Props) {
  const body=useRef<HTMLDivElement>(null)
  useLayoutEffect(()=>{
    if(!page)return
    const active=body.current!.querySelector<HTMLElement>('[data-page="'+page+'"]')!
    active.scrollTop=0
    if(page==='history')active.querySelector('input')?.focus({preventScroll:true})
    else if(document.activeElement===document.body)active.focus({preventScroll:true})
  },[page])

  if(!page)return null
  const [title,icon]=pages[page]
  return <aside id="pc-tools-panel" aria-labelledby="pc-heading" className="pc-window pc-side" inert={quiet}>
    <header className="pc-top">
      <div className="pc-badge">{icon?<Pixel icon={icon} size={28}/>:<Settings size={25}/>}</div>
      <h2 id="pc-heading" aria-live="polite">{title}</h2>
      <div className="pc-tools">
        <button className="pc-enlarge" aria-label={expanded?'Restore split view':'Expand panel'} onClick={()=>expand(!expanded)}>
          {expanded?<Minimize2 size={18}/>:<Maximize2 size={18}/>}
        </button>
        <button aria-label="Close panel" title="Close panel" onClick={close}><X size={21}/></button>
      </div>
    </header>
    <div className="pc-pages" ref={body}>
      <div data-page={page} tabIndex={0} className="ss-section">
        {page==='profile'&&<Profile s={s}/>}
        {page==='settings'&&<Options s={s} prefs={prefs} change={change}/>}
        {page==='history'&&<History s={s}/>}
        {(page==='journal'||page==='library')&&<Reading s={s} journal={page==='journal'}/>}
      </div>
    </div>
  </aside>
}

function Profile({s}:{s:Soul}){
  const [emotions,choose]=useState(false)
  const personality=s.agent?.personality
  const mbti=personality?.['myers-briggs']||personality?.myersBriggs||personality?.mbti
  const matrix=emotions?s.agent?.emotional_status?.emotions:personality?.personality_matrix
  const description=emotions?s.agent?.emotional_status?.reason:personality?.description
  return <>
    <div className="ss-person">
      <SunsetPortrait className="ss-face"/>
      <div>
        <h3>{s.name}</h3>
        <p>{s.status==='online'?s.room?.paused?'Paused':s.activity:'Offline'}{s.expression&&' · '+s.expression}</p>
        {mbti&&<small>{mbti}</small>}
      </div>
    </div>
    <section className="pc-identity">
      <h4>Self-perception</h4>
      <p>{s.agent?.identity?.trim()||'No description available.'}</p>
    </section>
    {s.thought?.thought&&<div className="pc-thought"><strong>Latest thought</strong><p>{s.thought.thought}</p></div>}
    <div className="ss-filters">
      <button aria-pressed={!emotions} onClick={()=>choose(false)}>Personality</button>
      <button aria-pressed={emotions} onClick={()=>choose(true)}>Emotions</button>
    </div>
    {description&&<p className="pc-description">{description}</p>}
    <div className="ss-traits">
      {matrix&&Object.keys(matrix).length?Object.entries(matrix).map(([label,trait])=>{
        const {min=0,max=100,value,description}=typeof trait==='number'?{value:trait}:trait
        const percent=Math.min(100,Math.max(0,100*(value-min)/(max-min||1)))
        return <div key={label} title={description}>
          <span>{label.replaceAll('_',' ')}</span>
          <div><i style={{width:percent+'%'}}/></div>
          {Math.round(value)}
        </div>
      }):<small>No measurements yet.</small>}
    </div>
  </>
}

function History({s}:{s:Soul}) {
  const [search,change]=useState('')
  const query=search.trim().toLocaleLowerCase()
  const results=s.messages.filter(m=>m.text.toLocaleLowerCase().includes(query)).reverse()
  return <>
    <label className="ss-query"><Search size={19}/>
      <input type="search" placeholder="Find a message" aria-label="Find a message" value={search} onChange={e=>change(e.target.value)}/>
    </label>
    <small role="status">{results.length===1?'1 message':results.length+' messages'} · Newest first</small>
    {results.map(({timestamp,fromAgent,text},index)=><article key={timestamp+'-'+index}>
      <small>{fromAgent?s.name:'You'} · {timestamp.slice(0,10)} · {formatTime(timestamp)}</small>
      <p dir="auto">{text}</p>
    </article>)}
  </>
}

function Options({s,prefs,change}:Options){
  const [busy,setBusy]=useState(false)
  const [error,warn]=useState('')
  const [confirm,setConfirm]=useState(false)
  const [claim,setClaim]=useState(false)
  const guest=s.user?.guest
  const [notices,showNotices]=useState('')
  const claimField=useRef<HTMLInputElement>(null)
  const confirmButton=useRef<HTMLButtonElement>(null)
  useLayoutEffect(()=>{
    if(claim){
      claimField.current?.focus()
      claimField.current?.form?.scrollIntoView({block:'nearest'})
    }
    if(confirm)confirmButton.current?.focus()
  },[claim,confirm])
  async function submit(fields?:FormData){
    if(busy)return
    warn('')
    setBusy(true)
    try{
      if(fields) await authenticate('claim',{
        username:String(fields.get('username')).trim(),
        email:String(fields.get('email')).trim(),
        password:String(fields.get('password')),
      })
      else await authenticate('logout')
    } catch(e){warn(String(e))}
    finally{setBusy(false)}
  }
  function toggle(key:keyof Preferences,label:string){
    return <label className="ss-reduce">
      <input type="checkbox" checked={prefs[key]} onChange={e=>change({[key]:e.target.checked})}/>
      {label}
    </label>
  }
  return <>
    <h3>Desktop</h3>
    {toggle('companion','Show desktop companion')}
    <small>Tap to tease, stroke the hair to pet, or drag to move.</small>
    {toggle('previews','Show reply text on the desktop')}
    {toggle('reduce','Reduce motion')}
    {s.still&&!prefs.reduce&&<small>Reduced motion is on in Windows.</small>}
    <article>
      <h3>Room</h3>
      <label className="pc-room-option">Room style
        <select id="room-style" value={prefs.three?'three':'illustrated'}
          onChange={e=>change({three:e.target.value==='three'})}>
          <option value="three">3D</option>
          <option value="illustrated">Illustrated 2D</option>
        </select>
      </label>
      {prefs.three&&<label className="pc-room-option">Camera perspective
        <select value={prefs.monitor?'monitor':'isometric'}
          onChange={e=>change({monitor:e.target.value==='monitor'})}>
          <option value="monitor">Monitor</option>
          <option value="isometric">Isometric</option>
        </select>
      </label>}
      {prefs.three&&prefs.monitor&&<small>Drag the room to look around. Double-click to face forward again.</small>}
    </article>
    <article>
      <h3>Account</h3>
      <p>{guest?'Guest':s.user?.username} · {s.status==='online'?'Connected':'Offline'}</p>
      {guest&&<>
        <p>Register to keep access to your conversation after signing out.</p>
        <button className="ss-alt pc-register" disabled={busy} onClick={()=>{setClaim(!claim);setConfirm(false);warn('')}}>
          {claim?'Cancel registration':'Register this account'}
        </button>
        {claim&&<form className="ss-form" onSubmit={e=>{e.preventDefault();void submit(new FormData(e.currentTarget))}}>
          <label>Username<input ref={claimField} name="username" required autoComplete="username" minLength={3} maxLength={32}
            pattern="[a-zA-Z0-9_][a-zA-Z0-9_.\-]*" title="Start with a letter, digit, or underscore. Dots and hyphens are allowed after the first character."/></label>
          <label>Email<input name="email" required type="email" autoComplete="email"/></label>
          <label>Password<input name="password" required type="password" autoComplete="new-password" minLength={8} maxLength={128}/></label>
          <button className="ss-primary" disabled={busy||s.status!=='online'||!!s.pending}>Create account</button>
        </form>}
      </>}
      {error&&<p role="alert">{error}</p>}
      {confirm?<div className="pc-thought">
        <strong>Sign out of both windows?</strong>
        {guest&&<p>This guest account cannot be recovered after signing out.</p>}
        <div className="ss-row">
          <button className="ss-alt" ref={confirmButton} disabled={busy} onClick={()=>setConfirm(false)}>Cancel</button>
          <button className="ss-primary" disabled={busy} onClick={()=>void submit()}>Sign out</button>
        </div>
      </div>:<button className="ss-link" disabled={busy} onClick={()=>{setConfirm(true);setClaim(false);warn('')}}>
        <LogOut size={17}/>Sign out
      </button>}
    </article>
    <details className="ss-notices" onToggle={async e=>{
      if (!e.currentTarget.open || notices) return
      try {
        const files=await Promise.all(['/NOTICE.txt','/NATIVE-NOTICES.txt'].map(async path=>{
          const result=await fetch(path)
          if(!result.ok)throw new Error()
          return result.text()
        }))
        showNotices(files.join('\n\n'))
      } catch { showNotices('Unable to load the bundled notices.') }
    }}>
      <summary>Third-party notices</summary>
      <pre tabIndex={0}>{notices||'Loading…'}</pre>
    </details>
  </>
}
