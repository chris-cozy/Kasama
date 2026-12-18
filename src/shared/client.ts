import {invoke} from '@tauri-apps/api/core'
import type {RoomState, Writing, Reflection, embodiment} from './activity'
export type {RoomState, Activity, Writing, Reflection} from './activity'
export type Page = 'profile'|'journal'|'settings'|'library'|'room'|'history'|'chat'
export type Preferences = { companion:boolean; previews:boolean; reduce:boolean; three:boolean; monitor:boolean }
export type Trait = number | {value:number; min?:number; max?:number; description?:string}
export type Agent = {
  name:string; id:string; identity?:string; global_expression?:string;
  personality?:{'myers-briggs'?:string; mbti?:string; myersBriggs?:string;
    personality_matrix?:Record<string,Trait>; description?:string}
  emotional_status?:{emotions?:Record<string,Trait>; reason?:string}
}
export type Thought = {id:string; thought:string; timestamp?:string}
export type Message = {text:string; fromAgent:boolean; timestamp:string}
export type Snapshot = {
  revision:number; status:'starting'|'signedOut'|'online'|'offline'|'expired'
  user:{id:string;username:string;guest:boolean}|null
  agentName:string|null; agent:Agent|null; room:RoomState|null; thought:Thought|null; messages:Message[]
  pending:{text:string;status:string}|null; error:string|null; replySeq:number
}
export type Soul = Snapshot & ReturnType<typeof embodiment> & {still:boolean;name:string;expression:string}
export const updatePrefs = (patch:Partial<Preferences>) => invoke<void>('update_prefs',{patch})
export const openMain = (page:Page) => invoke<void>('open_main',{page})
export const authenticate = (action:'login'|'claim'|'guest'|'logout'|'retry',
    fields?:{email:string;password:string;username?:string}) => invoke<void>('authenticate',{action,...fields})
export const sendMessage = (message:string) => invoke<void>('send_message',{message})
export const roomControl = (action:'pause'|'resume') => invoke<void>('room_control',{action})
interface LibraryResponse {
  list:{works:Writing[]}; get:Writing & {text:string}; reflections:{reflections:Reflection[],total:number}
  add:Writing; archive:{archived:boolean}; restore:{archived:boolean}
}
export function library<T extends keyof LibraryResponse>(action:T, opts?:{
    id?:string; offset?:number; writing?:{title:string;author:string;text:string}
}) {
  return invoke<LibraryResponse[T]>('library',{action,...opts})
}
const time = new Intl.DateTimeFormat(undefined, {hour:'numeric',minute:'2-digit'})
export function formatTime(timestamp:string) {
  // The API serializes UTC database dates without a timezone suffix.
  const date = new Date(/^\d{4}-\d\d-\d\dT[\d:.]+$/.test(timestamp) ? timestamp+'Z' : timestamp)
  return Number.isFinite(+date) ? time.format(date) : ''
}
