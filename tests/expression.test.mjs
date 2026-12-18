import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolveExpression, reactionStart} from '../src/companion/expression.ts'

test('the selected expression wins over conflicting emotions in either agent schema',()=>{
  const sad=resolveExpression('sad',{joy:100,sadness:0})
  assert.ok(sad.pose.smile<0)
  assert.equal(sad.intensity,resolveExpression('sad',{sadness:0}).intensity)
  const delighted=resolveExpression('joy_happy',{joy:100})
  assert.equal(delighted.intensity,resolveExpression('joy_happy',{happiness:{value:5,min:-5,max:5}}).intensity)
  assert.ok(delighted.intensity>resolveExpression('joy_happy',{joy:0}).intensity)
  assert.equal(resolveExpression('embarrased_shy').pose,resolveExpression('embarrassed_shy').pose)
  assert.equal(resolveExpression('unrecognized',{anger:100}).pose,resolveExpression('neutral_listening').pose)
})

test('react once at the edge of a live pose change, never on polls or restoration',()=>{
  const live={visible:true,still:false,connected:true,activity:'Listening',wave:false}
  const before={...live,...resolveExpression('neutral_listening')}
  const after={...live,...resolveExpression('anger_frustration',{anger:42})}
  const poll={...live,...resolveExpression('anger_frustration',{anger:67})}
  assert.equal(reactionStart(undefined,before,0,-Infinity),-Infinity)
  const start=reactionStart(before,after,3,-Infinity)
  assert.equal(start,3)
  assert.equal(reactionStart(after,poll,33,start),3)
  for(const pause of [{visible:false},{connected:false},{still:true},{activity:'Resting'},{wave:true},{known:false}]){
    assert.equal(reactionStart(before,{...after,...pause},4,start),-Infinity)
    assert.equal(reactionStart({...before,...pause},after,5,start),-Infinity)
  }
})
