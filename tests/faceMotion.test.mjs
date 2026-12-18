import test from 'node:test'
import assert from 'node:assert/strict'
import { faceMotion } from '../src/room/three/faceMotion.ts'
import { resolveExpression } from '../src/companion/expression.ts'

const names = `neutral_listening joy_happy sad anger_frustration confused curious_interested
  surprise thinking affection blushing celebrating crying_tearful disgust embarrased_shy
  encouraging excited_enthusiastic fear_nervous focused_determined joking listening_deeply
  love playful_cheeky pleased_smug polite_smile relieved sarcastic skeptical_unimpressed
  sleepy_tired supportive thinking_hard`.split(/\s+/)
const at = (clip = 'SeatedIdle', clipProgress = 0, work = null) => ({ clip, clipProgress, work })
const get = (name, activity = at(), emotions) =>
  faceMotion()(activity, resolveExpression(name, emotions), 0, true)

test('all portrait expressions are distinct, bounded and alias-compatible in 3D', () => {
  const unique = new Set()
  for (const name of names) {
    assert.ok(resolveExpression(name).known)
    const pose = get(name)
    for (const [channel, value] of Object.entries(pose)) {
      assert.ok(Number.isFinite(value) && Math.abs(value) <= 1, name + ' ' + channel)
    }
    unique.add(JSON.stringify(pose))
  }
  assert.equal(unique.size, names.length)
  assert.deepEqual(get(' Happy '), get('joy_happy'))
  assert.deepEqual(get('embarrassed shy'), get('embarrased_shy'))
  assert.deepEqual(get('unknown'), get('neutral_listening'))
  assert.deepEqual(get('__proto__'), get('neutral_listening'))
  assert.ok(get('sad').brow > 0 && get('angry').brow < 0)
  assert.ok(get('joy_happy').smile > get('polite_smile').smile)
  assert.ok(get('surprised').part > get('happy').part)
  const faint = get('affection', at(), { love: { min: -20, max: 20, value: -20 } })
  const strong = get('affection', at(), { love: { min: -20, max: 20, value: 20 } })
  assert.ok(faint.smile > 0 && strong.smile > faint.smile && strong.blush > faint.blush)
})

test('changes to eyes lead the mouth and warmth, with smooth interruption and no polling restart', () => {
  const step = faceMotion()
  step(at(), resolveExpression('neutral'), 0, false)
  const joy = resolveExpression('happy')
  const early = { ...step(at(), joy, .09, false) }
  assert.ok(early.arch / get('happy').arch > early.smile && early.smile > early.blush / .69)
  const paused = { ...step(at(), resolveExpression('sad'), 0, false) }
  assert.deepEqual(paused, early)
  let previous = paused
  for (let frame = 0; frame < 90; frame++) {
    const after = { ...step(at(), resolveExpression('sad'), 1/60, false) }
    assert.ok(Math.abs(after.smile - previous.smile) < .16)
    assert.ok(Math.abs(after.tilt - previous.tilt) < .006)
    previous = after
  }
  assert.ok(Math.abs(previous.smile - get('sad').smile) < .001)
  const frozen = { ...step(at(), joy, 0, false) }
  for (let n = 0; n < 60; n++) assert.deepEqual(step(at(), joy, 0, false), frozen)
})

test('animation timings remain close between 24, 60 and 144 Hz', () => {
  const sample = fps => {
    const step = faceMotion()
    const frames = []
    step(at(), resolveExpression('neutral'), 0, false)
    for (let i = 0; i < 3*fps; i++) {
      const name = i < fps ? 'joy_happy' : i < 2*fps ? 'sad' : 'confused'
      const f = step(at(), resolveExpression(name), 1/fps, false)
      if ((i+1) % (fps/4) === 0) frames.push({ ...f })
    }
    return frames
  }
  const reference = sample(60)
  for (const rate of [24, 144]) {
    sample(rate).forEach((actual, i) => {
      for (const key in reference[i]) {
        const error = Math.abs(actual[key] - reference[i][key])
        assert.ok(error < .008, `${rate} Hz ${i} ${key} error ${error}`)
      }
    })
  }
})

test('reduced motion, rest, reading and returning from sleep', () => {
  const step = faceMotion()
  const excited = resolveExpression('celebrating')
  const read = at('ReadLoop')
  const page = { ...step(read, excited, 0, true) }
  assert.ok(page.y < 0 && page.blink === 0)
  for (let i = 0; i < 120; i++) assert.deepEqual(step(read, excited, 1/24, true), page)
  const idle = get('celebrating')
  assert.ok(Math.abs(page.tilt) < Math.abs(idle.tilt))
  const halfway = get('celebrating', at('LieDown', .87))
  assert.ok(halfway.blink > 0 && halfway.blink < 1 && halfway.tilt === 0)
  for (const name of names) {
    const lying = get(name, at('LyingIdle'))
    assert.equal(lying.blink, 1)
    for (const [key, value] of Object.entries(lying)) {
      if (key !== 'blink') assert.ok(value === 0, name + ' ' + key)
    }
  }
  assert.ok(get('happy', at('GetUp', .4)).blink === 0)
  assert.ok(get('neutral', at('TelekinesisLoop')).x < 0)
  let closed = 0
  for (let i = 0; i < 180; i++) if (step(at(), excited, 1/60, false).blink > .96) closed++
  assert.ok(closed >= 1 && closed <= 5)
  assert.deepEqual(step(at(), excited, 1/60, true), idle)
})
