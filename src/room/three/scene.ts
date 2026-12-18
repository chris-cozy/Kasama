import { roomActions, reachOverDesk } from './actions'
import { portrait } from './portrait'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { bookGrip, transfer } from './props'
import { walkBlend } from './gait'
import { dragMonitor, forward, measureFrame, roomCameras, turnMonitor, type MonitorLook } from './MonitorView'
import { poseAt, type Manifest, type View } from './layout'

type Options = { manifest?: string, embedded?: boolean }

function requireNode(root: T.Object3D, name: string) {
  const node = root.getObjectByName(name)
  if (!node) throw Error('Missing room node: ' + name)
  return node
}

function lightRoom(scene: T.Scene, meta: Manifest) {
  scene.add(new T.HemisphereLight(0xfff6ec, 0xe6d8db, 1.65))
  const key = new T.DirectionalLight(0xffdfc2, 1.63)
  key.position.set(2.4, 6, 3.4)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.radius = 3
  key.shadow.normalBias = .009
  key.shadow.bias = -.00025
  Object.assign(key.shadow.camera, { left:-4, right:4, top:4, bottom:-4, near:.1, far:15 })
  key.shadow.camera.updateProjectionMatrix()
  scene.add(key)
  function point(at: number[], color: number, intensity: number, range: number) {
    const light = new T.PointLight(color, intensity, range)
    light.position.fromArray(at)
    scene.add(light)
    return light
  }
  // Broad sources light the nearby surfaces softly. Keep the light volumes
  // inside the room to avoid a bright specular spot on the glass itself.
  const windowLight = point(meta.lights.window, 0xb7caff, 1.52, 4.3)
  windowLight.decay = 1.25
  windowLight.position.x += .46
  point(meta.lights.lamp, 0xffb463, .74, 2.15).decay = 1.3
  point(meta.lights.bedside, 0xffaa57, 1.42, 2.65).decay = 1.48
  const crt = point(meta.monitor.eye, 0xe1eeff, 1.12, 1.75)
  crt.position.x += .16
  crt.decay = 1
  return point(meta.toy_rest, 0xffbd77, 0, .84)
}

function surfaceSetup(scene: T.Scene, shell: T.Object3D) {
  scene.traverse(node => {
    if (!(node instanceof T.Mesh)) return
    node.castShadow = node.receiveShadow = true
    // The face occupies its own primitive. Its cached standing bounds
    // miss the Monitor frustum after Jasmine sits or lies down.
    if (node instanceof T.SkinnedMesh) node.frustumCulled = false
    for (const material of Array.isArray(node.material) ? node.material : [node.material]) {
      // Keep the fine face and garment maps smooth in the Monitor close-up.
      if (node instanceof T.SkinnedMesh) {
        material.toneMapped = false
        material.color.multiplyScalar(material.name === 'JasmineFace' ? .62 : .83)
      }
      for (const texture of Object.values(material)) {
        if (texture instanceof T.Texture) {
          texture.magFilter = node instanceof T.SkinnedMesh ? T.LinearFilter : T.NearestFilter
          texture.minFilter = T.LinearMipMapLinearFilter
        }
      }
    }
  })
  // The ceiling and reverse walls complete the monitor view but must never
  // block the room's soft directional light or change shadows on camera swap.
  shell.traverse(node => { node.castShadow = false })
}

