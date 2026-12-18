import type {Reaction, Swing} from './gestures'
import type {resolveExpression} from './expression'

export type Point={x:number;y:number}
export type MotionInput=ReturnType<typeof resolveExpression> & {
  reaction:Reaction; activity:string; speaking:boolean; work:string|null; still:boolean
  swing?:Swing; tap:number
}
const {sin,cos,PI,exp,min,max}=Math
const clamp=(n:number,a=0,b=1)=>min(b,max(a,n))
const ease=(n:number)=>clamp(n)**2*(3-2*clamp(n))
const pulse=(t:number,up:number,hold:number,down:number)=>ease(t/up)*(1-ease((t-up-hold)/down))

// Gaze is an ellipse in face coordinates. A diagonal look cannot move the
// pupil all the way to both the upper lid and the outside corner.
export function gazeAt(point:Point,tilt:number){
  const a=tilt*PI/180
  const x=point.x-152, y=point.y-141
  const u=(x*cos(a)+y*sin(a))/107
  const v=(y*cos(a)-x*sin(a))/125
  const length=Math.sqrt(.72+u*u+v*v)
  return {x:5.6*u/length,y:3.85*v/length}
}

// A spring retains its velocity when the goal changes. Small substeps keep
// the lag between the fringe and the ends of the hair stable on slow frames.
class Spring {
  value=0
  velocity=0
  follow(goal:number,freq:number,damping:number,dt:number){
    if(!dt){this.value=goal;this.velocity=0;return goal}
    const n=Math.ceil(dt*180), step=dt/n
    for(let i=0;i<n;i++){
      this.velocity+=((goal-this.value)*freq*freq-2*damping*freq*this.velocity)*step
      this.value+=this.velocity*step
    }
    return this.value
  }
}

export class StarlightMotion {
  private last=-Infinity
  private time=0
  private nextBlink=2.7
  private blinkAt=-Infinity
  private reaction:Reaction='idle'
  private began=0
  private tapped=-Infinity
  private tap=0
  private channels=new Map<string,Spring>()
  private previous={x:0,y:0,angle:0}
  private headVelocity=0
  private riseVelocity=0

