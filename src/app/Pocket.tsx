import {lazy, Suspense, useLayoutEffect, useRef, useState} from 'react'
import {PictureInPicture2, Settings} from 'lucide-react'
import {updatePrefs, type Page, type Preferences, type Soul} from '../shared/client'
import './arcade.css'
import './pocket.css'
import {Pixel} from './Pixels'
import {Messenger} from '../chat/Messenger'
import {CompanionPanel, type PanelPage} from '../panels/CompanionPanel'
import {Bedroom} from '../room/illustrated/Bedroom'

const Studio=lazy(()=>import('../room/three/Studio'))

interface PocketProps {
  s: Soul
  prefs: Preferences
  visible: boolean
  target: {page:Page;seq:number}|null
}

export default function Pocket({s,prefs,visible,target}:PocketProps) {
  const [quiet,setQuiet]=useState(false)
  const [dock,setDock]=useState<PanelPage|null>(null)
  const [fullPanel,setFullPanel]=useState(false)
  const [draft,setDraft]=useState('')
  const [warning,warn]=useState('')
  const main=useRef<HTMLElement>(null)
  const field=useRef<HTMLTextAreaElement>(null)

  function change(patch:Partial<Preferences>) {
    warn('')
    void updatePrefs(patch).catch(e=>warn(String(e)))
  }
  function open(page:PanelPage|null) {
    setQuiet(false)
    setFullPanel(false)
    setDock(page)
  }
  function openRoomSettings() {
    open('settings')
    requestAnimationFrame(()=>main.current?.querySelector<HTMLSelectElement>('#room-style')?.focus())
  }
  function closePanel() {
    const trigger=main.current?.querySelector<HTMLButtonElement>('[data-tool="'+dock+'"]')
    open(null)
    trigger?.focus({preventScroll:true})
  }
  function toolProps(page:PanelPage) {
    return {
      'data-tool':page, 'aria-expanded':dock===page,
      'aria-controls':dock?'pc-tools-panel':undefined,
      onClick:()=>open(dock===page?null:page)
    }
  }
  function suggest(text:string) {
    open(null)
    setDraft(old=>[old.trim(),text].filter(Boolean).join(' ').slice(0,4000))
    requestAnimationFrame(()=>field.current?.focus())
  }
  useLayoutEffect(()=>{
    if(!target)return
    const {page}=target
    if(page==='room')open(null)
    else if(page==='chat') {
      open(null)
      requestAnimationFrame(()=>field.current?.focus())
    } else open(page)
  },[target?.seq])

  const popLabel=prefs.companion?'Hide desktop companion':'Show desktop companion'
  return <main ref={main} data-dock={dock} data-full-panel={fullPanel}
    className="arcade pocket" data-study="pocket" data-edition="arcade"
    data-quiet={quiet} data-freeze={s.still||!visible}
    onKeyDown={e=>{
      if(e.key!=='Escape'||e.defaultPrevented||e.nativeEvent.isComposing)return
      if(quiet)setQuiet(false)
      else if(dock&&!(e.target as HTMLElement).closest('.arc-mind,.arc-note'))closePanel()
    }}>
    {prefs.three?
      <Suspense fallback={<div className="pc-preparing" role="status">Opening the room…</div>}>
        <Studio s={s} prefs={prefs} visible={visible} quiet={quiet} openSettings={openRoomSettings}/>
      </Suspense>:
      <Bedroom s={s} visible={visible} quiet={quiet} composing={!!draft.trim()} profile={dock==='profile'}
        suggest={suggest} explore={()=>setQuiet(true)} open={open}/>}
    <header className="arc-hud" inert={quiet}>
      <h1 className="arc-logo"><Pixel icon="heart" size={41}/><span>Kasama</span></h1>
      <nav aria-label="Pocket Chat">
        <button className="arc-key pc-profile" aria-label="Profile" title="Profile" {...toolProps('profile')}>
          <Pixel icon="heart"/><span>Profile</span>
        </button>
        <button className="arc-key" aria-label="Journal" title="Journal" {...toolProps('journal')}>
          <Pixel icon="journal"/><span>Journal</span>
        </button>
        <button className="arc-key" aria-label="Library" title="Library" {...toolProps('library')}>
          <Pixel icon="library"/><span>Library</span>
        </button>
        <button className="arc-key arc-gear" aria-label="Settings" title="Settings" {...toolProps('settings')}><Settings size={22}/></button>
        <button className="arc-key arc-more" aria-pressed={prefs.companion} aria-label={popLabel} title={popLabel}
          onClick={()=>change({companion:!prefs.companion})}><PictureInPicture2 size={21}/><span>Companion</span></button>
      </nav>
    </header>
    <div className="pc-pair">
      <CompanionPanel page={dock} s={s} prefs={prefs} quiet={quiet} close={closePanel}
        expanded={fullPanel} expand={setFullPanel} change={change}/>
      <Messenger s={s} page={dock} open={open} field={field} draft={draft} setDraft={setDraft}
        three={prefs.three} quiet={quiet} setQuiet={setQuiet} warning={warning} warn={warn}/>
    </div>
  </main>
}
