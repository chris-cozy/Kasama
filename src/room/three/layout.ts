// Shared by the WebUI and Desktop. Units are metres, +Y up, +Z forward.
// The server retains the original coordinates for saved and in-flight activities.
type Anchors = { seat: number[], bed: number[], spawn: number[] }

export type Layout = Anchors & {
  server: Anchors
  chair: { pivot: number[], facing: number, exit: number }
  bed_facing: number
  walk_speed: number
}

export type Manifest = Layout & {
  room: string, character: string, book: string, cube: string
  monitor: { eye: number[], target: number[] }
  lights: { lamp: number[], window: number[], bedside: number[] }
  toy_rest: number[], book_rest: number[], play_offset: number[]
  book_bones: string[], play_hand: string
}

type Room = {
  enabled: boolean, phase: string, seated: boolean, resting?: boolean, paused: boolean
  position: number[], from_position: number[]
  server_time: number, phase_started: number, phase_duration: number
  active_work?: { kind: string, expires_at: number } | null
  play?: {
    status: string, elapsed: number, duration: number, suspended: boolean
    active_since: number | null
  } | null
}

export type Appearance = {
  name?: string
  global_expression?: string
  emotional_status?: { emotions?: Record<string, number | {value:number, min?:number, max?:number}> }
}

export type View = {
  s: { room: Room | null, status: string, serverNow(): number, still: boolean, agent?: Appearance | null }
  visible: boolean, screen: boolean, zoom: boolean, quiet: boolean
}

const transitions: Record<string, string> = {
  sitting_down: 'SitDown', standing_up: 'StandUp', lying_down: 'LieDown', getting_up: 'GetUp'
}
const clamp = (t: number) => Math.max(0, Math.min(1, t))
function ease(t: number) {
  t = clamp(t)
  return t * t * (3 - 2 * t)
}

function destination(server: Anchors, point: number[]): keyof Anchors {
  for (const key of ['seat', 'bed'] as const) {
    if (server[key].every((n, i) => Math.abs(n - point[i]) < .05)) return key
  }
  return 'spawn'
}

function turn(from: number, to: number, progress: number) {
  return from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * progress
}

// Each foot takes a short turn in place, strides along the same straight
// route, then plants at the destination. Reconstructing from phase time also
// works when a client connects in the middle of a step.
function route(layout: Layout, start: keyof Anchors, end: keyof Anchors,
               heading: Record<keyof Anchors, number>, progress: number) {
  const [x0, , z0] = layout[start]
  const dx = layout[end][0] - x0, dz = layout[end][2] - z0
  const headingAlong = Math.atan2(dx, dz)
  // The service gives each crossing 3.6 s. Spend one step on each
  // substantial change of heading and share the smaller turns with a stride.
  const stepsForTurn = (yaw: number) =>
    Math.round(Math.abs(turn(yaw, headingAlong, 1) - yaw) / 1.04)
  const before = stepsForTurn(heading[start])
  const after = Math.max(1, stepsForTurn(heading[end]))
  const travel = Math.max(2, Math.round(Math.hypot(dx, dz) / (layout.walk_speed * .75)))
  // One closing step lets both boots arrive at the exact rest stance.
  const count = before + travel + after + 1
  const leftStarts = turn(heading[start], headingAlong, 1) > heading[start]
  const elapsed = progress * count
  const index = Math.floor(elapsed)
  const swing = ease((elapsed - index) / .88)
  const plant = (i: number) => {
    const t = clamp((i - before) / travel)
    const direction = i <= before
      ? turn(heading[start], headingAlong, clamp(i / Math.max(1, before)))
      : turn(headingAlong, heading[end], clamp((i - before - travel) / after))
    const pivot = i > 0 && i < count - 1 && (i < before || i > before + travel)
    const side = (i % 2 === 0) !== leftStarts ? 1 : -1
    const spread = pivot ? side * 0.055 : 0
    return { x:x0 + t * dx + spread * Math.cos(direction),
      z:z0 + t * dz - spread * Math.sin(direction), yaw:direction + (pivot ? side * 0.43 : 0) }
  }
  const previous = plant(index - 1), fixed = plant(index), next = plant(index + 1)
  const moving = {
    x:previous.x + (next.x - previous.x) * swing,
    z:previous.z + (next.z - previous.z) * swing,
    yaw:turn(previous.yaw, next.yaw, swing)
  }
  // Accelerate through the first support and brake into the last.
  const ramp = (x: number) => x <= 0 ? 0 : x < .9 ? x*x / 1.8 : x - .45
  const t = (ramp(elapsed - before) - ramp(elapsed - before - travel)) / travel
  const onLeft = (index % 2 === 0) !== leftStarts
  return {
    x:x0 + t * dx, z:z0 + t * dz, yaw:turn(fixed.yaw, moving.yaw, .5),
    time:((leftStarts ? .6 : .1) + .5 * elapsed) % 1,
    left:onLeft ? fixed : moving, right:onLeft ? moving : fixed,
    planted:onLeft ? 'left' : 'right'
  }
}

