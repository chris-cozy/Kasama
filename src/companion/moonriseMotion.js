import {reactionStart} from './expression'
import {rigCube} from '../shared/DeskProps'

const {min,max,sin,cos,PI,exp}=Math
const clamp=x=>min(1,max(0,x))
const ease=x=>clamp(x)**2*(3-2*clamp(x))
const pulse=(age,rise,hold,fall)=>ease(age/rise)*ease((rise+hold+fall-age)/fall)
const round=v=>Math.round(v*1000)/1000
const transform=(node,value)=>node.setAttribute('transform',value)
const offset=(x,y)=>'translate('+round(x)+' '+round(y)+')'
const rotate=(a,x,y)=>' rotate('+round(a)+' '+x+' '+y+')'

// Each joint has a response time in seconds. Integrate a critically damped
// spring exactly so interruptions retain velocity at any refresh rate.
function joint(){
  let value=0,speed=0
  return (target,tau,dt)=>{
    if(!dt){speed=0;return value=target}
    const d=value-target, momentum=speed+d/tau, decay=exp(-dt/tau)
    speed=(speed-dt*momentum/tau)*decay
    value=target+(d+dt*momentum)*decay
    return value
  }
}

function face(root,icon){
  const parts=key=>root.querySelectorAll('[data-'+key+']')
  const pupils=parts('pupil'),highlights=parts('highlight'),glints=parts('glint')
  const brows=parts('brow'),arches=parts('arch'),creases=parts('crease')
  const apertures=parts('aperture'),shadows=parts('shadow'),lashes=parts('lash'),wings=parts('wing')
  const rims=parts('rim'),waterlines=parts('waterline'),fine=parts('fine'),tears=parts('tear'),[blush]=parts('blush')
  const [smile]=parts('smile'),[mouth]=parts('mouth'),[lip]=parts('lip'),[gloss]=parts('gloss'),[tongue]=parts('tongue')
  const [accent]=parts('accent'),effects=parts('effect')
  const previous=['','']
  const brow=joint(),arch=joint(),asymmetry=joint(),lid=joint(),cheek=joint(),shine=joint(),tear=joint(),flush=joint()
  const curve=joint(),part=joint(),skew=joint(),purse=joint()
  let lastAccent=null
  return (dt,pose,strength,x,y,shut,wink,hello,talk,age)=>{
    const target=k=>(pose[k]??0)*strength
    const slant=round(brow(target('brow'),.081,dt)),lift=round(arch(target('arch'),.074,dt))
    const archBias=round(asymmetry(target('asymmetry'),.092,dt))
    const squint=lid(target('lid'),.069,dt),raise=cheek(max(target('cheek'),.62*hello),.088,dt)
    const light=shine(target('shine'),.094,dt),water=tear(target('tears'),.18,dt)
    for(let i=0;i<2;i++){
      const bias=archBias*(i?1:-1)
      const close=round(i?shut:max(shut,wink))
      const narrow=round(squint-.09*bias)
      const up=round(raise)
      const dx=i?-x:x
      transform(pupils[i],offset(456+dx,520+y))
      glints[i].setAttribute('opacity',round(light))
      tears[i].setAttribute('opacity',round(.82*water))

      // The iris looks around behind the lids. Keep its light just below the
      // lash on a squint, then let the moving lid cover it during a blink.
      const edge=round(519-5*up+5*close+max(0,slant)*.14)
      const corner=round(540-3*up+3*close)
      const a=round(501+41*narrow-6*up+.48*slant)
      const b=round(473+53*narrow-2*up-.45*slant)
      const u=.56+dx/140
      const catchY=edge*(1-u)**3+3*a*u*(1-u)**2+3*b*u*u*(1-u)+corner*u**3
      const glintSize=round(1-.5*ease((narrow-.21)/.7))
      transform(highlights[i],offset((i?457:460)+dx,max(508+y,catchY+6))+' scale('+glintSize+')')
      const geometry=`${slant},${lift},${bias},${close},${narrow},${up},${i?0:round(wink)}`
      if(previous[i]===geometry)continue
      previous[i]=geometry

      const height=round(436-lift*.68-14*bias)
      const tail=round(452+.69*slant-4*bias)
      const tip=round(height+16-slant*.88)
      const center=round(height-18-.16*slant)
      brows[i].setAttribute('opacity',round(ease((Math.abs(slant)+Math.abs(lift)+Math.abs(bias)*20)/12)))
      arches[i].setAttribute('d',`M367 ${tail} C406 ${center+13} 466 ${center-6} 522 ${tip} Q518 ${tip+5} 505 ${tip+3} C459 ${center+10} 414 ${center+22} 367 ${tail}Z`)

      // Both lids interpolate toward the same closed curve. A raised cheek
      // draws the lower lid and its lashes up together.
      const foldA=542-21*up-35*(i?0:wink)
      const foldB=558-20*up-32*(i?0:wink)
      const outer=round(a+(foldA-a)*close),inner=round(b+(foldB-b)*close)
      const lowA=round((565-44*up)*(1-close)+foldA*close)
      const lowB=round((558-15*up)*(1-close)+foldB*close)
      const upper=`M384 ${edge} C416 ${outer} 478 ${inner} 512 ${corner}`
      const lower=`C${round(494-16*close)} ${lowB} 416 ${lowA} 384 ${edge}`
      apertures[i].setAttribute('d',upper+' '+lower+'Z')
      shadows[i].setAttribute('d',upper)
      const weight=round(1-.36*close)
      const wing=round(edge-8+5*close)
      lashes[i].setAttribute('d',upper+
        ` C490 ${inner-18*weight} 421 ${outer-23*weight} 378 ${wing-5}`+
        ` Q357 ${wing+1} 340 ${wing-2} Q360 ${wing+5} 376 ${edge+5} L384 ${edge}Z`)
      wings[i].setAttribute('d',`M382 ${wing+4}Q369 ${wing-2} 362 ${wing-12}Q374 ${wing-5} 393 ${wing-4}Z`+
        ` M392 ${wing}q-10-6-13-17q8 9 24 10Z`)
      creases[i].setAttribute('d',`M380 ${wing-13} C410 ${outer-40} 482 ${inner-34} 511 ${corner-20} C482 ${inner-29} 410 ${outer-36} 380 ${wing-13}`)
      rims[i].setAttribute('opacity',round(.88*(1-close)))
      waterlines[i].setAttribute('d',`M512 ${corner} `+lower)
      // Place the fine lashes along the same cubic curve as the lower lid.
      let strokes=''
      for(const t of [.09,.17,.26,.36,.47,.59,.7]){
        const u=1-t
        const px=round(384*u**3+3*416*t*u*u+3*(494-16*close)*t*t*u+512*t**3)
        const py=round(edge*u**3+3*lowA*t*u*u+3*lowB*t*t*u+corner*t**3)
        strokes+=`M${px} ${py}q-5 0 ${round(10*t-10)} 7q2-5 ${round(13-10*t)} -7Z`
      }
      fine[i].setAttribute('d',strokes)
    }
    blush.setAttribute('opacity',round(flush(max(target('blush'),hello*.65),.145,dt)))

    if(pose.reaction!==lastAccent){
      for(const effect of effects)effect.setAttribute('display',effect.dataset.effect===pose.reaction?'inline':'none')
      lastAccent=pose.reaction
    }
    const pop=lastAccent?pulse(age,.21,.41,.61):0
    accent.setAttribute('opacity',round(pop))
    if(pop){
      const size=.67+.34*pop+.08*sin(PI*ease(age/.35))
      // Keep the animated mark inside the chat portrait's circular crop.
      const location=icon?offset(785,403-34*age):offset(948,263-67*age)
      transform(accent,location+rotate(8-7*sin(age*6),0,0)+' scale('+round(icon ? .65*size : size)+')')
    }

    const grin=curve(target('smile')*(1-hello)+hello,.086,dt)
    const pucker=purse(target('purse')*(1-hello),.076,dt)
    const twist=skew(target('skew')*(1-hello),.106,dt)
    const opening=part(target('part')*(1-hello)+hello*.43,.059,dt)
    const depth=round(44*opening+talk)
    const opacityMouth=ease((Math.abs(grin)+pucker+opening+Math.abs(twist))/.38+talk*.14)
    smile.setAttribute('opacity',round(opacityMouth))
    if(!opacityMouth)return
    const half=round(48+8*max(grin,0)-25*pucker)
    const left=575-half,right=575+half,edge=round(710-13*grin)
    const a=round(edge+8*twist),b=round(edge-8*twist)
    const top=round(709+7*grin-depth*(.32+pucker*.36)),bottom=round(top+1.48*depth+1.7)
    const span=round(half*(.5+.28*pucker))
    lip.setAttribute('d',`M${left-8} ${a} Q${575-span} ${top-24} 575 ${top-18} Q${575+span} ${top-24} ${right+8} ${b}`+
      ` C${right} ${bottom+32} ${left} ${bottom+32} ${left-8} ${a}Z`)
    mouth.setAttribute('d',`M${left} ${a} C${575-span} ${top-2} ${575+span} ${top-2} ${right} ${b}`+
      ` C${575+span} ${bottom} ${575-span} ${bottom} ${left} ${a}Z`)
    const lower=(edge+3*bottom)/4
    transform(gloss,offset(575,lower+9)+' scale('+round(1-pucker*.54)+' 1)')
    const width=round(half*.45*ease(depth/26))
    tongue.setAttribute('d',`M${575-width} ${lower-depth*.19} q${width} ${-depth*.29} ${2*width} 0 q${-width} ${depth*.23} ${-2*width} 0`)
  }
}

