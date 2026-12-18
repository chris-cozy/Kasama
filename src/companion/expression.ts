import type {Trait} from '../shared/client'

// A pose is a set of targets for the existing spring rig, in portrait coordinates.
// Positive brow values lift the inner tips. Negative lid values widen the eyes.
type Pose = {
  emotions?: string[]
  brow?: number; arch?: number; asymmetry?: number
  lid?: number; cheek?: number; blush?: number; shine?: number; tears?: number
  smile?: number; skew?: number; part?: number; purse?: number
  tilt?: number; drop?: number; x?: number; y?: number
  reaction?: 'sparkle'|'sad'|'anger'|'question'|'curious'|'surprise'|'thinking'|'heart'|'sweat'
}

const poses:Record<string,Pose> = {
  neutral_listening: {},
  joy_happy: {emotions:['joy','happiness'], cheek:.93, arch:12, smile:1, part:.40, blush:.69, shine:.6, tilt:-1.5, reaction:'sparkle'},
  sad: {emotions:['sadness'], brow:30, lid:.29, smile:-.73, tilt:-3.6, drop:19, y:4, reaction:'sad'},
  anger_frustration: {emotions:['anger','frustration'], brow:-30, arch:3, lid:.35, smile:-.7, purse:.16, blush:.32, drop:7, reaction:'anger'},
  confused: {asymmetry:1.02, lid:.085, smile:-.35, skew:.95, purse:.35, tilt:5.6, x:-3, reaction:'question'},
  curious_interested: {emotions:['curiosity'], arch:22, lid:-.18, part:.4, purse:.61, shine:1, tilt:-3.6, reaction:'curious'},
  surprise: {emotions:['surprise'], arch:29, lid:-.39, shine:.75, part:1, purse:.91, drop:-5, reaction:'surprise'},
  thinking: {brow:-8, lid:.18, purse:.63, skew:.29, tilt:4.2, x:-9, y:-5, reaction:'thinking'},

  affection: {emotions:['affection','love'], brow:13, lid:.12, smile:.67, blush:.93, tilt:3.4, reaction:'heart'},
  blushing: {emotions:['embarrassment','shame'], brow:13, smile:.46, blush:1, shine:.56, x:-5, y:3, drop:8, tilt:-1.7, reaction:'heart'},
  celebrating: {emotions:['excitement','joy','happiness'], cheek:1.15, arch:16, smile:1.08, part:.84, blush:.84, tilt:2.7, reaction:'sparkle'},
  crying_tearful: {emotions:['sadness'], brow:35, lid:.32, tears:1, smile:-.85, part:.48, blush:.52, drop:16, y:4, reaction:'sad'},
  disgust: {emotions:['disgust'], brow:-22, asymmetry:-.51, lid:.42, smile:-.56, skew:-1, x:-5, tilt:-3, reaction:'anger'},
  // This spelling is the identifier of the shipped expression.
  embarrased_shy: {emotions:['embarrassment','shame'], brow:21, lid:.25, blush:1, smile:.38, purse:.34, tilt:4.2, x:7, y:5, drop:13, reaction:'sweat'},
  encouraging: {emotions:['hope','joy','happiness'], arch:13, shine:.73, smile:.85, part:.36, tilt:2.2, reaction:'sparkle'},
  excited_enthusiastic: {emotions:['excitement','joy','happiness'], arch:20, lid:-.23, smile:1.04, part:.84, blush:.75, shine:1, reaction:'sparkle'},
  fear_nervous: {emotions:['fear','anxiety'], brow:29, lid:-.23, smile:-.52, part:.61, purse:.32, x:5, drop:-3, reaction:'sweat'},
  focused_determined: {brow:-24, lid:.17, purse:.23, drop:9, reaction:'curious'},
  joking: {emotions:['humor','joy','happiness'], asymmetry:.68, smile:.91, skew:.77, part:.42, cheek:.6, tilt:-3, reaction:'sparkle'},
  listening_deeply: {arch:9, brow:9, shine:.44, tilt:2, drop:8, reaction:'curious'},
  love: {emotions:['love'], smile:.93, cheek:.76, blush:1, shine:.96, part:.23, tilt:-3.6, reaction:'heart'},
  playful_cheeky: {emotions:['humor','joy','happiness'], smile:.91, part:.5, skew:.76, asymmetry:-.72, tilt:4, blush:.56, reaction:'sparkle'},
  pleased_smug: {emotions:['pride','contentment'], lid:.36, smile:.67, skew:1, tilt:-2.5, drop:-6},
  polite_smile: {emotions:['joy','happiness'], smile:.59, cheek:.36, blush:.26},
  relieved: {emotions:['relief'], brow:15, lid:.4, smile:.58, blush:.3, drop:6},
  sarcastic: {asymmetry:.78, lid:.35, smile:.44, skew:-1, x:6, tilt:-3.4},
  skeptical_unimpressed: {asymmetry:-.69, lid:.43, smile:-.36, x:-6, tilt:2.6, reaction:'question'},
  sleepy_tired: {lid:.83, brow:9, purse:.58, part:.26, tilt:-4, drop:17, y:4},
  supportive: {emotions:['compassion','love'], brow:19, smile:.52, tilt:-2.5, blush:.33, reaction:'heart'},
  thinking_hard: {brow:-23, lid:.36, purse:.74, smile:-.35, tilt:-4, x:7, y:-4, reaction:'thinking'}
}

const aliases:Record<string,string> = {
  neutral:'neutral_listening', happy:'joy_happy', angry:'anger_frustration', frustrated:'anger_frustration',
  curious:'curious_interested', surprised:'surprise', embarrassed_shy:'embarrased_shy', embarrassment:'embarrased_shy',
  nervousness:'fear_nervous', excitement:'excited_enthusiastic', sarcasm:'sarcastic', sleepiness:'sleepy_tired'
}

export function resolveExpression(raw:string, emotions?:Record<string,Trait>){
  const id=raw.trim().toLowerCase().replace(/[ -]+/g,'_')
  const key=Object.hasOwn(aliases,id)?aliases[id]:id
  const pose=Object.hasOwn(poses,key)?poses[key]:poses.neutral_listening
  // Emotions adjust the selected pose, never select a different one. Keep it
  // legible even with a zero value, and respect agent-specific trait ranges.
  let strength:number|undefined
  for(const name of pose.emotions??[]){
    const trait=emotions?.[name]
    if(trait==null)continue
    const {value,min=0,max=100}=typeof trait==='number'?{value:trait}:trait
    if(max>min&&Number.isFinite(value))strength=Math.max(strength??0,Math.min(1,(value-min)/(max-min)))
  }
  return {pose,intensity:strength===undefined?1:.84+.28*strength,known:Object.hasOwn(poses,key)}
}

type Frame = ReturnType<typeof resolveExpression> & {
  visible:boolean; connected:boolean; still:boolean; activity:string; wave:boolean
}

// Preserve the original start on polling. A hidden, disconnected, or sleeping
// companion restores the current pose without replaying the missed animation.
export function reactionStart(previous:Frame|undefined,next:Frame,now:number,start:number){
  const ready=(s:Frame)=>s.known&&s.visible&&s.connected&&!s.still&&!s.wave&&s.activity!=='Resting'
  if(!previous||!ready(previous)||!ready(next))return -Infinity
  return previous.pose===next.pose?start:now
}
