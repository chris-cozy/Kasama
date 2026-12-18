import {useEffect, useLayoutEffect, useRef, useState} from 'react'
import {Archive, ArrowLeft, BookOpen, ChevronRight, Pause, Play, Plus, RotateCcw} from 'lucide-react'
import {library, roomControl, type Reflection, type Soul, type Writing} from '../shared/client'

function progress(work:Writing) {
  return work.complete?'Finished':work.cursor+' / '+work.passage_count+' passages'
}

function Entry({note}:{note:Reflection}) {
  return <article>
    <small>Passage {note.passage+1} · {new Date(note.created_at*1000).toLocaleDateString()}</small>
    <p>{note.reflection}</p>
  </article>
}

// Open a single work at a time. No per-book request fan-out on the shelf.
function Detail({work,journal,back,archive}:{
  work:Writing; journal:boolean; back:()=>void; archive?:(work:Writing)=>void
}) {
  const [text,setText]=useState('')
  const [notes,setNotes]=useState<Reflection[]>([])
  const [showNotes,setShowNotes]=useState(journal)
  const [offset,setOffset]=useState(0)
  const [total,setTotal]=useState(0)
  const [loading,setLoading]=useState(true)
  const [error,warn]=useState('')
  const [retry,setRetry]=useState(0)
  useEffect(()=>{
    let active=true
    setLoading(true)
    warn('')
    const load=async()=>{
      const id=work.id
      if(showNotes){
        const page=await library('reflections',{id,offset})
        if(!active)return
        setNotes(old=>offset?[...old.slice(0,offset),...page.reflections]:page.reflections)
        setTotal(page.total)
      } else {
        const response=await library('get',{id})
        if(active)setText(response.text)
      }
    }
    void load().catch(e=>{if(active)warn(String(e))}).finally(()=>{if(active)setLoading(false)})
    return ()=>{active=false}
  },[work.id,work.cursor,showNotes,offset,retry])
  return <>
    <button className="ss-back" onClick={back}><ArrowLeft size={16}/>{journal?'Journal':'All writing'}</button>
    <h3>{work.title}</h3>
    {work.author&&<p>By {work.author}</p>}
    <div className="ss-pagebar">
      <span>{progress(work)}</span>
      {archive&&<button className="ss-alt" onClick={()=>archive(work)}>
        <Archive size={16}/>{work.archived?'Restore':'Archive'}
      </button>}
    </div>
    <div className="ss-filters">
      <button aria-pressed={!showNotes} onClick={()=>setShowNotes(false)}>Writing</button>
      <button aria-pressed={showNotes} onClick={()=>setShowNotes(true)}>Reflections</button>
    </div>
    {showNotes?<>
      {notes.map(note=><Entry key={note.passage} note={note}/>)}
      {!loading&&!error&&(total===0?<p>No reflections yet.</p>:notes.length<total&&
        <button className="ss-alt" onClick={()=>setOffset(notes.length)}>Show more</button>)}
    </>:<p className="pc-writing" dir="auto">{text}</p>}
    {loading&&<p role="status">Loading…</p>}
    {error&&<div role="alert">{error}<button className="ss-alt" onClick={()=>setRetry(retry+1)}>Retry</button></div>}
  </>
}

