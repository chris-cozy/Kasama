import {rigCube} from '../../shared/DeskProps'
import {bedtime} from './Bedside'

// The lids close along an arc. Only the iris moves for small changes of gaze.
function rigEye(eye,side) {
  const find=key=>eye.querySelector('[data-'+key+']')
  const mask=find('window'), shade=find('shade'), lash=find('lash'), iris=find('iris'), lower=find('bottom')
  return (shut,x,y)=>{
    shut=round(shut)
    const h=-17+shut*35
    const corner=shut*5
    const line='M0 '+corner+' C16 '+h+' 47 '+(h+1)+' 61 '+(1+corner)
    mask.setAttribute('d',shut>.91?'M0 0Z':line+' Q32 31 3 '+(3+corner)+'Z')
    shade.setAttribute('d',line)
    iris.setAttribute('transform','translate('+(32+x*side)+' '+y+')')
    lower.setAttribute('opacity',1-shut)
    lash.setAttribute('d',line+' C48 '+(h-6)+' 25 '+(h-7)+' 10 '+(corner-8)+
      ' L5 '+(corner-16)+' L6 '+(corner-6)+' L-3 '+(corner-12)+' L0 '+(corner-5)+
      ' L-12 '+(corner-9)+' Q-4 '+(corner+2)+' 8 '+(corner+3)+'Z')
  }
}

const clamp=(x,low,high)=>Math.min(high,Math.max(low,x))
const {sin}=Math
const round=n=>Math.round(n*100)/100

// A single leaf flexes as its free edge travels from one page block to the other.
function turnPage(leaf,p) {
  if(p<=0||p>=1){leaf.setAttribute('d','');return}
  const arc=Math.sin(p*Math.PI),span=149*Math.cos(p*Math.PI)
  const edge=816+span,curve=span*.56
  leaf.setAttribute('d',`M816 555 C${832+curve} ${496-arc*53} ${edge+arc*46} ${502-arc*61} ${edge} ${488-arc*40}
    Q${edge+14*arc} ${496-arc*44} ${edge+span*.16} ${509-arc*16}
    Q${816+curve} ${523-arc*42} 816 555Z`)
}