function turnPage(leaf,p){
  if(p<=0||p>=1){
    if(leaf.hasAttribute('d'))leaf.removeAttribute('d')
    return
  }
  const arc=sin(PI*p),span=195*cos(PI*p)
  // The corner rises out of the right stack, curls over the spine and settles.
  const x=312+span,y=706-75*arc
  leaf.setAttribute('d','M312 790 Q'+(312+span*.32+arc*48)+' '+(725-90*arc)+' '+x+' '+y+
    'l'+(arc*28)+' 32 Q'+(312+span*.74)+' '+(754-60*arc)+' 312 795Z')
}

// Only one set of hands can be visible. Travel reverses in place if the
// requested activity switches back before the previous object clears the frame.
function props(root){
  const nodes=Object.fromEntries([...root.querySelectorAll('[data-prop]')].map(el=>[el.dataset.prop,el]))
  const wrist=root.querySelector('[data-wave]'),leaf=root.querySelector('[data-leaf]')
  const cube=rigCube(root)
  let shown='Listening',progress=0,speed=0,bookTime=0,playTime=0,waveTime=0
  return (target,dt,breath,busy,still,playSeconds)=>{
    if(!dt || (!progress && shown!==target)){
      nodes[shown]?.setAttribute('display','none')
      shown=target
      nodes[shown]?.setAttribute('display','inline')
      waveTime=speed=0
      progress=dt||!nodes[shown]?0:1
    }
    // Ramp velocity through zero on a quick reversal instead of bouncing the prop.
    if(nodes[shown]&&dt){
      const rate=target===shown?(shown==='Resting'?1.33:2.17):-3.18
      speed+=(rate-speed)*(1-exp(-dt/.042))
      progress=clamp(progress+speed*dt)
      if(!progress||progress===1)speed=0
    }
    const lift=ease(progress)
    const down=1-lift,node=nodes[shown]
    if(shown==='Wave'){
      waveTime+=dt
      const phase=still?0:waveTime
      const sweep=sin(10.7*phase-.8)*pulse(phase-.18,.29,.66,.7)
      const wristAngle=still?0:10.2*sweep+6*down+2.1*sin(phase*6.5)*lift
      transform(node,offset(64*down,855*down-8*breath)+rotate(8*down+1.4*sweep,168,1410))
      transform(wrist,rotate(wristAngle,303,340))
    }
    if(shown==='Reading'){
      bookTime+=dt*(1-busy)*lift
      const time=still?0:bookTime,turn=ease((time%10.2-8.89)/1.18)
      transform(node,offset(0,605*down-9*breath-12*sin(turn*PI))+rotate(-4*down+.65*sin(time*1.36)+1.35*sin(turn*PI),562,1230))
      turnPage(leaf,turn)
    }
    if(shown==='Playing'){
      if (target==='Playing') playTime=playSeconds()
      const time=still?0:playTime,roll=sin(time*1.85+.73)
      transform(node,offset(-75*down,678*down-10*roll)+rotate(-12*down+1.3*roll,875,1400))
      cube(time,still,ease((progress-.27)/.73))
    }
    if(shown==='Resting'){
      transform(node,offset(0,612*down-8*breath)+rotate(3*down-.42*breath,562,1220))
    }
    return {read:shown==='Reading'?lift:0,play:shown==='Playing'?lift:0,rest:shown==='Resting'?lift:0,
      wave:shown==='Wave'?lift:0,waveTime:shown==='Wave'?waveTime:0,bookTime,playTime}
  }
}

