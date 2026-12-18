import {test} from 'node:test'
import assert from 'node:assert/strict'
import {embodiment} from '../src/shared/activity.ts'

const playing = {enabled:true, server_time:100, phase:'playing',
  play:{status:'playing',active_since:96,duration:120,elapsed:4,suspended:false}}

test('play follows server time through suspension and a later reconnect',()=>{
  let now=105
  const view = room => embodiment(room,true,()=>now)
  const initial=view(playing)
  assert.equal(initial.activity,'Playing')
  assert.equal(initial.playSeconds(),9)
  const suspended=view({...playing,play:{...playing.play,elapsed:9,suspended:true,active_since:null}})
  now=280
  assert.equal(suspended.playSeconds(),9)
  assert.equal(view({...playing,paused:true}).playSeconds(),4)
  const resumed=view({...playing,server_time:279,play:{...playing.play,elapsed:10,active_since:278}})
  assert.equal(resumed.playSeconds(),11)
  now=900
  assert.equal(resumed.playSeconds(),120)
})

test('an active conversation freezes movement, thoughts leave it running, and stale indicators expire',()=>{
  const signal=(kind,expires_at)=>embodiment({...playing,active_work:{kind,expires_at}},true,()=>102)
  assert.equal(signal('conversation',103).playSeconds(),4)
  assert.equal(signal('thinking',103).playSeconds(),6)
  assert.equal(signal('conversation',101).work,null)
})

test('room poses are authoritative and unavailable rooms have no work signal',()=>{
  for(const phase of ['reading','contemplating']) {
    const reading=embodiment({...playing,phase},true,()=>100)
    assert.equal(reading.activity,'Reading')
    assert.equal(reading.work,null)
  }
  assert.equal(embodiment({...playing,resting:true},true,()=>100).activity,'Resting')
  for (const s of [embodiment(playing,false,()=>100),embodiment({...playing,enabled:false},true,()=>100),
    embodiment(null,true,()=>100)]) {
    assert.equal(s.activity,'Listening')
    assert.equal(s.work,null)
    assert.equal(s.playSeconds(),0)
  }
})