export function animateRoom(scene: T.Scene, meta: Manifest, assets: Awaited<ReturnType<GLTFLoader['loadAsync']>>[]) {
  const [room, model, journal, toy] = assets
  const chair = requireNode(room.scene, 'Chair')
  const shell = requireNode(room.scene, 'Cutaway')
  const rotation = chair.quaternion.clone()
  const up = new T.Vector3(0, 1, 0)
  surfaceSetup(scene, shell)
  const glow = lightRoom(scene, meta)
  const agent = model.scene, book = journal.scene, cube = toy.scene
  const walk = walkBlend(agent)
  const expression = portrait(agent)
  const mixer = new T.AnimationMixer(agent)
  const { clips, change, blend } = roomActions(mixer, model.animations)
  const [left, right] = meta.book_bones.map(name => requireNode(agent, name))
  const grip = bookGrip(book, left, right, meta)
  const carryBook = transfer(book, meta.book_rest, meta.chair.facing, 'book')
  const carryCube = transfer(cube, meta.toy_rest, .2, 'cube')
  const hip = requireNode(agent, 'mixamorigHips')
  const head = requireNode(agent, 'mixamorigHead')
  const palm = requireNode(agent, meta.play_hand)
  const reach = reachOverDesk(palm)
  const slider = requireNode(cube, 'Slider'), dial = requireNode(cube, 'Dial')
  const rest = dial.quaternion.clone(), origin = slider.position.x
  const buttons = cube.children.filter(n => n.name.startsWith('Button_')).map(node => ({ node, y:node.position.y }))
  const offset = new T.Vector3().fromArray(meta.play_offset)
  const focus = new T.Vector3()
  const cameras = roomCameras(meta, clips)
  let current = '', wasSeated = false, still = false, priorIdle = 0

  return (state: View, frame: ReturnType<typeof measureFrame>, dt: number, look: MonitorLook) => {
    const { s, screen, zoom } = state
    const pose = poseAt(meta, s)
    shell.visible = screen
    chair.quaternion.setFromAxisAngle(up, pose.swivel).multiply(rotation)
    chair.position.x = meta.chair.pivot[0] - pose.roll * Math.sin(meta.chair.exit)
    chair.position.z = meta.chair.pivot[2] - pose.roll * Math.cos(meta.chair.exit)
    agent.rotation.y = pose.yaw
    agent.position.set(pose.x, pose.y, pose.z)

    walk.restore()
    reach.restore()
    expression.restore()
    const action = clips[pose.clip]
    // Snap an in-flight crossfade to its final pose when motion is disabled.
    if (current !== pose.clip || (s.still && !still)) {
      // Carry the live idle pose into a departure. A mid-route reconnect
      // instead uses the exact server phase without an extra blend.
      priorIdle = pose.walk && current === 'Idle' ? clips.Idle.time : 0
      let seconds = 0
      if (wasSeated && pose.seated) {
        seconds = pose.playing || current === 'TelekinesisLoop' ? .62 : .52
      } else if (current === 'SeatedIdle' && pose.clip === 'StandUp' && !pose.clipProgress) {
        seconds = .3
      } else if (current === 'LyingIdle' && pose.clip === 'GetUp' && pose.clipProgress < .035) {
        seconds = .18
      }
      change(action, dt && !s.still ? seconds : 0)
      action.setLoop(pose.transition ? T.LoopOnce : T.LoopRepeat, pose.transition ? 1 : Infinity)
      action.clampWhenFinished = !!pose.transition
      current = pose.clip
      wasSeated = pose.seated
    }
    still = s.still
    blend(action, dt)
    const length = action.getClip().duration
    action.paused = s.still || !!pose.transition || pose.moving || pose.playing
      || s.status !== 'online' || !!s.room?.paused
    if (pose.transition) action.time = pose.clipProgress * length
    else if (s.still) action.time = 0
    else if (pose.playing) action.time = pose.seconds % length
    else if (pose.walk) action.time = pose.walk.time * length
    if (pose.walk) walk.mix(action, clips.Idle, pose.clipProgress, priorIdle)
    mixer.update(dt)
    reach.apply(clips.SeatedIdle, clips.TelekinesisLoop)
    expression.apply(pose, s.status === 'online' && !s.room?.paused ? dt : 0, s.still, s.agent)
    if (pose.walk) walk.apply(pose.walk, pose.clipProgress)

    const snap = s.still || !pose.seated || s.status !== 'online' || !!s.room?.paused
    grip.place(pose.holding, pose.yaw)
    carryBook(pose.holding, dt, snap)
    if (pose.playing) {
      const time = pose.seconds
      palm.getWorldPosition(cube.position)
      cube.position.add(offset)
      cube.position.y += Math.sin(time * 1.2) * .025
      cube.rotation.set(.2 * Math.sin(time * .5), time * .6, .15 * Math.cos(time * .7))
      slider.position.x = origin + Math.sin(time * 1.4) * .038
      dial.quaternion.copy(rest)
      dial.rotateY(time * 1.3)
      buttons.forEach(({ node, y }, i) => {
        node.position.y = y - Math.max(0, Math.sin(time * 2 - i)) ** 8 * .006
      })
    }
    const amount = carryCube(pose.playing, dt, snap)
    glow.intensity = .21 * amount
    glow.position.copy(cube.position)
    glow.position.y += .22
    glow.position.z += .16

    hip.getWorldPosition(focus)
    const camera = cameras(frame, pose, focus, screen, zoom, dt, look)
    return { camera, head, work: pose.work }
  }
}

function placeIndicator(element: HTMLElement, frame: ReturnType<typeof measureFrame>,
                        head: T.Object3D, camera: T.Camera, focus: T.Vector3) {
  head.getWorldPosition(focus)
  focus.y += .29
  focus.project(camera)
  const width = element.offsetWidth, height = element.offsetHeight
  const x = (1 + focus.x) * frame.width / 2
  const y = (1 - focus.y) * frame.height / 2
  const top = frame.y + height + 4
  // At close range the room above the head may be shorter than the caption.
  const side = y < top && frame.w > width * 2 ? Math.min(135, frame.w * .26) : 0
  const left = T.MathUtils.clamp(x + side, frame.x + width / 2, frame.x + frame.w - width / 2)
  element.style.left = Math.round(left) + 'px'
  element.style.top = Math.round(T.MathUtils.clamp(y, top, frame.y + frame.h - 5)) + 'px'
}

