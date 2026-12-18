import {lazy, Suspense} from 'react'
import {createRoot} from 'react-dom/client'
import {getCurrentWindow} from '@tauri-apps/api/window'
import {useDesktop} from './shared/useDesktop'
import '@fontsource-variable/dm-sans'
import '@fontsource/pixelify-sans/latin-600.css'
import './main.css'

const floating = getCurrentWindow().label === 'companion'
const Pocket = lazy(()=>import('./app/Pocket'))
const Welcome = lazy(()=>import('./app/Welcome'))
const Moonrise = lazy(()=>import('./companion/Moonrise'))
if (!floating) document.body.style.backgroundColor = '#291931'

function App(){
  const {soul:s,win,failure} = useDesktop()
  if (failure && !floating) return <main className="ss-loading" role="alert">
    <p>Couldn’t connect to the desktop session.</p>
    <button onClick={()=>location.reload()}>Try again</button>
  </main>
  if (!s || !win || s.status==='starting') return floating ? null : <main className="ss-loading" role="status"><img src="/kasama.svg" width={52} height={52} alt=""/>Connecting…</main>
  const {prefs,visible,target}=win
  if (!s.user) return floating ? null : <Welcome s={s} visible={visible}/>
  // A different conversation must not inherit a draft, preview or reaction.
  const key=JSON.stringify([s.user.id,s.agent?.id || s.name])
  if (floating) return <Moonrise key={key} s={s} prefs={prefs} visible={visible}/>
  return <Pocket key={key} s={s} prefs={prefs} visible={visible} target={target}/>
}

createRoot(document.getElementById('root')!).render(<Suspense fallback={null}><App/></Suspense>)
