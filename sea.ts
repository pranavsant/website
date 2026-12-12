import * as T from 'three'
import { resolution, type City } from './city'

// Render the island from below the waterline, then break its inverted image
// into thin wavelets. Only the water shader needs to run between edits.
const level = -0.2
const reflection = new T.WebGLRenderTarget(1, 1, { depthBuffer: true })
const mirror = new T.OrthographicCamera()
const shore = document.createElement('canvas')
shore.width = shore.height = 1024
const ctx = shore.getContext('2d')!
const mask = new T.CanvasTexture(shore)
const uniforms = {
  shore: { value: mask },
  reflection: { value: reflection.texture },
  night: { value: 0 },
  sunset: { value: 0 },
  time: { value: 0 },
}
const sea = new T.ShaderMaterial({
  uniforms,
  vertexShader: `
 varying vec2 pos;
 varying vec2 uvScreen;
 varying vec2 surface;
 void main(){
   pos=position.xz;
   vec4 cameraPositionFlat = viewMatrix*vec4(position,0.);
   surface=vec2(cameraPositionFlat.x,length(vec2(viewMatrix[0].y,viewMatrix[2].y)) > .001 ?
     cameraPositionFlat.y/length(vec2(viewMatrix[0].y,viewMatrix[2].y)) : 0.);
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   uvScreen=gl_Position.xy*.5+.5;
 }`,
  fragmentShader: `
 varying vec2 pos;
 varying vec2 uvScreen;
 varying vec2 surface;
 uniform sampler2D shore;
 uniform sampler2D reflection;
 uniform float night;
 uniform float sunset;
 uniform float time;
 float hash(vec2 p){
   vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));
   q+=dot(q,q.yzx+33.33);
   return fract((q.x+q.y)*q.z);
 }
 // Each wave has its own length, phase and sparkle.
 float glints(vec2 p) {
   vec2 id=floor(p);
   float seed=hash(id);
   float life=.5+.5*sin(time*(.75+seed)+seed*57.);
   vec2 st=fract(p)-.5;
   st.x+=.12*sin(time*.66+seed*32.);
   st.y+=seed*.56-.28;
   float radius=length(st*vec2(1.,1.95));
   return smoothstep(.48,.95,seed)*life*(1.-smoothstep(.09,.22,radius/(.6+life*.6)));
 }
 void main(){
   vec2 p=surface;
   float t=time;
   float wave=sin(p.y*22.+p.x*2.+t*1.7)+.6*sin(p.y*39.-p.x*3.-t*2.);
   float fine=sin(p.y*93.+p.x*5.+t*2.6+wave);
   float f=texture2D(shore,(pos+.025*wave)*vec2(1.,-1.)/32.+.5).a;
   float sky=smoothstep(-.11,1.03,uvScreen.y);
   vec3 day=mix(vec3(.42,.78,.83),vec3(.96,.97,.93),sky);
   day=mix(day,vec3(.26,.79,.76),smoothstep(.002,.36,f));
   // Warm band of broken light between the viewer and the low western sun.
   float streak=uvScreen.x-.25+.013*wave+.005*fine;
   float glow=exp(-streak*streak*34.)*(1.-.8*smoothstep(.68,.91,uvScreen.y));
   vec3 dusk=mix(vec3(.49,.54,.73),vec3(1.,.77,.64),sky);
   dusk+=glow*vec3(.18,.095,.018)*(.78+.16*wave);
   dusk=mix(dusk,vec3(.61,.62,.78),smoothstep(.02,.4,f)*.65);
   day=mix(day,dusk,sunset);
   vec3 water=mix(day,vec3(.045,.15,.26)+vec3(.12,.16,.19)*sky+vec3(.01,.2,.17)*f,night);
   vec2 offset=vec2(.005*wave+.003*fine,.002*wave+.001*fine);
   vec4 reflected=texture2D(reflection,vec2(uvScreen.x,1.-uvScreen.y)+offset);
   vec3 tint=pow(reflected.rgb,vec3(.4545));
   float strength=mix(.21,.48,night)*(.84+.16*fine);
   water=mix(water,tint,reflected.a*strength*smoothstep(.14,.26,uvScreen.y));
   float crest=1.-smoothstep(.008,.036,abs(f-.22-.034*sin(t*1.3+p.x*4.)));
   water=mix(water,vec3(.86,1.,.95),(.45*crest+smoothstep(.29,.4,f))*(1.-night*.78));
   float sparkle=glints(p*vec2(1.45,4.1))+.63*glints(p*vec2(2.3,5.2)+8.6);
   water+=sunset*glow*vec3(.26,.21,.12)*smoothstep(1.,1.9,wave+.6*fine)*(.35+.65*sin(p.x*9.+p.y*7.+wave)*sin(p.x*9.+p.y*7.+wave));
   water+=.004*(wave+.5*fine);
   water=mix(water,vec3(1.),min(1.,sparkle)*(.8-.58*night));
   gl_FragColor=vec4(water,1.);
 }`,
})
const plane = new T.PlaneGeometry(200, 200).rotateX(-Math.PI / 2)
export const water = new T.Mesh(plane, sea)
const shade = new T.Mesh(
  plane,
  new T.ShadowMaterial({ opacity: 0.15, color: 0x145c62 }),
)
shade.position.y = level + 0.001
shade.receiveShadow = true
water.position.y = level
export const seaLight = uniforms.night
export const sunsetLight = uniforms.sunset
export function addSea(scene: T.Scene) {
  scene.add(water, shade)
}
let dirty = true
export function updateShore(city: City) {
  ctx.clearRect(0, 0, 1024, 1024)
  ctx.fillStyle = 'white'
  for (const id of Object.keys(city)) {
    if (city[id][0] === 'Bridge' && !city[id][3]) continue
    const soil = city[id][3]
    if (soil) {
      const [x, z] = id.split(',').map(Number)
      const scale = 32 / resolution
      ctx.globalAlpha = 0.57
      soil.rows.forEach((row, v) => {
        for (let u = 0; u < resolution; u++)
          if (row & (1 << u))
            ctx.fillRect(
              496 + x * 32 + u * scale,
              496 + z * 32 + v * scale,
              scale,
              scale,
            )
      })
      ctx.globalAlpha = 1
      continue
    }
    const grove = city[id][2]
    if (grove?.island) {
      for (const [x, z] of grove.points) {
        ctx.beginPath()
        ctx.arc(512 + x * 32, 512 + z * 32, 15, 0, Math.PI * 2)
        ctx.fill()
      }
      continue
    }
    const [x, z] = id.split(',').map(Number)
    ctx.fillRect(496 + x * 32, 496 + z * 32, 32, 32)
  }
  ctx.filter = 'blur(13px)'
  ctx.globalAlpha = 0.8
  ctx.drawImage(shore, 0, 0)
  ctx.filter = 'none'
  ctx.globalAlpha = 1
  mask.needsUpdate = true
  dirty = true
}
export function alignReflection(cam: T.OrthographicCamera, target: T.Vector3) {
  const scale = Math.min(0.6, 900 / Math.max(innerWidth, innerHeight))
  reflection.setSize(
    Math.ceil(innerWidth * scale),
    Math.ceil(innerHeight * scale),
  )
  mirror.copy(cam)
  mirror.layers.set(0)
  mirror.position.y = 2 * level - cam.position.y
  mirror.lookAt(target.x, 2 * level - target.y, target.z)
  dirty = true
}
let previousLight = -1
export function updateSea(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  t: number,
  active: boolean,
) {
  uniforms.time.value = t
  if (!dirty && !active && Math.abs(seaLight.value - previousLight) < 0.09)
    return
  water.visible = shade.visible = false
  renderer.setRenderTarget(reflection)
  renderer.setClearAlpha(0)
  renderer.render(scene, mirror)
  renderer.setRenderTarget(null)
  water.visible = shade.visible = true
  dirty = false
  previousLight = seaLight.value
}