export function animateCompanion(el,still,activity,playSeconds) {
  const sleeping=activity==='Resting', read=activity==='Reading', playing=activity==='Playing'
  const rest=sleeping&&bedtime(el)
  const cube=playing&&rigCube(el)
  const part=name=>el.querySelector('[data-part="'+name+'"]')
  const body=part('body'),head=part('head'),strand=part('strand'),lock=part('lock'),cuff=part('cuff')
  const arm=part('arm'),grip=part('grip'),leaf=part('leaf')
  const blush=part('blush'),smile=part('smile'),lips=part('lips'),tongue=part('tongue')
  const [left,right]=Array.from(el.querySelectorAll('.sun-eye'),(eye,i)=>rigEye(eye,i?-1:1))
  let frame,prev=0,t=0,clock=0,blink=1.8,nextLook=2.5,since=0,lastMove=-10,wink=-10
  let profile=false,cue='',lookX=0,lookY=0,mouseX=0,mouseY=0
  let x=0,y=0,tilt=0,nod=0,shut=0,joy=0,opening=0,lag=0
  function move(e){
    if(e.pointerType!=='mouse')return
    const box=el.getBoundingClientRect()
    mouseX=clamp(((e.clientX-box.left)/box.width-.51)*12,-4,4)
    mouseY=clamp(((e.clientY-box.top)/box.height-.32)*6,-2,3)
    lastMove=t
  }
  function paint(dt) {
    t+=dt
    if(sleeping){rest(t);return}
    if(cue!==el.dataset.cue){cue=el.dataset.cue;since=t}
    if(!profile&&el.dataset.profile==='true'&&!still)wink=t
    profile=el.dataset.profile==='true'
    const reading=cue==='reading',play=cue==='playing'
    const curious=cue==='curious',happy=cue==='happy',reply=cue==='replying',write=cue==='composing'
    const age=t-since
    if(playing)clock=playSeconds()
    else if(!reply&&el.dataset.paused!=='true')clock+=dt
    const page=(clock%9.8-8.65)/1.07
    const turning=page>0&&page<1?sin(page*Math.PI):0
    if(read){
      const raise=still?0:sin(clock*1.43)*2.5+turning*3
      grip.setAttribute('transform','translate(0 '+round(-raise)+') rotate('+round(still?0:.53*sin(clock*.93)+turning*1.05)+' 815 678)')
      turnPage(leaf,page)
    }
    if(playing){
      const lift=sin(clock*1.85-.55)
      arm.setAttribute('transform','rotate('+round(still?0:lift*1.6)+' 640 797)')
      cube(clock,still)
    }
    const approach=(a,b,k=8)=>still?b:b+(a-b)*Math.exp(-dt*k)
    if(t>blink+.26)blink=t+(Math.random()<.12 ? .13 : 2.6+Math.random()*3.1)
    const blinkAmount=still?0:clamp(Math.min((t-blink)*14,(blink+.25-t)*7.8),0,1)
    const greet=clamp(Math.min((t-wink)*9,(wink+.63-t)*5),0,1)
    if(t>nextLook){
      nextLook=t+1.6+Math.random()*3
      lookX=(Math.random()-.5)*7
      lookY=(Math.random()-.5)*3
    }
    const watching=t-lastMove<1.5
    let targetX=watching?mouseX:lookX,targetY=watching?mouseY:lookY
    if(reading){
      const line=clock%2.12
      targetX=still?0:page>0?5-10*page:Math.floor(line*2.75)*1.7-4
      targetY=5.3+(clock%8.6)*.32-turning*2
    }
    else if(play){targetX=-7+sin(clock*.96);targetY=4-.7*sin(clock*1.85)}
    else if(reply){targetX=-3.5;targetY=-3}
    else if(write&&age<1.7){targetX=5;targetY=3.5}
    else if(curious||happy||greet){targetX=0;targetY=0}
    x=approach(x,targetX,15)
    y=approach(y,targetY,15)
    shut=approach(shut,reading ? .33 : play ? .12 : happy ? .16 : 0,10)
    joy=approach(joy,happy||greet?1:curious?.4:0)
    const lids=Math.max(shut,blinkAmount)
    left(Math.max(lids,greet),round(x),round(y))
    right(lids,round(x),round(y))

    const breath=still?0:sin(t*1.53-.7)*2.6+sin(t*2.9)*.45
    const sway=still?0:sin(t*.91)*.68+sin(t*.48)*.8
    const lean=reading?1.3:curious?-2.5:reply?2:happy?1.8:play ? .4 : 0
    tilt=approach(tilt,lean+sway+x*.25-greet*2.4,4.8)
    nod=approach(nod,(reading?2-turning*4:reply?-4:0)+y*.5-greet*3,5.2)
    lag=approach(lag,tilt,2.8)
    body.setAttribute('transform','translate(0 '+round(breath)+')')
    const pivot=read||playing?' 818 434)':' 710 404)'
    head.setAttribute('transform','translate('+round(x*.4)+' '+round(nod+breath*.34)+') rotate('+round(tilt)+pivot)
    cuff?.setAttribute('transform','rotate('+round(.4*tilt)+' 740 588)')
    strand.setAttribute('transform','rotate('+round(lag-tilt+breath*.52)+' 638 135)')
    lock.setAttribute('transform','rotate('+round(lag*.44+breath*.27)+' 926 426)')
    blush.setAttribute('opacity',round(joy))
    opening=approach(opening,happy?9+3*sin(age*10):curious?5:greet*6,12)
    if(opening<.02){smile.setAttribute('opacity',0);return}
    smile.setAttribute('opacity',clamp(opening*.4,0,1))
    lips.setAttribute('d','M-25 0 Q-3 4 25 0 Q0 '+(opening*2+4)+' -25 0Z')
    tongue.setAttribute('d','M-10 '+(opening*.7+1)+' Q1 '+(opening*.49)+' 11 '+(opening*.7+1)+' Q0 '+(opening*1.1+2)+' -10 '+(opening*.7+1))
  }
  function tick(now){
    paint(prev?Math.min((now-prev)/1000,.05):0)
    prev=now
    frame=requestAnimationFrame(tick)
  }
  function resume(){
    cancelAnimationFrame(frame)
    prev=0
    if(!document.hidden)frame=requestAnimationFrame(tick)
  }
  paint(0)
  if(still){
    const observer=new MutationObserver(()=>paint(0))
    observer.observe(el,{attributes:true,attributeFilter:['data-cue']})
    return ()=>observer.disconnect()
  }
  window.addEventListener('pointermove',move,{passive:true})
  document.addEventListener('visibilitychange',resume)
  resume()
  return ()=>{
    cancelAnimationFrame(frame)
    window.removeEventListener('pointermove',move)
    document.removeEventListener('visibilitychange',resume)
  }
}