// One clock for the entire mounted companion. React only supplies intentions.
export function attachMotion(root,icon){
  const part=name=>root.querySelector('[data-'+name+']')
  const body=part('breathe'),head=part('head'),locks=part('locks'),tips=part('tips')
  const express=face(root,icon),gesture=props(root)
  const lookX=joint(),lookY=joint(),nod=joint(),lean=joint(),turn=joint()
  const shoulders=joint(),hair=joint(),drift=joint(),sleep=joint(),pensive=joint(),reach=joint()
  let state,frame=0,last,time=0,phase=0,doze=0
  let blinkAt=2.5,second=false,nextLook=2,gx=0,gy=0,away=0
  let thoughtAt=-10,replyAt=-10,wakeAt=-10,reactionAt=-Infinity
  let px=0,py=0,near=0,moved=-10
  function clear(){near=0}
  function track(e){
    if(!state.visible||state.still||e.pointerType==='touch'||e.buttons)return clear()
    // Invert the current SVG crop so the gaze starts at the eyes in either view.
    const matrix=root.getScreenCTM()
    if(!matrix?.a||!matrix.d)return clear()
    const x=(e.clientX-matrix.e)/matrix.a-572
    const y=(e.clientY-matrix.f)/matrix.d-522
    // Turn the eyes first, then the head. Distant mouse movement has no pull.
    const distance=Math.hypot(x,y),radius=Math.hypot(x,y,189)
    near=ease((1110-distance)/490)
    px=x/radius
    py=y/radius
    moved=time
  }
  function paint(dt){
    const {activity,wave,think,attentive,still,pose,intensity}=state
    const target=wave?'Wave':activity
    time+=dt
    phase+=dt*(1.63-.45*doze)
    const t=still?0:time
    const breath=still?0:.87*sin(phase)+.13*sin(2*phase-.58)
    const busy=pensive(think||attentive?1:0,.088,dt)
    const {read,play,rest,wave:hello,waveTime,bookTime,playTime}=gesture(target,dt,breath,state.paused||attentive?1:0,still,state.playSeconds)

    doze=sleep(rest,.135,dt)
    const awake=1-doze
    const waking=still?0:pulse(time-wakeAt,.49,.05,.87)
    const answer=still?0:pulse(time-replyAt,.25,.65,1.05)*awake
    const wink=still?0:hello*pulse(waveTime-.49,.10,.14,.19)
    const age=time-reactionAt
    const reaction=pose.reaction
    const strength=intensity*awake
    const blinkScale=pose.lid>.6||reaction==='sad'?1.63:1
    if(t>blinkAt+.28*blinkScale){
      second=!second&&Math.random()<.15
      blinkAt=t+(second?.085:2.25+Math.random()*3.1)
    }
    if(t>nextLook){
      away=t
      gx=(Math.random()-.5)*12
      gy=(Math.random()-.5)*5.8
      nextLook=t+2.25+Math.random()*3.2
    }
    const follow=still?0:near*ease((moved+2.65-t)/1.15)*awake
    const idle=awake*(1-busy)*(1-hello)*(1-max(read,play))
    const glance=still?0:pulse(t-away,.09,.62,.32)*(1-follow)*idle
    const attention=follow*idle
    const blink=still?0:pulse((t-blinkAt)/blinkScale,.085,.024,.148)*(1-hello)
    const slowBlink=reaction==='sad'?pulse(age-.22,.23,.16,.38):0
    const shut=max(slowBlink,blink,ease((doze-.16)/.67),.8*pulse(time-wakeAt-.42,.084,.04,.21)*(still?0:1))
    const line=still?0:bookTime%2.18
    const scan=still?0:13*(ease(line/1.91)-ease((line-1.93)/.24))-6.5
    const curl=still?0:pulse(bookTime%10.2-8.8,.4,.14,.65)
    const bob=still?0:sin(playTime*1.85)
    // Let the book, cube, pointer and real work take precedence over posed gaze.
    const expressionGaze=idle*(1-follow)
    const glanceUp=reaction==='thinking'?pulse(age,.16,.26,.53):0
    const glanceAside=reaction==='curious'?pulse(age,.20,.19,.49):0
    const eyeX=((pose.x??0)*intensity+glanceAside*8)*expressionGaze
    const eyeY=((pose.y??0)*intensity-glanceUp*2-glanceAside*4)*expressionGaze
    const x=lookX(eyeX+(px*9*attention+glance*gx+read*(scan+4*curl)+play*(9+.8*bob))*(1-busy)-(think?7:0)*busy,.044,dt)
    const y=lookY(eyeY+(py*5*attention+glance*gy+read*(7.6-4*curl)+play*(4-bob))*(1-busy)-(think?3.4:0)*busy,.052,dt)

    const sway=still?0:(.88*sin(t*.89)+.57*sin(t*1.33))*awake
    const curious=still?0:(3.3*pulse(t%26-5,.93,.49,1.42)-2.8*pulse(t%26-16,1.15,1.32,.88))*idle*(1-follow)
    const lift=still?0:sin(PI*ease((time-thoughtAt)/.9))
    const bobHead=still?0:pulse(waveTime-.34,.26,.06,.39)*hello
    const shake=reaction==='anger'&&age<.74?sin(age*21)*pulse(age,.10,.21,.43):0
    const bounce=reaction==='sparkle'||reaction==='heart'?pulse(age,.15,.04,.28)-.36*pulse(age-.46,.13,.02,.32):0
    const recoil=reaction==='surprise'?pulse(age,.09,.09,.44):0
    const tilt=(reaction==='question'||reaction==='thinking')?pulse(age,.26,.12,.6):0
    const forward=reach((glanceAside*.038-recoil*.036)*idle,.058,dt)
    const moodTilt=(pose.tilt??0)*intensity*idle*(1+.43*tilt)
    const angle=lean(sway+moodTilt+curious+x*.17+((think?4.9:1.3)*busy)-4.3*hello-1.4*wink+read*.65+play*(1.2+bob*.7)-6.8*doze+2.8*waking,.115,dt)
    const down=nod((pose.drop??0)*idle+1.16*y+8*read+12*doze-7*lift+13*bobHead+8*answer-10*waking-5*curl,.094,dt)
    const offsetX=turn(.94*x+1.75*sway-5*hello,.139,dt)+shake*13
    const settle=shoulders(68*doze+12*read-9*hello+4*answer-12*waking-31*bounce-21*recoil,.075,dt)
    const lag=hair(angle,.147,dt)
    const swing=drift(offsetX,.16,dt)
    const trailing=lag-angle
    // Independent neck and collar pivots avoid scaling the face during a breath.
    transform(body,offset(swing*.45,settle+6-7.5*breath)+rotate(.13*lag,565,1130))
    transform(head,offset(offsetX,down-3.3*breath)+rotate(angle+1.5*shake,571,850)+
      ' translate(571 750) scale('+round(1+forward)+') translate(-571 -750)')
    transform(locks,offset(offsetX*.41,down*.22)+rotate(.84*angle+.68*trailing+.46*breath,565,853))
    transform(tips,rotate(.47*lag+.28*breath+.86*trailing,565,821))
    const talk=still?0:answer*(5.4+3.5*sin(t*15)+1.6*sin(t*21))
    express(dt,pose,strength,x,y,shut,wink,hello,talk+hello*(still?0:4+3*bobHead),age)
  }
  function tick(now){
    frame=0
    if(!state.visible||document.hidden)return
    const dt=min(.05,max(.0001,(now-last)/1000))
    last=now
    paint(dt)
    frame=requestAnimationFrame(tick)
  }
  function resume(){
    cancelAnimationFrame(frame)
    frame=0
    if(!state.visible||document.hidden||state.still){
      reactionAt=thoughtAt=replyAt=wakeAt=-Infinity
      return
    }
    last=performance.now()
    frame=requestAnimationFrame(tick)
  }
  window.addEventListener('pointermove',track)
  window.addEventListener('pointerleave',clear)
  window.addEventListener('blur',clear)
  function restore(){
    if(state?.visible&&!document.hidden)paint(0)
    resume()
  }
  document.addEventListener('visibilitychange',restore)
  return {
    set(next){
      reactionAt=reactionStart(state,next,time,reactionAt)
      if(next.think&&!state?.think)thoughtAt=time
      if(next.speaking&&!state?.speaking)replyAt=time
      if(state?.activity==='Resting'&&next.activity!=='Resting')wakeAt=time
      const first=!state?.visible
      state=next
      if(next.visible&&(first||next.still)&&!document.hidden)paint(0)
      if(first||next.still||!next.visible||!frame)resume()
    },
    dispose(){
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove',track)
      window.removeEventListener('pointerleave',clear)
      window.removeEventListener('blur',clear)
      document.removeEventListener('visibilitychange',restore)
    }
  }
}
