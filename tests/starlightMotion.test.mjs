import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolveExpression} from '../src/companion/expression.ts'
import {Swing} from '../src/companion/gestures.ts'
import {gazeAt,StarlightMotion} from '../src/companion/starlightMotion.ts'

const neutral={...resolveExpression('neutral_listening'),reaction:'idle',activity:'Listening',
  work:null,speaking:false,still:false,tap:0}
const right={x:290,y:141}, left={x:30,y:141}

// Advance the same simulated clock for every gesture, including interruptions.
function portrait(interval=16){
  const rig=new StarlightMotion()
  let now=0
  rig.step(neutral,null,now)
  return (frames,patch={},pointer=null)=>{
    let frame
    for(let i=0;i<frames;i++) frame=rig.step({...neutral,...patch},pointer,now+=interval)
    return frame
  }
}

test('gaze follows the rotated face and stays inside an ellipse at the corners',()=>{
  const center={x:152,y:141}
  assert.deepEqual(gazeAt(center,0),{x:0,y:0})
  assert.ok(gazeAt(left,0).x<0 && gazeAt(right,0).x>0)
  assert.ok(gazeAt({x:160,y:10},0).y<0 && gazeAt({x:160,y:300},0).y>0)
  assert.ok(gazeAt(right,15).y<0 && gazeAt(right,-15).y>0)
  const maxX=gazeAt({x:1e6,y:center.y},0).x, maxY=gazeAt({x:center.x,y:1e6},0).y
  assert.ok(maxX>0 && maxX<10 && maxY>0 && maxY<8)
  for(const x of [-1e4,1e4])for(const y of [-1e4,1e4]){
    const look=gazeAt({x,y},0)
    assert.ok(Math.hypot(look.x/maxX,look.y/maxY)<=1.001)
  }
})

test('gaze reverses gradually and relaxes into the underlying idle pose on leave',()=>{
  const step=portrait(), idle=portrait()
  const aimed=step(20,{},right)
  assert.ok(aimed.gazeX>1)
  assert.ok(step(1,{},left).gazeX>0)
  const reversed=step(20,{},left)
  assert.ok(reversed.gazeX< -1)
  const leaving=step(1)
  assert.ok(leaving.gazeX>reversed.gazeX && leaving.gazeX<0)
  assert.ok(Math.abs(step(55).gazeX-idle(97).gazeX)<.1)
})

test('interrupting a pout with a pat blends the arms, smile and lids both ways',()=>{
  const step=portrait()
  const pout=step(40,{reaction:'pout'})
  assert.ok(pout.crossed>.9 && pout.smile<0)
  const first=step(1,{reaction:'pat'})
  assert.ok(first.crossed>.5 && first.smile<0 && first.closed<.5)
  const content=step(40,{reaction:'pat'})
  assert.ok(content.crossed<.1 && content.smile>0 && content.closed>.9)
  const release=step(1)
  assert.ok(release.closed>.5 && release.happy>.5)
  const idle=step(40)
  assert.ok(idle.closed<.1 && idle.happy<.1 && idle.smile<content.smile)
})

test('long hair trails the fringe and then settles at different frame rates',()=>{
  for(const interval of [8,16,32]){
    const step=portrait(interval), idle=portrait(interval)
    // Compare with a second portrait to subtract the breathing motion.
    function delta(ms,point){
      const n=ms/interval
      const a=step(n,{},point), b=idle(n)
      return {fringe:a.fringe-b.fringe,far:a.far-b.far}
    }
    const moving=delta(160,right)
    assert.ok(Math.abs(moving.fringe)>Math.abs(moving.far))
    const release=delta(96,null)
    assert.ok(Math.abs(release.far)>Math.abs(moving.far))
    const settled=delta(1280,null)
    assert.ok(Math.abs(settled.fringe)<.1 && Math.abs(settled.far)<.1)
  }
})

test('a long frame gap clears drag inertia and stale reactions before resuming',()=>{
  const rig=new StarlightMotion(), swing=new Swing()
  rig.step(neutral,null,0)
  for(let t=16;t<=320;t+=16){
    swing.move(24,10,t)
    rig.step({...neutral,reaction:'held',swing},right,t)
  }
  assert.ok(swing.angle>0)
  const resumed=rig.step({...neutral,swing},null,8000)
  assert.equal(swing.angle,0)
  assert.equal(swing.velocity,0)
  assert.ok(resumed.open<.1 && Math.abs(resumed.angle)<3)
  for(const t of [8000,7980,7996]){
    assert.ok(Object.values(rig.step({...neutral,swing},null,t)).every(Number.isFinite))
  }
})

test('reduced motion preserves facial feedback without cursor or idle animation',()=>{
  const step=portrait()
  step(15,{},right)
  const still={still:true,reaction:'pat'}
  const pat=step(1,still,left)
  assert.ok(pat.closed>.9 && pat.smile>0)
  assert.deepEqual(step(200,still,right),pat)
  const pout=step(1,{...still,reaction:'pout'})
  assert.ok(pout.smile<0 && pout.crossed>.9)
  assert.ok(step(30,{},right).gazeX>1)
})
