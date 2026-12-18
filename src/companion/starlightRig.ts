import {StarlightMotion,type Frame,type MotionInput,type Point} from './starlightMotion'

const round=(n:number)=>Math.round(n*100)/100
const mix=(a:number,b:number,t:number)=>round(a+(b-a)*t)
const clamp=(n:number)=>Math.max(0,Math.min(1,n))
const move=(x:number,y:number)=>'translate('+round(x)+' '+round(y)+')'
const rotate=(angle:number,x:number,y:number)=>'rotate('+round(angle)+' '+x+' '+y+')'
const scale=(k:number)=>'scale('+round(k)+')'
function attribute(node:Element,key:string,value:string){
  if(node.getAttribute(key)!==value)node.setAttribute(key,value)
}
const transform=(node:Element,value:string)=>attribute(node,'transform',value)
const opacity=(node:Element,n:number)=>attribute(node,'opacity',String(round(clamp(n))))
const path=(node:Element,value:string)=>attribute(node,'d',value)
const part=(parent:Element,name:string)=>parent.querySelector('.sl-'+name)!

function cubic(a:number,b:number,c:number,d:number){
  return (t:number)=>a*(1-t)**3+3*b*t*(1-t)**2+3*c*t*t*(1-t)+d*t**3
}

// Each tuft is anchored to a point on the lid, from temple to nose.
// Offsets set the curl and length. The last value is the width at the root.
type Lash=[t:number,dx:number,dy:number,width:number]
const upperLashes:Lash[]=[
  [.029,-6.4,-2.56,2.19],[.103,-5.83,-4.45,2.22],[.146,-4.07,-3.32,1.47],
  [.264,-3.39,-4.4,1.86],[.36,-2.39,-3.23,1.5],[.488,-1.17,-3.38,1.33],[.61,-.24,-2.42,1.08]
]
const lowerLashes:Lash[]=[
  [.177,-3.54,2.13,1.56],[.265,-3.27,3.05,1.68],[.36,-2.09,2.58,1.42],
  [.433,-1.49,3.22,1.58],[.556,-.4,2.82,1.34],[.657,.33,1.96,1.02]
]

// Only the heights change as the eyes blink. Cache the horizontal
// coordinates and measure the slope across each root on the moving lid.
function lashFan(lid:'upper'|'lower',lashes:Lash[]){
  const upper=lid==='upper'
  const xAt=upper?cubic(111,124,140,145):cubic(112,122,140,145)
  const roots=lashes.map(([t,dx,dy,width])=>({
    t,dx,dy,width,x:xAt(t),span:xAt(t+.02)-xAt(t-.02)
  }))
  return (yAt:(t:number)=>number,closed:number)=>{
    let strokes=''
    for(const {t,dx,dy,width,x,span} of roots){
      const y=yAt(t)+(upper ? .5 : -.22)
      // Sweep the tips outwards as the upper lid rolls down.
      const vx=upper?dx-closed*1.25:dx, vy=dy*(1-.64*closed)
      const w=width*(1-.25*closed)/2
      const bendX=x+.71*vx, bendY=y+.27*vy
      const rise=(yAt(t+.02)-yAt(t-.02))*w/span
      strokes+=`M${round(x-w)} ${round(y-rise)}
        Q${round(bendX-.43*w)} ${round(bendY-rise*.46)} ${round(x+vx)} ${round(y+vy)}
        Q${round(bendX+.46*w)} ${round(bendY+rise*.46)} ${round(x+w)} ${round(y+rise)}Z`
    }
    return strokes
  }
}

const drawUpper=lashFan('upper',upperLashes)
const drawLower=lashFan('lower',lowerLashes)