export function createScene(host: HTMLDivElement, indicator: HTMLDivElement, ready: () => void,
                            fail: () => void, options: Options = {}) {
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true })
  renderer.toneMapping = T.NeutralToneMapping
  renderer.toneMappingExposure = 1.14
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const canvas = renderer.domElement
  canvas.setAttribute('aria-hidden', 'true')
  host.appendChild(canvas)
  const scene = new T.Scene()
  const stage = options.embedded ? host : host.parentElement || host
  const focus = new T.Vector3()
  let frame = measureFrame(host, stage)
  let look = forward
  let monitorFocal: number | undefined
  let state: View | undefined
  let render: ReturnType<typeof animateRoom> | undefined
  let dead = false, failed = false, painted = false
  let raf = 0, previous = 0

  function schedule() {
    cancelAnimationFrame(raf)
    raf = 0
    if (!dead && !failed && render && frame.width && frame.height && state?.visible && !document.hidden) {
      raf = requestAnimationFrame(tick)
    } else previous = 0
  }
  function error() {
    if (dead || failed) return
    failed = true
    cancelAnimationFrame(raf)
    fail()
  }
  function tick(now: number) {
    raf = 0
    if (!state?.visible || !render || document.hidden || dead || failed) return
    const dt = state.s.still || !previous ? 0 : Math.min(.08, (now - previous) / 1000)
    previous = now
    try {
      const { camera, head, work } = render(state, frame, dt, look)
      monitorFocal = camera instanceof T.PerspectiveCamera ? camera.zoom * frame.height / 2 : undefined
      renderer.render(scene, camera)
      if (!painted) {
        painted = true
        ready()
        if (state.s.still && work) raf = requestAnimationFrame(tick)
      }
      if (work && !state.quiet) placeIndicator(indicator, frame, head, camera, focus)
    } catch { error(); return }
    if (!state.s.still) raf = requestAnimationFrame(tick)
  }

  function resize() {
    frame = measureFrame(host, stage)
    const { width, height } = frame
    if (width && height) {
      const limit = options.embedded ? 1280 : 1600
      const scale = Math.min(window.devicePixelRatio, 1.35, limit / width, 1050 / height)
      const w = Math.round(width * scale), h = Math.round(height * scale)
      if (canvas.width !== w || canvas.height !== h) renderer.setSize(w, h, false)
    }
    schedule()
  }
  const observer = new ResizeObserver(resize)
  observer.observe(host)
  if (host !== stage) observer.observe(stage)
  canvas.addEventListener('webglcontextlost', error)
  document.addEventListener('visibilitychange', schedule)
  const controller = new AbortController()
  async function load() {
    // The desktop loads only packaged resources. The WebUI passes its active
    // agent's manifest path explicitly when constructing the room.
    const response = await fetch(options.manifest || '/room/manifest.json', { signal:controller.signal })
    if (!response.ok) throw Error('Missing room manifest')
    const meta: Manifest = await response.json()
    if (dead || failed) return
    const loader = new GLTFLoader()
    const assets = await Promise.all([meta.room, meta.character, meta.book, meta.cube].map(async path => {
      const asset = await loader.loadAsync(path)
      if (dead || failed) release(asset.scene)
      else scene.add(asset.scene)
      return asset
    }))
    if (dead || failed) return
    render = animateRoom(scene, meta, assets)
    resize()
  }
  load().catch(error)
  function aim(next: MonitorLook) {
    if (!state?.screen || (next.yaw === look.yaw && next.pitch === look.pitch)) return
    look = next
    // Reduced motion has no continuous render loop.
    if (!raf) schedule()
  }
  return {
    drag(dx: number, dy: number) {
      aim(dragMonitor(look, dx, dy, frame, !!state?.zoom, monitorFocal))
    },
    turn(right: number, up: number) { aim(turnMonitor(look, right, up)) },
    center() { aim(forward) },
    update(next: View) {
      if (state?.screen !== next.screen) look = forward
      const changed = state?.screen !== next.screen || state.quiet !== next.quiet
      state = next
      if (changed) resize()
      else schedule()
    },
    dispose() {
      dead = true
      controller.abort()
      observer.disconnect()
      document.removeEventListener('visibilitychange', schedule)
      canvas.removeEventListener('webglcontextlost', error)
      cancelAnimationFrame(raf)
      release(scene)
      renderer.dispose()
      canvas.remove()
    }
  }
}

function release(group: T.Object3D) {
  const materials = new Set<T.Material>()
  const textures = new Set<T.Texture>()
  group.traverse(node => {
    if (node instanceof T.DirectionalLight) node.shadow.dispose()
    if (!(node instanceof T.Mesh)) return
    if (node instanceof T.SkinnedMesh) node.skeleton.dispose()
    node.geometry.dispose()
    if (Array.isArray(node.material)) node.material.forEach(material => materials.add(material))
    else materials.add(node.material)
  })
  for (const material of materials) {
    for (const value of Object.values(material)) if (value instanceof T.Texture) textures.add(value)
    material.dispose()
  }
  for (const texture of textures) {
    texture.dispose()
    if (typeof ImageBitmap !== 'undefined' && texture.image instanceof ImageBitmap) texture.image.close()
  }
}
