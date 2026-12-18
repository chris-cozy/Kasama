import {test} from 'node:test'
import assert from 'node:assert/strict'
import {onCrown,Stroke,Teasing,Swing} from '../src/companion/gestures.ts'

test('tap stages saturate, cool down with elapsed time, and clear on headpats',()=>{
  const taps=new Teasing()
  assert.deepEqual([0,140,280,430,550,660].map(t=>taps.tap(t)),
    ['surprise','curious','flustered','flustered','pout','pout'])
  assert.equal(taps.tap(3300),'flustered')
  assert.equal(taps.tap(12000),'surprise')
  taps.tap(12200)
  taps.soothe()
  assert.equal(taps.tap(12300),'surprise')
})

test('petting requires a reversal on the crown, ignoring flybys and stale samples',()=>{
  assert.ok(onCrown(120,60))
  assert.ok(!onCrown(120,125))
  assert.ok(!onCrown(20,60))
  const stroke=new Stroke()
  const samples=[80,95,125,123,115,95,115]
  assert.deepEqual(samples.map((x,i)=>stroke.sample(x,i*34)),[false,false,false,false,true,false,true])
  assert.equal(stroke.sample(72,2000),false)
})

test('drag inertia follows direction, stays bounded and settles after release',()=>{
  for(const interval of [8,16,33,90]){
    const swing=new Swing()
    for(let t=0;t<550;t+=interval){
      swing.move(90,100,t)
      swing.step(t,interval)
      assert.ok(Math.abs(swing.angle)<=26 && Math.abs(swing.lift)<=7)
    }
    assert.ok(swing.angle>10)
    for(let t=550;t<1100;t+=interval){
      swing.move(-90,0,t)
      swing.step(t,interval)
    }
    assert.ok(swing.angle< -10)
    swing.release()
    for(let t=1100;t<3500;t+=interval)swing.step(t,interval)
    assert.ok(Math.abs(swing.angle)<.1)
  }
})
