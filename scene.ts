import * as T from 'three'
import {boat,lot,Model,random} from './models'
import {type City,key} from './city'

export const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
const canvas=renderer.domElement
document.body.prepend(canvas)
renderer.shadowMap.enabled=true
renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate=false
const scene=new T.Scene(),cam=new T.OrthographicCamera(-1,1,1,-1,.1,100)
const sun=new T.DirectionalLight(0xffebcc,2.1),sky=new T.HemisphereLight(0xfffaff,0xffdddf,1.77)
sun.position.set(-6,10,5)
sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-10,right:10,top:10,bottom:-10,near:.1,far:35})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.mapSize.set(2048,2048)
sun.shadow.bias=-.00018
sun.shadow.normalBias=.009
scene.add(sun,sky)
const mat=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide})
const shore=document.createElement('canvas')
shore.width=shore.height=1024
const ctx=shore.getContext('2d')!,texture=new T.CanvasTexture(shore)
const sea=new T.ShaderMaterial({
 uniforms:{shore:{value:texture},night:{value:0}},
 vertexShader:`varying vec2 pos; varying float screen;
 void main(){
 pos=position.xz;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 screen=gl_Position.y;
 }`,
 fragmentShader:`varying vec2 pos; varying float screen; uniform sampler2D shore;uniform float night;
 void main(){
 float f=texture2D(shore,pos*vec2(1.,-1.)/32.+.5).a;
 vec3 water=mix(vec3(.49,.79,.83),vec3(.95,.97,.93),smoothstep(-1.2,1.05,screen));
 water=mix(water,vec3(.32,.79,.76),f*.76);
 water=mix(water,vec3(.86,1.,.95),smoothstep(.63,.98,f));
 water=mix(water,vec3(.05,.17,.28)+vec3(.1,.14,.18)*(screen*.5+.5)+vec3(.01,.2,.17)*f,night);
 gl_FragColor=vec4(water,1.);
 }`
})
const plane=new T.PlaneGeometry(200,200).rotateX(-Math.PI/2)
const water=new T.Mesh(plane,sea),shade=new T.Mesh(plane,new T.ShadowMaterial({opacity:.17,color:0x145c62}))
water.position.y=-.2
shade.position.y=-.199
shade.receiveShadow=true
scene.add(water,shade)
const lots=new Map<string,T.Mesh>(),fleet:T.Mesh[]=[]
const ring=new T.Mesh(new T.RingGeometry(.69,.728,4).rotateZ(Math.PI/4).rotateX(-Math.PI/2),new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.97,depthTest:false}))
ring.renderOrder=5
scene.add(ring)
ring.visible=false
const r=random(8,6),ripples=new Model()
for(let i=0;i<1650;i++){
 const x=r()*32-16,z=r()*32-16
 ripples.box('#ffffff',x,0,z,.06+r()**3*.38,.004,.012+r()*.029,0,.52)
}
const foam=ripples.mesh(new T.MeshBasicMaterial({transparent:true,opacity:.56}))
foam.position.y=-.19
foam.castShadow=false
scene.add(foam)
for(let i=0;i<4;i++){
 const ship=boat().mesh(mat)
 scene.add(ship)
 fleet.push(ship)
}
let angle=.59,pitch=.515,zoom=1,span=10
const target=new T.Vector3()
function camera(){
 const aspect=innerWidth/innerHeight
 span=Math.max(9.65,11.5/aspect)/zoom
 cam.top=span/2;cam.bottom=-cam.top;cam.right=span*aspect/2;cam.left=-cam.right
 target.y=.25+(innerWidth<700?.01:.015)*span
 cam.position.setFromSphericalCoords(35,Math.PI/2-pitch,angle).add(target)
 cam.lookAt(target)
 cam.updateProjectionMatrix()
 cam.updateMatrixWorld()
}
export function resize(){
 renderer.setPixelRatio(Math.min(2,devicePixelRatio))
 renderer.setSize(innerWidth,innerHeight)
 camera()
}
resize()
window.addEventListener('resize',resize)
export function rotate(dx:number,dy:number){
 angle-=dx*.007
 pitch=T.MathUtils.clamp(pitch+dy*.005,.24,1.34)
 camera()
}
export function magnify(f:number){
 zoom=T.MathUtils.clamp(zoom*f,.53,2.6)
 camera()
}
export function home(){angle=.59;pitch=.515;zoom=1;camera()}
let city:City={}
const reduced=matchMedia('(prefers-reduced-motion: reduce)')
export function draw(next:City,changed?:string){
 city=next
 for(const [id,m] of lots){
  scene.remove(m);m.geometry.dispose();lots.delete(id)
 }
 ctx.clearRect(0,0,1024,1024)
 ctx.fillStyle='white'
 for(const id of Object.keys(city)){
  const [x,z]=id.split(',').map(Number)
  const m=lot(city,x,z).mesh(mat)
  m.position.set(x,0,z)
  m.name=id
  if(changed===id&&!reduced.matches)m.userData.start=performance.now()
  scene.add(m);lots.set(id,m)
  ctx.fillRect(496+x*32,496+z*32,32,32)
 }
 ctx.filter='blur(13px)'
 ctx.globalAlpha=.8
 ctx.drawImage(shore,0,0)
 ctx.filter='none';ctx.globalAlpha=1
 texture.needsUpdate=true
 renderer.shadowMap.needsUpdate=true
 ring.visible=false
}
const ray=new T.Raycaster()
export function pick(x:number,y:number,show=false){
 ray.setFromCamera(new T.Vector2(x/innerWidth*2-1,1-y/innerHeight*2),cam)
 const hit=ray.intersectObjects([...lots.values(),water])[0]
 ring.visible=false
 if(!hit)return
 const id=hit.object===water?key(Math.round(hit.point.x),Math.round(hit.point.z)):hit.object.name
 const [a,b]=id.split(',').map(Number)
 if(Math.max(Math.abs(a),Math.abs(b))>14)return
 ring.position.set(a,lots.has(id)?.015:-.16,b)
 ring.visible=show
 return id
}
export function hide(){ring.visible=false}
let night=0
export function lighting(dark:boolean){night=+dark}
const positions=[[-4.75,1.88,1],[4.08,3.74,.84],[4.86,-2.6,.62],[-2.05,4.45,.48]]
let last=0
function frame(now:number){
 requestAnimationFrame(frame)
 const active=[...lots.values()].some(m=>m.userData.start)
 if(!active&&now-last<32)return
 last=now
 const t=reduced.matches?0:now*.001
 const u=sea.uniforms.night
 u.value+=(night-u.value)*(reduced.matches?1:.13)
 sun.intensity=3.15-u.value*2.5
 sky.intensity=1.96-u.value*1.32
 sky.color.setRGB(1-u.value*.85,.96-u.value*.67,1)
 sun.color.setRGB(1-u.value*.66,.84-u.value*.35,.61+u.value*.39)
 mat.onBeforeCompile=shader=>{
  shader.uniforms.night=u
  shader.fragmentShader='uniform float night;\n'+shader.fragmentShader.replace('#include <color_fragment>','#include <color_fragment>\n if(distance(vColor.rgb,vec3(.038,.076,.078))<.017) totalEmissiveRadiance+=night*vec3(1.6,.75,.17);')
 }
 foam.material.opacity=.51+.075*Math.sin(t*1.8)-.33*u.value
 foam.position.x=.095*Math.sin(t*.8)
 for(const m of lots.values())if(m.userData.start){
  const p=Math.min(1,(now-m.userData.start)/360)
  m.scale.y=1+2.6*(p-1)**3+1.6*(p-1)**2
  if(p===1)delete m.userData.start
  renderer.shadowMap.needsUpdate=true
 }
 fleet.forEach((m,i)=>{
  const [x,z,s]=positions[i]
  m.position.set(x+.18*Math.sin(t*.26+i),-.163+.014*Math.sin(t*1.9+i),z)
  m.scale.setScalar(s)
  m.rotation.set(.052*Math.sin(t*2+i),.38+i*.21,0)
  m.visible=!city[key(Math.round(m.position.x),Math.round(z))]
 })
 renderer.render(scene,cam)
}
requestAnimationFrame(frame)
