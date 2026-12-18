import * as T from 'three'
import type { poseAt } from './layout'

// Both states come from Kasama's Starlight face. The upper lid covers
// the iris faster than it reopens. The atlas' right half is the closed lid.
const eyeShader = `
uniform vec3 eyeMotion;
vec4 portraitTexture(sampler2D atlas, vec2 uv) {
  float x = abs(uv.x - .25);
  float lid = eyeMotion.z;
  vec2 iris = (vec2(x,uv.y) - vec2(.109,.371)) / vec2(.048,.095);
  float mask = 1. - smoothstep(.46,1.,dot(iris,iris));
  vec4 openFace = texture2D(atlas, uv + eyeMotion.xy * mask);
  if (lid <= .001) return openFace;
  vec2 restUV = uv + vec2(.5,0.);
  vec4 closedFace = texture2D(atlas, restUV);
  if (lid >= .999) return closedFace;

  // Draw the upper lid over the iris without flattening the pupil. Both
  // curves follow the registration of the lashes in Starlight's artwork.
  float u = clamp((x - .124) / .066, -1., 1.);
  float openEdge = .307 + .072*u*u + .006*u;
  float restingEdge = .432 - .030*u*u - .014*u;
  float edge = mix(openEdge, restingEdge, lid);
  vec2 eyelidUV = restUV;
  eyelidUV.y = min(uv.y + restingEdge - edge, .462);
  vec4 lashes = texture2D(atlas, eyelidUV);
  float lashBand = smoothstep(edge-.08,edge-.038,uv.y);
  vec4 upper = mix(closedFace, lashes, lashBand);
  vec4 eye = mix(upper, openFace, smoothstep(edge+.004,edge+.018,uv.y));
  float window = smoothstep(.230,.263,uv.y)*(1.-smoothstep(.453,.484,uv.y));
  window *= smoothstep(.043,.058,x)*(1.-smoothstep(.204,.225,x));
  return mix(mix(openFace,eye,window*smoothstep(.0,.26,lid)),closedFace,smoothstep(.8,1.,lid));
}
`

export function portrait(model: T.Object3D) {
  const eyes = { value: new T.Vector3() }
  model.traverse(obj => {
    if (!(obj instanceof T.SkinnedMesh)) return
    const mat = obj.material
    if (!(mat instanceof T.MeshStandardMaterial) || mat.name !== 'JasmineFace') return
    mat.onBeforeCompile = shader => {
      shader.uniforms.eyeMotion = eyes
      shader.fragmentShader = eyeShader + shader.fragmentShader
        .replace('#include <map_fragment>', T.ShaderChunk.map_fragment.replace(
          'texture2D( map, vMapUv )', 'portraitTexture(map, vMapUv)'))
        .replace('#include <emissivemap_fragment>', T.ShaderChunk.emissivemap_fragment
          .replace('texture2D( emissiveMap, vEmissiveMapUv )','portraitTexture(emissiveMap, vEmissiveMapUv)'))
    }
    mat.customProgramCacheKey = () => 'JasmineFace2'
  })
  const smooth = T.MathUtils.smoothstep
  const blinks = [1.82, 5.53, 8.74, 9.05, 14.3, 18.63, 22.4]
  let time = 0, attention = 0
  return (pose: ReturnType<typeof poseAt>, dt: number, still: boolean) => {
    time = still ? 0 : time + dt
    const cycle = time % 25.64
    let lid = 0
    for (const start of blinks) {
      const t = cycle - start
      if (t >= 0 && t < .19) lid = smooth(t,0,.06) * (1-smooth(t,.086,.19))
    }
    if (pose.clip === 'LyingIdle') lid = 1
    if (pose.clip === 'LieDown') lid = smooth(pose.clipProgress,.81,.94)
    if (pose.clip === 'GetUp') lid = 1-smooth(pose.clipProgress,.03,.13)
    const reading = pose.clip === 'ReadLoop'
    attention = still || !dt ? Number(reading) : T.MathUtils.damp(attention, Number(reading), 15, dt)
    // Small fixations across a line, then a quicker return to its start.
    const line = (time / 1.84) % 1
    const sweep = smooth(line, .04, .22) + smooth(line,.31,.46) + smooth(line,.60,.76)
    const glance = .009 - .006 * sweep + .018 * smooth(line,.9,1)
    const x = T.MathUtils.lerp(.003 * Math.sin(.86*time), glance, attention)
    const y = T.MathUtils.lerp(.002 * Math.sin(1.57*time), -.015, attention)
    eyes.value.set(x, y, lid)
  }
}
