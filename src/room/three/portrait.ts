import * as T from 'three'
import { resolveExpression } from '../../companion/expression'
import { faceMotion } from './faceMotion'
import type { poseAt, View } from './layout'

const faceShader = `
// Facial coordinates refer to the two registered Starlight panels in Face.png.
// Iris motion stays inside the lashes. Both colour and emission use this result.
uniform vec3 eyeMotion;
uniform vec4 eyebrows; // inner lift, arch, asymmetry, lid
uniform vec4 lips;     // smile, asymmetry, part, purse
uniform vec4 cheeks;   // lift, flush, eye shine, moisture

vec4 eyes(sampler2D atlas, vec2 uv, float x, float side) {
  float u = clamp((x - .124) / .066, -1., 1.);
  float brow = .191 + .041*u*u + .013*u;
  float lift = .041 * eyebrows.x * (.45-.55*u) + .030 * eyebrows.y
             + .024 * side * eyebrows.z * (.88+.12*u);
  // Move the brow within the space between the fringe and upper lash.
  float center = brow - lift;
  float end = .255 + .052*u*u + .007*u;
  float mask = smoothstep(.065,center-.009,uv.y)*(1.-smoothstep(center+.009,end,uv.y));
  mask *= smoothstep(.043,.058,x)*(1.-smoothstep(.203,.224,x));
  vec2 sampleUV = uv + vec2(0.,lift*mask);
  float nearEye = smoothstep(.24,.315,uv.y)*(1.-smoothstep(.42,.48,uv.y));
  nearEye *= smoothstep(.045,.065,x)*(1.-smoothstep(.2,.223,x));
  // Knit or soften the inner lids along with the brows. As the cheeks
  // lift, the lower lids rise to meet them. Leave the closed panel alone.
  float crease = -.020*eyebrows.x*u + .013*side*eyebrows.z;
  float lowerLid = .015*cheeks.x*smoothstep(.34,.44,uv.y);
  sampleUV.y += (1.-eyeMotion.z)*nearEye * (crease + lowerLid
                 + .52*min(0., eyebrows.w)*(uv.y-.37));

  float blink = eyeMotion.z;
  float lid = mix(.54*max(0.,eyebrows.w),1.,blink);
  float openEdge = .298 + .078*u*u - .007*u - crease;
  float restingEdge = .430 - .017*u*u - .022*u - .016*max(0.,-u);
  float edge = mix(openEdge,restingEdge,lid);
  vec2 iris = (vec2(x,sampleUV.y) - vec2(.109,.371))/vec2(.048,.095);
  float track = 1.-smoothstep(.46,1.,dot(iris,iris));
  vec4 opened = texture2D(atlas,sampleUV + eyeMotion.xy*track);
  opened.rgb *= 1.+.28*cheeks.z*track;
  float glint = (1.-smoothstep(.002,.012,abs(uv.y-.438+.019*u*u))) * nearEye;
  opened.rgb = mix(opened.rgb,vec3(.92,.71,.68),glint*.65*cheeks.w);

  if (lid <= .001) return opened;
  // Move the upper lash across the full-size iris.
  // Match the two painted lash centres before easing into the resting panel.
  vec2 restUV = uv + vec2(.5,lift*mask);
  vec4 closed = texture2D(atlas, restUV);
  if (lid >= .999) return closed;
  float window = smoothstep(.204,.251,uv.y)*(1.-smoothstep(.453,.491,uv.y));
  window *= smoothstep(.034,.06,x)*(1.-smoothstep(.207,.224,x));
  float browEdge = min(center+.017,edge-.045);
  float region = smoothstep(browEdge,edge-.021,uv.y);
  vec4 raised = texture2D(atlas,sampleUV - vec2(0.,(edge-openEdge)*region));
  vec4 lowered = texture2D(atlas,restUV + vec2(0.,(restingEdge-edge)*region));
  vec4 upper = mix(raised,lowered,smoothstep(.21,.44,lid));
  // Cut on the ink of the travelling lash. Sampling past its lower edge
  // would reveal the bare cheek of the resting panel above the iris.
  float lowerEdge = edge + mix(.015,.004,smoothstep(.18,.42,lid));
  vec4 eye = mix(upper,opened,smoothstep(lowerEdge-.005,lowerEdge+.005,uv.y));
  float seal = smoothstep(.76,.94,lid);
  // Keep a single lash through the last frames of a blink. Use the closed
  // artwork for the skin below it before the lash finishes its travel.
  eye = mix(eye, lowered, seal);
  return mix(mix(opened,eye,window),closed,smoothstep(.94,1.,lid));
}

vec4 mouth(sampler2D atlas, vec2 uv) {
  // Keep the painted Cupid's bow and lower-lip reflection. The smile controls
  // also raise the real corners of the mesh. Parting is an emotional hold.
  vec2 center = vec2(.25195,.7067);
  vec2 grid = vec2(256.,128.);
  vec2 p = (uv-center)*grid;
  float smile = lips.x;
  float halfWidth = 6.65 + 2.63*max(0.,smile) - .93*lips.w;
  float u = p.x/halfWidth;
  float a = min(1.,abs(u));
  float arch = .8*a*a - (smile > 0. ? 1.95 : 1.05)*smile*a*a - .91*lips.y*u;
  float t = p.y - arch;
  float opening = lips.z*4.7*max(0.,1.-a*a);
  float low = .69*opening;
  float high = -.31*opening;
  float shaper = (1.-smoothstep(1.1,1.77,abs(u))) * (1.-smoothstep(5.,10.,abs(p.y)));
  vec2 sampleAt = vec2(6.65*u, t - clamp(t,high,low) + .8*a*a);
  vec4 skin = texture2D(atlas, center + mix(p,sampleAt,shaper)/grid);
  float aa = clamp(fwidth(t)*.61,.10,1.25);
  float inside = (1.-smoothstep(-aa,aa,max(high-t,t-low))) * smoothstep(.02,.72,opening);
  vec3 cavity = mix(vec3(.15,.022,.027),vec3(.49,.123,.114),smoothstep(.10,.65,t/max(.05,opening)));
  float teeth = smoothstep(.22,.77,smile) * smoothstep(.75,2.25,opening)
              * (1.-smoothstep(high+.28,high+1.24,t));
  skin.rgb = mix(skin.rgb,mix(cavity,vec3(.96,.78,.70),teeth),inside);
  return skin;
}

vec4 portraitTexture(sampler2D atlas, vec2 uv) {
  float side = sign(uv.x-.25);
  float x = abs(uv.x-.25);
  vec4 face = vec4(0.);
  if (uv.y > .615 && uv.y < .799 && x < .079) {
    face = mouth(atlas,uv);
  } else {
    face = eyes(atlas,uv,x,side);
    vec2 d = (vec2(x,uv.y)-vec2(.144,.545-.017*cheeks.x))/vec2(.099,.084);
    float flush = (1.-smoothstep(.08,1.,dot(d,d))) * cheeks.y;
    face.rgb = mix(face.rgb,vec3(1.,.18,.15),.246*flush);
  }
  return face;
}
`

