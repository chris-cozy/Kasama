const {sin,cos,PI}=Math
const side=36
// Project each panel's own axes so the controls turn with the cube.
function facesAt(yaw:number,pitch:number){
  const s=sin(pitch),c=cos(pitch)
  const faces=[0,1,2,3].map(i=>{
    const angle=yaw+i*PI/2,x=sin(angle),z=cos(angle)
    return z>0 ? 'matrix('+[z,-s*x,0,c,side*x,side*s*z]+')' : null
  })
  faces.push('matrix('+[cos(yaw),-s*sin(yaw),sin(yaw),s*cos(yaw),0,-side*c]+')')
  return faces
}
const start=facesAt(-PI/4,.49)

function Cube(){
  const controls=[
    <g>{[-16,0,16].map(n=><g key={n} transform={'translate('+n+' '+(-n)+')'}>
      <circle cy="2" r="11" fill="#37182d"/>
      <g data-button=""><circle r="9" fill={n?'#ffbd6e':'#fa7781'}/><path d="M-6-2Q-5-6 0-6" stroke="#ffe7a1"/></g>
    </g>)}</g>,
    <g><rect x="-15" y="-25" width="30" height="50" rx="9" fill="#1c1026"/>
      <g className="desk-switch">
        <rect x="-13" y="-23" width="26" height="24" rx="7" fill="#ffae54"/>
        <path d="M-10-16Q-10-20-6-20H7" stroke="#ffe9ad"/>
        <path d="M-6-9H6" stroke="#a4494e"/>
      </g>
    </g>,
    <g><circle r="23" fill="#35152e"/><circle r="17" fill="#ef7280"/><circle r="9" fill="#ffbc70"/></g>,
    <path fill="#ffbf65" d="M-3-23a23 23 0 1 0 26 26A20 20 0 0 1-3-23Z"/>,
    <g><circle r="24" fill="#391932"/><circle r="19" fill="#ffad50"/>
      <path stroke="#fff3b7" fill="none" d="M-16-3Q-13-15 0-16"/>
      <path className="desk-dial" d="M0-4V-19" strokeWidth="5"/>
    </g>
  ]
  return <g className="desk-cube" stroke="#28152a" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
    {controls.map((control,i)=><g key={i} data-face="" transform={start[i]??undefined} display={start[i]?'inline':'none'}>
      <rect x="-36" y="-36" width="72" height="72" rx="3" fill={i===4?'#b96076':'url(#cube-ink)'}/>
      <path d="M-33 30V-33H33" fill="none" stroke="#ffbd7c" strokeWidth="2"/>
      {control}
    </g>)}
  </g>
}

export function DeskProps({activity}:{activity:string}){
  if(activity==='Resting') return null
  const play=activity==='Playing'
  return <g aria-hidden="true" pointerEvents="none">
    <defs>
      <linearGradient id="cube-ink" x2=".8" y2="1"><stop stopColor="#884065"/><stop offset="1" stopColor="#321b3e"/></linearGradient>
      <radialGradient id="cube-glow"><stop stopColor="#ffcc5f"/><stop offset="1" stopColor="#ffad40" stopOpacity="0"/></radialGradient>
      <radialGradient id="cube-shadow"><stop stopColor="#86233b"/><stop offset="1" stopColor="#86233b" stopOpacity="0"/></radialGradient>
    </defs>
    {play?<g className="desk-play">
      <ellipse cx="555" cy="611" rx="72" ry="31" fill="url(#cube-glow)" opacity=".55"/>
      <ellipse data-shadow="" cx="556" cy="620" rx="50" ry="13" fill="url(#cube-shadow)" opacity=".32"/>
      <g data-hover="" transform="translate(530 462)">
        <circle r="101" fill="url(#cube-glow)" opacity=".24"/>
        <Cube/>
        <path data-glint="" d="M-61-39l2 9 7 2-7 2-2 9-2-9-7-2 7-2ZM59 17l2 6 5 2-5 1-2 7-1-7-6-1 6-2Z" fill="#fff7be"/>
      </g>
    </g>:<>
      <path fill="#581c37" opacity=".7" d="M442 901l28 17 61-1-35-21Z"/>
      <g transform="translate(470 884) scale(.55)"><Cube/></g>
    </>}
  </g>
}

export function rigCube(root:SVGElement){
  const play=root.querySelector('.desk-play')
  if(!play)return ()=>{}
  const faces=play.querySelectorAll('[data-face]'), buttons=play.querySelectorAll('[data-button]')
  const hover=play.querySelector('[data-hover]')!,shadow=play.querySelector('[data-shadow]')!,glint=play.querySelector('[data-glint]')!
  const dial=play.querySelector('.desk-dial')!,toggle=play.querySelector('.desk-switch')!
  return (time:number,still:boolean,lift?:number)=>{
    const t=still?0:time, bob=sin(t*1.85), cycle=t*PI/1.4
    const raised=lift??1,throwY=(1-raised)*85
    hover.setAttribute('transform','translate('+(530+7*sin(.96*t))+' '+(462+throwY-13*bob*raised)+') rotate('+(6*sin(1.36*t)-12*(1-raised))+')')
    if(lift!==undefined)hover.setAttribute('opacity',String(Math.min(1,2*lift)))
    shadow.setAttribute('opacity',String(.33-.11*bob))
    glint.setAttribute('opacity',String(.45+.4*sin(3.1*t)))
    const angles=facesAt(-PI/4+cycle/4-.2*sin(cycle),.49+.10*sin(1.56*t))
    faces.forEach((face,i)=>{
      face.setAttribute('display',angles[i]?'inline':'none')
      const angle=angles[i]
      if(angle)face.setAttribute('transform',angle)
    })
    dial.setAttribute('transform','rotate('+(115*t-14*sin(6*t))+')')
    const click=Math.min(1,Math.max(0,(sin(4*t)-.15)*2.6+.5))
    const switched=lift===undefined?Number(sin(4*t)>.15):still?0:click*click*(3-2*click)
    toggle.setAttribute('transform','translate(0 '+22*switched+')')
    buttons.forEach((button,i)=>button.setAttribute('transform','scale('+(1-.27*Math.max(0,sin(5*t-i*1.6)))+')'))
  }
}
