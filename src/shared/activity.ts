export type Writing = {
  id: string; title: string; author: string; cursor: number; passage_count: number;
  complete: boolean; archived: boolean; text?: string; summary?: string; created_at?: number
}
export type Reflection = { passage: number; reflection: string; created_at: number; work_id?: string }
export type RoomState = {
  agent_name: string; enabled: boolean; can_manage: boolean; revision: number;
  phase: string; position: number[]; from_position: number[]; seated: boolean;
  phase_started: number; phase_duration: number; server_time: number; paused: boolean; resting?: boolean;
  error: string | null; work: Writing | null; latest_reflection: Reflection | null;
  model_manifest: string;
  active_work?: { kind: 'conversation' | 'thinking'; started_at: number; expires_at: number } | null;
  play?: { id: string; status: string; started_at: number; duration: number; elapsed: number;
    remaining: number; active_since: number | null; suspended: boolean; reflection: string | null;
    evaluation: { status: string; unresolved: string[] } | null; completed_at: number | null } | null;
}
export type Activity = 'Reading' | 'Playing' | 'Resting' | 'Listening'

// An expired work signal must disappear even if the next fetch never returns.
export function embodiment(room: RoomState | null, online: boolean, now: () => number) {
  const live = online && room?.enabled ? room : null
  let activity: Activity = 'Listening'
  const signal = live?.active_work
  const work = signal && signal.expires_at > now() ? signal.kind : null
  const play = live?.play
  if (live?.resting || live?.phase === 'lying') activity = 'Resting'
  else if (live?.phase === 'playing' && play?.status === 'playing') activity = 'Playing'
  else if (live?.phase === 'reading' || live?.phase === 'contemplating') activity = 'Reading'
  const running = activity === 'Playing' && !live?.paused && !play?.suspended &&
    play?.active_since != null && work !== 'conversation'
  const playSeconds = () => !live || !play ? 0 : Math.min(play.duration,
    play.elapsed + (running ? Math.max(0, now() - live.server_time) : 0))
  return {activity, work, playSeconds, serverNow: now}
}