const positive = (x: number) => Math.min(1, Math.max(0, x))

export function portrait(model: T.Object3D) {
  const head = model.getObjectByName('mixamorigHead')
  const saved = new T.Quaternion(), basis = new T.Quaternion(), local = new T.Quaternion()
  const delta = new T.Quaternion(), angles = new T.Euler()
  let applied = false
  function restore() {
    if (applied && head) head.quaternion.copy(saved)
    applied = false
  }
  const eyeMotion = { value:new T.Vector3() }
  const eyebrows = { value:new T.Vector4() }
  const lips = { value:new T.Vector4() }
  const cheeks = { value:new T.Vector4() }
  const motion = faceMotion()
  let current = resolveExpression('')
  let previous: View['s']['agent']
  let morphs: number[] | undefined, index: Record<string, number> | undefined
  model.traverse(obj => {
    if (!(obj instanceof T.SkinnedMesh)) return
    const mat = obj.material
    if (!(mat instanceof T.MeshStandardMaterial)) return
    if (mat.name !== 'JasmineFace') {
      // glTF requires equal target counts across both material primitives.
      // Blender pads the body with six empty deltas. Skip their GPU upload.
      const attrs: T.BufferGeometry['morphAttributes'] = obj.geometry.morphAttributes
      if (attrs.position?.length && !attrs.normal && !attrs.color &&
          attrs.position.every(a => !a.array.some(Boolean))) {
        delete attrs.position
      }
      return
    }
    morphs = obj.morphTargetInfluences
    index = obj.morphTargetDictionary
    mat.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, { eyeMotion, eyebrows, lips, cheeks })
      shader.fragmentShader = faceShader + shader.fragmentShader
        .replace('#include <map_fragment>', T.ShaderChunk.map_fragment.replace(
          'texture2D( map, vMapUv )', 'portraitTexture(map, vMapUv)'))
        .replace('#include <emissivemap_fragment>', T.ShaderChunk.emissivemap_fragment
          .replace('texture2D( emissiveMap, vEmissiveMapUv )','sampledDiffuseColor') + `
          // Keep the eyes readable under the fringe. Return more of the
          // atlas fill to the room lighting along the cheek and jaw.
          float cheekEdge = smoothstep(.12, .224, abs(vMapUv.x-.25)) * smoothstep(.37,.64,vMapUv.y);
          float spill = .07 + .42 * max(smoothstep(.735,.94,vMapUv.y), cheekEdge);
          diffuseColor.rgb += totalEmissiveRadiance * spill;
          totalEmissiveRadiance *= 1. - spill;
        `)
        .replace('#include <lights_fragment_end>', `
          #include <lights_fragment_end>
          // Match the fill to strongly coloured ambient light, retaining
          // the painted value range in the usual neutral room lighting.
          #ifdef RE_IndirectDiffuse
            float peak = max(irradiance.x,max(irradiance.y,irradiance.z));
            vec3 tint = irradiance / max(.001,peak);
            float castAmount = peak > .001 ? 1. - min(tint.x,min(tint.y,tint.z)) : 0.;
            totalEmissiveRadiance *= mix(vec3(1.), tint * clamp(.62+.38*peak, .78,1.), .69 * smoothstep(.12,.385,castAmount));
          #endif
        `)
    }
    mat.customProgramCacheKey = () => 'JasmineFace7'
  })
  function apply(pose: ReturnType<typeof poseAt>, dt: number, still: boolean, agent: View['s']['agent']) {
    if (agent !== previous) {
      const name = agent?.global_expression
      current = resolveExpression(typeof name === 'string' ? name : '', agent?.emotional_status?.emotions)
      previous = agent
    }
    const f = motion(pose, current, dt, still)
    if (head?.parent && (f.pitch || f.turn || f.tilt)) {
      // Conjugate from the character's frame into the animated neck frame.
      // Restore this frame before sampling again, including on a paused mixer.
      saved.copy(head.quaternion)
      model.getWorldQuaternion(basis)
      head.parent.getWorldQuaternion(local).invert().multiply(basis)
      delta.setFromEuler(angles.set(f.pitch, f.turn, f.tilt, 'YXZ'))
      delta.premultiply(local)
      head.quaternion.premultiply(delta.multiply(local.invert()))
      applied = true
    }
    eyeMotion.value.set(f.x,f.y,f.blink)
    eyebrows.value.set(f.brow,f.arch,f.uneven,f.lid)
    lips.value.set(f.smile,f.skew,f.part,f.purse)
    cheeks.value.set(f.cheek,f.blush,f.shine,f.tears)
    if (morphs && index?.SmileLeft !== undefined) {
      morphs[index.SmileLeft] = positive(f.smile+.37*f.skew)
      morphs[index.SmileRight] = positive(f.smile-.37*f.skew)
      morphs[index.Concern] = positive(-f.smile)
      morphs[index.Purse] = f.purse
      morphs[index.Part] = f.part
      morphs[index.Cheeks] = f.cheek
    }
  }
  return { apply, restore }
}