// Reconstruct every pose from the current snapshot. Camera switches, late
// loaders and reconnects never accumulate a transform or restart a transition.
export function poseAt(layout: Layout, s: View['s']) {
  const room = s.room?.enabled ? s.room : null
  const online = s.status === 'online'
  const now = online ? s.serverNow() : (room?.server_time ?? 0)
  const work = online && room?.active_work && room.active_work.expires_at > now
    ? room.active_work.kind : null
  const phase = room?.phase ?? 'seated'
  const transition = transitions[phase]
  const elapsed = room ? Math.max(0, now - room.phase_started) : 0
  const progress = s.still ? 1 : clamp(elapsed / Math.max(.01, room?.phase_duration || 0))
  const end = room ? destination(layout.server, room.position) : 'seat'
  const start = room ? destination(layout.server, room.from_position) : end
  const moving = phase === 'moving' && start !== end && progress < 1
  const { exit, pivot, facing } = layout.chair
  const heading = { seat: exit, bed: layout.bed_facing, spawn: facing }
  const seated = !moving && !transition && end === 'seat' && (room?.seated ?? true)
  const lying = !moving && (room?.resting || phase === 'lying')
  const play = room?.play
  const playing = seated && phase === 'playing' && play?.status === 'playing'
    && !play.suspended && !room?.paused && work !== 'conversation' && online
  const reading = seated && (phase === 'reading' || phase === 'contemplating')
  const holding = reading && online && !room?.paused
  const seconds = play && !s.still ? Math.min(play.duration, play.elapsed +
    (playing && play.active_since != null && room ? Math.max(0, now - room.server_time) : 0)) : 0

  const clip = transition || (moving ? 'Walk' : lying ? 'LyingIdle'
    : playing ? 'TelekinesisLoop'
    : holding ? phase === 'contemplating' ? 'ReflectLoop' : 'ReadLoop'
    : seated ? 'SeatedIdle' : 'Idle')

  const y = layout[end][1]
  let [x, , z] = layout[end]
  let yaw = heading[end]
  let swivel = 0
  let clipProgress = progress
  let roll = .14
  const walk = moving && route(layout, start, end, heading, progress)
  if (walk) {
    x = walk.x
    z = walk.z
    yaw = walk.yaw
  } else if (seated || phase === 'sitting_down' || phase === 'standing_up') {
    // Turn the chair and resident as one, only after the hips are seated.
    const t = seated ? 1 : phase === 'standing_up' ? 1 - progress : progress
    const sitting = clamp(t / .7)
    clipProgress = phase === 'standing_up' ? 1 - sitting : sitting
    roll *= 1 - ease(sitting / .55)
    yaw = turn(exit, facing, ease((t - .7) / .3))
    swivel = yaw - exit
    const radius = Math.hypot(layout.seat[0] - pivot[0], layout.seat[2] - pivot[2])
    x = pivot[0] + radius * Math.sin(yaw)
    z = pivot[2] + radius * Math.cos(yaw)
  }
  return { x, y, z, yaw, swivel, clip, transition, clipProgress, work, holding,
    playing, seconds, moving, walk, roll, lying, seated, atBed: end === 'bed' && !moving }
}
