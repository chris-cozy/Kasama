import {useState, type FormEvent} from 'react'
import {ArrowRight, ChevronLeft, RefreshCw} from 'lucide-react'
import {authenticate, type Soul} from '../shared/client'
import {Pixel} from './Pixels'
import {Sunset} from '../room/illustrated/Sunset'
import './welcome.css'

export default function Welcome({s, visible}:{s:Soul; visible:boolean}) {
  const [login,setLogin]=useState(false)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const offline=s.status==='offline'
  async function connect(action:'guest'|'retry'|'login',form?:FormEvent<HTMLFormElement>) {
    form?.preventDefault()
    if(busy)return
    setBusy(true);setError('')
    const fields=form && new FormData(form.currentTarget)
    try{
      await authenticate(action,fields?{email:String(fields.get('email')).trim(),password:String(fields.get('password'))}:undefined)
    }catch(err){setError(String(err))}
    finally {setBusy(false)}
  }
  const message=error || s.error || (s.status==='expired'?'Your session expired. Please sign in again.':'')
  return <main className="welcome" data-edition="arcade">
    <div className="welcome-art" aria-hidden="true">
      <Sunset s={s} composing={false} profile={false} visible={visible}/>
    </div>
    <div className="welcome-brand"><Pixel icon="heart" size={28}/> Kasama</div>
    <section className="welcome-box" aria-busy={busy}>
      <div className="welcome-bar">
        {login&&!offline?<button type="button" onClick={()=>{setLogin(false);setError('')}} aria-label="Back"><ChevronLeft/></button>:<Pixel icon="heart" size={23}/>}
        <span>{offline?'Connection':'Welcome'}</span><span className="welcome-dots" aria-hidden="true">✦</span>
      </div>
      <div className="welcome-body">
        {offline?<><h1>Room offline</h1><p>Check that the local API is running and its HTTPS certificate is trusted.</p></>:
        login?<><h1>Welcome back</h1>
          <form id="sign-in" onSubmit={e=>void connect('login',e)}>
            <label>Email<input type="email" name="email" autoComplete="email" autoFocus required/></label>
            <label>Password<input name="password" type="password" minLength={8} maxLength={128} autoComplete="current-password" required/></label>
          </form></>:<><h1>Come on in</h1><p>Sign in to pick up your conversation, or start a new one as a guest.</p></>}
        {message && <p className="welcome-error" role="alert">{message}</p>}
        {offline?<button className="welcome-key" disabled={busy} onClick={()=>connect('retry')}><RefreshCw size={19}/> Retry connection</button>:
          login?<button className="welcome-key" disabled={busy} form="sign-in" type="submit">Sign in <ArrowRight size={20}/></button>:
          <><button className="welcome-key" disabled={busy} onClick={()=>{setLogin(true);setError('')}}>Sign in <ArrowRight size={20}/></button>
          <button className="welcome-key guest" disabled={busy} onClick={()=>connect('guest')}>Continue as guest</button></>}
      </div>
    </section>
  </main>
}