// Both contours converge on the same cubic. The pupil stays round and the
// eyelid clips it. The lash, crease and lower lash line share the lid edges.
function bindEye(eye:Element,brow:Element,side:number){
  const iris=part(eye,'iris'), aperture=part(eye,'aperture'), shadow=part(eye,'eye-shadow')
  const upper=part(eye,'lash'), lower=part(eye,'lower'), rim=part(eye,'rim')
  const lashes=part(eye,'upper')
  const crease=part(eye,'crease'), glint=part(eye,'glint'), tear=part(eye,'tear')
  return (f:Frame)=>{
    const {smile,closed,uneven}=f
    const raise=side*uneven
    const lid=f.lid-.12*raise
    const cheek=Math.max(0,smile)
    const edge=mix(140.55+lid*2,143-cheek*2,closed)
    const corner=mix(141.8+lid,145-cheek*2,closed)
    const fold=151-17*cheek
    const c=mix(148.9-cheek*4,fold-1,closed)
    const d=mix(153.3-cheek*6,fold,closed)
    const a=Math.min(d,mix(131.48+lid*16+f.brow*.22,fold,closed))
    const b=Math.min(c,mix(128.46+lid*16-f.brow*.65,fold-1,closed))
    const top=`M112 ${edge}C122 ${a} 140 ${b} 145 ${corner}`
    const bottom=`C140 ${c} 122 ${d} 112 ${edge}`
    path(aperture,top+bottom+'Z')
    path(shadow,top)
    // The outer wing and upper lid are one continuous stroke. As the eye
    // closes, taper the wing and let its lower tip meet the lash line.
    const w=round(1-.44*closed)
    const lowerY=cubic(edge,d,c,corner)
    const wing=mix(lowerY(.23),lowerY(.12),closed)
    const outer=round(edge-4*w), first=round(a-8.74*w), second=round(b-4.72*w)
    const upperY=cubic(outer,first,second,corner)
    path(upper,top+`C140 ${second} 124 ${first} 111 ${outer}
      Q108 ${round(edge-2.3*w)} 104.6 ${round(edge-2.8*w)}
      Q108 ${edge} 111 ${round(edge+1.39*w)}
      Q114 ${mix(edge,wing,.8)} 120 ${round(wing+.38*w)}Q115 ${mix(edge,wing,.38)} 112 ${edge}Z`)
    path(lashes,drawUpper(upperY,closed))
    path(crease,`M112 ${edge-6}C123 ${a-9.9} 137 ${b-9.3} 145 ${corner-6}C138 ${b-8.3} 123 ${a-8.7} 112 ${edge-6}`)
    opacity(crease,.71-.6*closed)
    path(rim,`M145 ${corner}`+bottom)
    opacity(rim,.69*(1-closed))
    path(lower,drawLower(lowerY,closed))
    opacity(lower,.86*(1-closed))
    // Relax the resting offset on sideways looks so the pupil stays
    // visible at the inner corner, even under a lowered lid.
    const look=f.gazeX*(1-closed)
    const xx=132.25+side*(look+1.12*clamp(1-(look/5.4)**2))
    transform(iris,move(xx,139.14+f.gazeY*(1-closed))+scale(1-.084*f.shine))
    opacity(glint,.03+f.shine*.92)
    opacity(tear,f.tears*(1-closed))
    const root=round(117.7-f.arch-3*raise)
    const tip=round(119.8-f.brow-2*raise-f.arch*.5)
    path(brow,`M109 ${root+6}Q123 ${root-3} 145 ${tip}Q141 ${tip-3} 135 ${tip-4}Q119 ${root-5} 109 ${root+6}`)
  }
}

function bindMouth(root:Element){
  const lips=part(root,'lip'), mouth=part(root,'mouth'), gloss=part(root,'lip-light')
  const corners=part(root,'corners'), shade=part(root,'lip-shadow')
  return (f:Frame)=>{
    const {smile,open,purse}=f
    const w=round(Math.max(5.1,6.65+5.55*Math.max(0,smile)-1.74*purse))
    const y=.72-3.97*smile+.45*purse
    const a=round(y+f.skew*2), b=round(y-f.skew*2)
    const top=round(-2.96*open)
    const base=round(6.95*open+.2)
    const fullness=round(1-.24*purse-.22*open-.24*Math.max(0,smile))
    const high=round(top-3.95*fullness), low=round(base+5.58*fullness)
    const q=round(w*.45), mid=round(w*.29)
    const left=`M${-w} ${a}`, right=`${w} ${b}`
    // Shape the two lobes above the opening and carry the highlight and
    // cast shadow with the lower lip as the jaw opens.
    path(lips,left+`C${-q-1} ${high+1} ${-q} ${high-.5} 0 ${high+.4}
      C${q} ${high-.5} ${q+1} ${high+1} ${right}
      C${w-1} ${low-1} ${q} ${low} 0 ${low}
      C${-q} ${low} ${1-w} ${low-1} ${-w} ${a}Z`)
    const bend=round(top-.23+.19*purse)
    const outer=round(w*.69+open*.19*w)
    path(mouth,left+`C${-outer} ${round(a-.1-3*open)} ${-q} ${bend} ${-mid} ${top}
      Q0 ${top+.31} ${mid} ${top}
      C${q} ${bend} ${outer} ${round(b-.1-3*open)} ${right}
      C${outer} ${round(b+.18+3*open)} ${q} ${base} 0 ${base}
      C${-q} ${base} ${-outer} ${round(a+.18+3*open)} ${-w} ${a}Z`)
    path(corners,left+'h.12M'+right+'h-.12')
    opacity(corners,.81*fullness)
    opacity(gloss,.52*fullness)
    transform(gloss,move(0,base+2.66*fullness)+scale(fullness))
    transform(shade,move(0,low+.82)+scale(fullness))
  }
}