export function Reading({s,journal}:{s:Soul;journal:boolean}) {
  const top=useRef<HTMLDivElement>(null)
  const [works,setWorks]=useState<Writing[]|null>(null)
  const [reload,setReload]=useState(0)
  const [selected,pick]=useState('')
  const [archived,filter]=useState(false)
  const [adding,add]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,warn]=useState('')
  const {room}=s
  const creator=room?.can_manage&&s.status==='online'
  const latest=room?.latest_reflection
  const [loadError,loadWarning]=useState('')
  useEffect(()=>{
    if(s.status!=='online')return
    let active=true
    loadWarning('')
    void library('list').then(data=>{if(active)setWorks(data.works)})
      .catch(e=>{if(active)loadWarning(String(e))})
    return ()=>{active=false}
  },[s.status,s.agent?.id,latest?.created_at,reload])

  useEffect(()=>{pick('');warn('')},[journal])
  useLayoutEffect(()=>{
    if(top.current?.parentElement)top.current.parentElement.scrollTop=0
  },[selected,adding,journal,error])
  const list=(works||[]).map(w=>room?.work?.id===w.id?{...w,cursor:room.work.cursor,complete:room.work.complete}:w)
  const shown=list.filter(w=>journal?w.cursor>0:w.archived===archived)
  const selectedWork=list.find(w=>w.id===selected)
  const latestTitle=list.find(w=>w.id===latest?.work_id)?.title

  async function manage(action:()=>Promise<void>){
    if(!creator||busy)return
    setBusy(true)
    warn('')
    try{await action()}catch(e){warn(String(e))}
    finally{setBusy(false)}
  }
  function archive(work:Writing){
    void manage(async()=>{
      await library(work.archived?'restore':'archive',{id:work.id})
      setWorks(old=>old?.map(w=>w.id===work.id?{...w,archived:!w.archived}:w)??null)
      pick('')
      setReload(x=>x+1)
    })
  }
  function create(data:FormData){
    void manage(async()=>{
      const title=String(data.get('title')).trim()
      const author=String(data.get('author')).trim()
      const text=String(data.get('text')).trim()
      if(!title||!text)throw new Error('Give the writing a title and some text.')
      const work=await library('add',{writing:{title,author,text}})
      setWorks(old=>[work,...(old||[])])
      add(false)
      filter(false)
      setReload(x=>x+1)
    })
  }
  return <>
    <div ref={top}/>
    {error&&<p role="alert">{error}</p>}
    {selectedWork?
      <Detail key={selectedWork.id} work={selectedWork} journal={journal} back={()=>{pick('');warn('')}}
        archive={!journal&&creator&&!busy?archive:undefined}/>:
    adding&&!journal?<form className="ss-form" onSubmit={event=>{
      event.preventDefault()
      create(new FormData(event.currentTarget))
    }}>
      <button type="button" className="ss-back" onClick={()=>{add(false);warn('')}} disabled={busy}><ArrowLeft size={16}/>All writing</button>
      <h3>New writing</h3>
      <small>Everyone who visits {s.name} can read this work and the reflections. Submitted text cannot be edited.</small>
      <label>Title<input name="title" required maxLength={200}/></label>
      <label>Author (optional)<input name="author" maxLength={200}/></label>
      <label>Writing<textarea name="text" required rows={7} maxLength={100000} placeholder="Paste a story or piece of writing…"/></label>
      <button className="ss-primary" disabled={busy||!creator}>{busy?'Adding…':'Add to library'}</button>
    </form>:<>
      {journal?<>
        <h3>Latest thought</h3>
        <p className="ss-pull">{s.thought?.thought||'No recent thought.'}</p>
        {room?.play?.reflection&&<article><h3>After play</h3><p>{room.play.reflection}</p></article>}
        <h3>Reading reflections</h3>
        {latest&&<div className="pc-thought">{latestTitle&&<strong>{latestTitle}</strong>}<Entry note={latest}/></div>}
      </>:<>
        <div className="pc-thought pc-activity">
          <strong>{s.status!=='online'?'Offline':!room?'Room unavailable':!room.enabled?'Room off':
            room.paused?'Activities paused':s.activity}</strong>
          {room?.work&&<p>{room.work.title} · {progress(room.work)}</p>}
          {room?.error&&<p role="alert">Processing paused after an error. Progress is saved.</p>}
          {room?.enabled&&creator&&<button className="ss-alt" disabled={busy}
            onClick={()=>void manage(()=>roomControl(room.paused?'resume':'pause'))}>
            {room.paused?<Play size={14}/>:<Pause size={14}/>}{room.paused?'Resume':'Pause'}
          </button>}
        </div>
        <div className="ss-pagebar">
          <div className="ss-filters">
            <button aria-pressed={!archived} onClick={()=>filter(false)}>Bookshelf</button>
            <button aria-pressed={archived} onClick={()=>filter(true)}>Archive</button>
          </div>
          {creator&&<button className="ss-primary" onClick={()=>add(true)}><Plus size={16}/>Add writing</button>}
        </div>
      </>}
      {loadError?<div role="alert">{loadError}<button className="ss-alt" onClick={()=>setReload(reload+1)}><RotateCcw size={16}/>Retry</button></div>:
        !works?<p role="status">{s.status==='online'?'Loading…':'Reconnect to browse writing.'}</p>:
        !shown.length&&<p>{journal?'No works with reflections yet.':archived?'No archived works.':'The bookshelf is empty.'}</p>}
      {shown.map(work=><button className="ss-book" key={work.id} onClick={()=>{pick(work.id);warn('')}}>
        <span className="ss-cover"><BookOpen size={23}/></span>
        <span><strong>{work.title}</strong>{work.author&&<small>{work.author}</small>}<span>{progress(work)}</span></span>
        <ChevronRight size={16}/>
      </button>)}
    </>}
  </>
}