  step(input:MotionInput,pointer:Point|null,now:number){
    const {pose,intensity,reaction:r,still}=input
    const gap=now-this.last
    const snap=still||gap>220||gap<0
    const dt=snap?0:min(.075,max(.0001,gap/1000))
    this.last=still?-Infinity:now
    const t=this.time+=dt
    if(snap||r!==this.reaction){
      this.began=t
      this.reaction=r
    }
    if(input.tap!==this.tap){this.tap=input.tap;this.tapped=t}
    if(snap){
      this.blinkAt=this.tapped=-Infinity
      this.nextBlink=t+2.7
      this.headVelocity=this.riseVelocity=0
      if(input.swing)Object.assign(input.swing,{angle:0,velocity:0,target:0,lift:0,lastMove:-Infinity})
    }
    const follow=(name:string,goal:number,freq=26,damping=.93)=>{
      let spring=this.channels.get(name)
      if(!spring) this.channels.set(name,spring=new Spring())
      return spring.follow(goal,freq,damping,dt)
    }
    const idle=r==='idle', pat=r==='pat', shy=r==='flustered', pout=r==='pout'
    const held=r==='held', land=r==='land', startle=r==='surprise'||held
    const active=idle&&!input.work&&!input.speaking
    const sleeping=active&&input.activity==='Resting'
    const reading=active&&input.activity==='Reading'
    const playing=active&&input.activity==='Playing'
    const curious=r==='curious'||(idle&&input.work==='thinking')
    const age=t-this.began
    const kick=still?0:pulse(t-this.tapped,.065,.018,.21)
    if(t>this.nextBlink&&!pat&&!held&&!sleeping&&age>.45){
      this.blinkAt=t
      this.nextBlink=t+3.75+1.25*sin(t*1.73)
    }
    const blink=still?0:pulse(t-this.blinkAt,.089,.022,.155)
    const breathe=still?0:sin(t*1.52)+.16*sin(t*3.04-.7)
    const rest=follow('rest',+sleeping,9)
    const happy=follow('happy',+pat,17)
    const crossed=follow('crossed',+pout,15)
    const book=follow('book',+reading,15), cube=follow('cube',+playing,15)
    const landPulse=land&&!still?pulse(age,.07,.02,.135)-.43*pulse(age-.19,.11,0,.21):0
    const tapping=pat&&!still?sin(age*5.3):0
    const recoil=pout&&!still?sin(age*22)*exp(-age*5):0
    const look=pointer&&!still?gazeAt(pointer,this.previous.angle-5.55):null
    const reach=look?1:0
    const x=look?.x??0, y=look?.y??0
    const tracking=idle&&!sleeping&&!reading&&!playing?1:curious ? .8:shy||pout ? .24:0
    const drift=still?0:.55*sin(t*.91)+.26*sin(t*1.87)
    // A startled intake softens, then she checks the pointer again.
    // The peek during a pout starts with the eyes before the head returns.
    const peek=still?0:pout?pulse(age-.72,.22,.48,.54):shy?ease((age-.55)/.42):0
    const soften=!still&&r==='surprise'?ease((age-.31)/.71):0
    const scanning=reading&&!still?2.8*(2*((t*.39)%1)-1):0
    const gazeX=follow('gazeX',x*(tracking+.54*peek+.7*soften)+(idle?(pose.x??0)*.32*(1-.8*reach):0)+
      (shy?3.4*(1-peek):pout?-2.6*(1-peek):reading?scanning:(1-reach)*drift),look?37:17)
    const gazeY=follow('gazeY',y*(tracking+.56*peek+.7*soften)+(reading||playing?3.2:shy?2.2*(1-peek):pout?-.8*(1-peek):idle?(pose.y??0)*.27*(1-.8*reach):0),look?36:17)
    input.swing?.step(now,dt*1000)
    const swing=input.swing?.angle??0, lift=follow('lift',input.swing?.lift??0,30)
    const incline=curious?-6.2:pout?5-1.8*peek:shy?-4.5+1.7*peek:pat?1.2:reading?2.7:sleeping?-7:idle?(pose.tilt??0)*intensity:0
    const angle=follow('angle',incline+x*(pat?1.34:.44*tracking)+drift+.47*breathe+2.4*recoil+1.35*tapping,15,.76)-.48*swing
    const headX=follow('headX',x*(pat?1.28:.62*tracking)+1.4*drift+recoil*3,15)-.18*swing
    const dip=startle?-3.2+3.2*soften:pat?-2.3+1.6*tapping:shy?4.5:pout?2:reading?4:sleeping?7:idle?(pose.drop??0)*.23:0
    const headY=follow('headY',dip+.52*y*tracking+1.55*breathe-3.8*kick+8*landPulse,23,.79)-.43*lift
    const shoulders=follow('shoulders',.94*breathe-1.6*happy-2.7*crossed-1.9*kick+4*landPulse+1.4*rest,17,.86)
    const turn=follow('turn',tracking*x*.63+(shy?2:pout?-1.9:0),14)
    const closed=clamp(follow('closed',pat||sleeping?1:land&&age<.14&&!still ? .88:0,sleeping?10:pat?24:31))
    const lid=follow('lid',startle?-.4+.41*soften:pout ? .43-.12*peek:shy ? .23-.12*peek:reading ? .26:curious?-.09:idle?(pose.lid??0)*intensity:0,29)
    const brow=follow('brow',pout?-5.8:shy?4.1:pat?2:idle?(pose.brow??0)*.19:0)
    const arch=follow('arch',startle?5:pout?-1:idle?(pose.arch??0)*.18:0)
    const uneven=follow('uneven',curious?1:idle?(pose.asymmetry??0):0)
    const smile=follow('smile',pat ? .98:shy?-.4+.45*peek:pout?-.71:startle||curious ? .36*soften:idle?(pose.smile ?? -.12)*intensity:.16,pat?21:16)
    const open=follow('open',startle ? .95-.9*soften:curious ? .44:idle&&!sleeping?max((pose.part??0)*intensity,input.speaking ? .4:0):0,28)
    const purse=follow('purse',startle ? .88-.84*soften:pout ? .62:curious ? .72:idle?(pose.purse??0):0)
    const blush=follow('blush',pat||shy ? .92:pout ? .74:startle ? .33:.19+.6*(pose.blush??0)*intensity,pat||shy?14:10)
    const tears=follow('tears',idle?(pose.tears??0):0,10)
    const shine=follow('shine',startle||curious?1:idle?(pose.shine??0):0)
    const skew=follow('skew',idle?(pose.skew??0):0)

    // Take the velocity at the roots, including rotation about the neck.
    // Smooth the derivative before driving independent lengths of hair.
    if(dt){
      const weight=1-exp(-dt*24)
      const dx=headX-this.previous.x+1.45*(angle-this.previous.angle)
      this.headVelocity+=weight*(clamp(dx/dt,-210,210)-this.headVelocity)
      this.riseVelocity+=weight*(clamp((headY-this.previous.y)/dt,-145,145)-this.riseVelocity)
    }
    this.previous={x:headX,y:headY,angle}
    const wind=this.headVelocity*.028+.13*swing
    const spread=this.riseVelocity*.018+.12*lift
    const fringe=follow('fringe',wind+.21*angle,23,.52)
    const wisp=follow('wisp',wind*1.2+.24*angle+.3*drift,17,.49)
    const near=follow('near',wind*.72+.36*angle,13,.59)
    const far=follow('far',wind*.67+.48*angle+.42*drift,9.5,.55)
    const tip=follow('tip',wind*.63+.45*angle+.56*drift,7,.57)
    const fan=follow('fan',spread+.34*breathe,12,.52)
    return {headX,headY,angle,turn,shoulders,fringe,wisp,near,far,tip,fan,
      gazeX,gazeY,lid,closed:max(closed,blink),brow,arch,uneven,smile,open,purse,blush,
      tears,shine,skew,happy,crossed,book,cube,rest,breath:breathe}
  }
}

export type Frame=ReturnType<StarlightMotion['step']>