// Shoulder locks use only absolute M/L/Q/C control points. Cache the bend
// weights once for every contour, including the highlights inside each lock.
// Flex starts below the cheek. The last third follows the slower tip spring.
function bindLock(lock:Element){
  const contours=Array.from(lock.querySelectorAll('path'),node=>{
    const source=node.getAttribute('d')!
    const pieces=source.split(/([0-9.]+) ([0-9.]+)/)
    const points=[]
    for(let i=1;i<pieces.length;i+=3){
      const u=clamp((Number(pieces[i+1])-149)/219)
      points.push({i,x:Number(pieces[i]),middle:4*u*(1-u),end:u*u})
      pieces[i+1]=' '+pieces[i+1]
    }
    return {node,pieces,points}
  })
  let prevMiddle=NaN,prevEnd=NaN
  return (middle:number,end:number)=>{
    middle=round(middle)
    end=round(end)
    if(prevMiddle===middle&&prevEnd===end)return
    for(const contour of contours){
      for(const p of contour.points){
        contour.pieces[p.i]=String(round(p.x+p.middle*middle+p.end*end))
      }
      path(contour.node,contour.pieces.join(''))
    }
    prevMiddle=middle
    prevEnd=end
  }
}

function bindPortrait(root:SVGSVGElement){
  const get=(name:string)=>part(root,name)
  const all=(name:string)=>Array.from(root.querySelectorAll('.sl-'+name))
  const head=get('head'), body=get('body'), mane=get('mane'), features=get('features'), overlap=get('overlap')
  const flush=get('flush'), cheeks=all('cheek'), brows=all('brow')
  const eyes=all('eye').map((eye,i)=>bindEye(eye,brows[i],i?-1:1))
  const mouth=bindMouth(root)
  const locks=all('lock'), back=all('back'), fine=all('fine')
  const bend=locks.map(bindLock)
  const fringe=all('fringe').map(node=>({node,x:Number(node.getAttribute('data-root'))}))
  const arms=get('arms'),book=get('book'),cube=get('cube')
  const heart=get('heart'),huff=get('huff'),sleep=get('sleep')
  function lift(node:Element,amount:number,tilt:number){
    opacity(node,amount*3)
    transform(node,move(0,(1-amount)*95)+rotate(tilt*(1-amount),160,350))
  }
  return (f:Frame)=>{
    const {headX:x,headY:y,angle,turn}=f
    // The resting pose has a slight tilt at the chin. Keep the
    // shoulder and hair springs relative to that pose.
    transform(head,move(x-1.5,y)+rotate(angle-5.55,160,208))
    transform(features,move(turn,0))
    transform(overlap,move(turn,0))
    transform(body,move(.25*x,f.shoulders)+rotate(.12*angle,160,280))
    transform(mane,move(x,y)+rotate(angle,160,183)+rotate(f.far-.97*angle,160,91))
    for(const [i,node] of locks.entries()){
      const side=i?-1:1
      transform(node,rotate(side*(f.near-.75*angle)+f.fan,100,122))
      const trail=side*(f.near-f.far)
      bend[i](.87*trail+f.fan,Math.max(-12,Math.min(12,side*(f.near-f.tip)*2.4+1.5*f.fan)))
      transform(back[i],rotate(side*(f.near-f.far)+f.fan,75,107))
      transform(fine[i],rotate(side*(f.far-.87*angle+f.wisp*.34)+f.fan,89,119))
    }
    fringe.forEach(({node,x},i)=>{
      const lag=(i%3===1?f.wisp:f.fringe)-.42*angle
      transform(node,rotate(lag*(.68+.1*(i%4))+(160-x)*f.fan*.012,x,48))
    })
    eyes.forEach(render=>render(f))
    mouth(f)
    opacity(flush,f.blush*.61)
    cheeks.forEach(node=>opacity(node,f.blush))
    if(arms){
      lift(arms,f.crossed,7)
      lift(book,f.book,-6)
      lift(cube,f.cube,6)
      opacity(heart,f.happy)
      transform(heart,move(243,53-6*f.happy+f.breath*2)+scale(.4+.6*f.happy))
      opacity(huff,f.crossed)
      transform(huff,move(243,47)+scale(.5+.5*f.crossed))
      opacity(sleep,f.rest)
      transform(sleep,move(0,f.breath*2))
    }
  }
}

export function attachStarlight(root:SVGSVGElement){
  const motion=new StarlightMotion(), render=bindPortrait(root)
  let input:MotionInput, frame=0, pointer:Point|null=null
  function forget(){pointer=null}
  function track(e:PointerEvent){
    if(!input||input.still||!e.isPrimary||e.pointerType==='touch'||document.hidden)return
    const matrix=root.getScreenCTM()
    if(matrix) pointer=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse())
  }
  function tick(now:number){
    frame=0
    render(motion.step(input,pointer,now))
    if(!input.still&&!document.hidden)frame=requestAnimationFrame(tick)
  }
  function sync(){
    if(input.still||document.hidden){
      cancelAnimationFrame(frame)
      frame=0
      forget()
      render(motion.step({...input,still:true},null,performance.now()))
    }else if(!frame)tick(performance.now())
  }
  window.addEventListener('pointermove',track,{passive:true})
  window.addEventListener('blur',forget)
  document.documentElement.addEventListener('pointerleave',forget)
  document.addEventListener('visibilitychange',sync)
  return {
    set(next:MotionInput){input=next;sync()},
    dispose(){
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove',track)
      window.removeEventListener('blur',forget)
      document.documentElement.removeEventListener('pointerleave',forget)
      document.removeEventListener('visibilitychange',sync)
    }
  }
}
