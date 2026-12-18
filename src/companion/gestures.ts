export type Reaction = 'idle'|'surprise'|'curious'|'flustered'|'pout'|'pat'|'held'|'land'
export const holdMs = 260

export function onCrown(x:number,y:number) {
  return ((x-146)/85)**2 + ((y-109)/95)**2 <= 1 && y<124
}

// A pass on the way to the speech bubble shouldn't count as a stroke.
export class Stroke {
  start = NaN
  turn = NaN
  last = -Infinity
  sample(x:number,now:number) {
    if(now-this.last>450) this.start=this.turn=x
    this.last=now
    const direction=Math.sign(this.turn-this.start)
    if(!direction || (x-this.turn)*direction>0) this.turn=x
    if(Math.abs(this.turn-this.start)>=14 && (this.turn-x)*direction>=7){
      this.start=this.turn
      this.turn=x
      return true
    }
    if(Math.abs(this.turn-this.start)<14 && (x-this.start)*direction<0) {
      this.start=this.turn
      this.turn=x
    }
    return false
  }
}

export class Teasing {
  count=0
  last=-Infinity
  tap(now:number):Reaction {
    const cooled=now-this.last>=4000?this.count:Math.floor((now-this.last)/1250)
    this.count=Math.min(5,1+Math.max(0,this.count-cooled))
    this.last=now
    return this.count===1?'surprise':this.count===2?'curious':this.count<5?'flustered':'pout'
  }
  soothe(){this.count=0}
}

const clamp=(n:number,max:number)=>Math.max(-max,Math.min(max,n))

// Screen deltas remain meaningful while the native window follows the cursor.
// A positive value tips the portrait to the left as the grip moves right.
export class Swing {
  angle=0
  velocity=0
  target=0
  lift=0
  lastMove=-Infinity
  move(dx:number,dy:number,now:number) {
    const dt=Math.max(8,Math.min(50,now-this.lastMove))
    this.target=clamp(18*dx/dt,18)
    this.lift=clamp(5*dy/dt,7)
    this.lastMove=now
  }
  step(now:number,elapsed:number) {
    const dt=Math.max(0,Math.min(.04,elapsed/1000))
    if(now-this.lastMove>55) this.target=0
    this.velocity+=(185*(this.target-this.angle)-16*this.velocity)*dt
    this.angle=clamp(this.angle+this.velocity*dt,20)
    this.lift*=Math.exp(-9*dt)
  }
  release(){this.target=0;this.lastMove=-Infinity}
}
