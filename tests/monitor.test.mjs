import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {dragMonitor,forward,roomCameras,turnMonitor} from '../src/room/three/MonitorView.ts'

const meta=JSON.parse(readFileSync(new URL('../public/room/manifest.json',import.meta.url)))
const split={width:1360,height:860,x:41,y:95,w:775,h:731}
const stacked={width:720,height:860,x:8,y:70,w:704,h:273}
const seat={seated:true, x:-1.1, z:0}
const bed={lying:true, atBed:true, x:.77, z:-.35}
const hip=new Vector3(.77,.6,-.35)

test('Monitor looks level out of the CRT in the visible part of each layout',()=>{
  const camera=roomCameras(meta)
  for(const frame of [split,stacked,{width:720,height:520,x:22,y:56,w:330,h:443}]){
    const view=camera(frame,seat,hip,true,false,0)
    assert.deepEqual(view.position.toArray(),meta.monitor.eye)
    const straight=new Vector3(1,0,0)
    assert.ok(view.getWorldDirection(new Vector3()).distanceTo(straight)<1e-9)
    const pt=straight.add(view.position).project(view)
    assert.ok(Math.abs((1+pt.x)*frame.width/2-(frame.x+frame.w/2))<1e-6)
    assert.ok(Math.abs((1-pt.y)*frame.height/2-(frame.y+frame.h/2))<1e-6)
  }
})

test('Dragging is bounded, reverses at the limits, and respects magnification',()=>{
  const edge=dragMonitor(forward,-10000,10000,split,false)
  assert.deepEqual(edge,{yaw:25,pitch:14})
  assert.deepEqual(dragMonitor(edge,10000,-10000,split,true),{yaw:-25,pitch:-18})
  const back=dragMonitor(edge,1,-1,split,false)
  assert.ok(back.yaw<edge.yaw && back.pitch<edge.pitch)
  assert.ok(dragMonitor(forward,-20,0,split,true).yaw<dragMonitor(forward,-20,0,split,false).yaw)
})

test('Monitor retains manual aim through activities, zoom and still frames, leaving isometric independent',()=>{
  const camera=roomCameras(meta)
  const look=turnMonitor(forward,21,-14)
  const view=camera(split,seat,hip,true,false,0,look)
  const direction=view.getWorldDirection(new Vector3())
  assert.ok(direction.y<0 && direction.z>0)
  const projection=view.projectionMatrix.clone()
  for(const pose of [bed,{...seat,playing:true},{...seat,seated:false,x:0,z:1}]){
    camera(split,pose,hip,true,false,.05,look)
    assert.ok(view.projectionMatrix.equals(projection))
    assert.ok(view.getWorldDirection(new Vector3()).equals(direction))
  }
  camera(split,bed,hip,true,true,0,look)
  assert.ok(view.getWorldDirection(new Vector3()).equals(direction))
  assert.ok(!view.projectionMatrix.equals(projection))
  const iso=camera(split,seat,hip,false,false,0,look)
  assert.ok(iso.isOrthographicCamera)
  const isoRotation=iso.quaternion.clone()
  assert.ok(camera(split,seat,hip,false,false,0,forward).quaternion.equals(isoRotation))
})

test('The default crop fits the seated reach and the open book outside chat', () => {
  const camera=roomCameras(meta)
  const compact={width:720,height:520,x:22,y:56,w:330,h:443}
  // Extremes from evaluating the skinned vertices over complete seated loops.
  // X is to screen right and Y is down, both in focal lengths at the glass.
  for (const frame of [compact,split,stacked]) {
    for (const [clip,right,down] of [['TelekinesisLoop',1.49,1.5],['ReadLoop',.55,1.07],['ReflectLoop',.64,1.12]]) {
      const pose={...seat,clip,playing:clip==='TelekinesisLoop'}
      const view=camera(frame,pose,hip,true,false,0)
      assert.deepEqual(view.position.toArray(),meta.monitor.eye)
      assert.ok(view.getWorldDirection(new Vector3()).distanceTo(new Vector3(1,0,0))<1e-9)
      for (const [x,y] of [[right,down],[-.21,-.28],[pose.playing?-.37:-.64,.83]]) {
        const q=new Vector3(1,-y,x).add(view.position).project(view)
        const px=(1+q.x)*frame.width/2-frame.x
        const py=(1-q.y)*frame.height/2-frame.y
        assert.ok(Math.min(px,py,frame.w-px,frame.h-py)>8,clip+' outside '+frame.w+' × '+frame.h)
      }
    }
  }
})

test('Interrupting a reach preserves framing continuity and manual aim', () => {
  let reach=0
  const camera=roomCameras(meta,{TelekinesisLoop:{isScheduled:()=>true,getEffectiveWeight:()=>reach}})
  const view=camera(split,seat,hip,true,false,0)
  const start=view.projectionMatrix.clone()
  for (let i=0;i<30;i++) {
    const previous=view.view.offsetX
    reach=i<19?i/28:(30-i)/18
    camera(split,{...seat,playing:i<19},hip,true,false,1/60)
    assert.ok(Math.abs(view.view.offsetX-previous)<14)
  }
  assert.ok(!view.projectionMatrix.equals(start))
  const crop=view.projectionMatrix.clone()
  const look=turnMonitor(forward,5,1)
  reach=0
  for (let i=0;i<30;i++) {
    camera(split,seat,hip,true,false,1/60,look)
    assert.ok(view.projectionMatrix.equals(crop))
  }
  camera(split,seat,hip,true,false,0,forward)
  assert.ok(view.projectionMatrix.equals(start))
})
