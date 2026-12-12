import * as T from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {key,type City} from './city'
const cube=new T.BoxGeometry().toNonIndexed(),ball=new T.DodecahedronGeometry(.5)
const cylinder=(top:number,n=12)=>new T.CylinderGeometry(top,.5,1,n).toNonIndexed()
const round=cylinder(.5),point=cylinder(0,4).rotateY(Math.PI/4),spire=cylinder(0,8),trunk=cylinder(.37)
point.computeVertexNormals()
spire.computeVertexNormals()
const dark='#374e4f',cream='#fff3cd',wood='#ad6742',iron='#30484b',teal='#46877b'
const greens=['#609347','#92b342','#427c50','#326747','#a5bb49']
export function random(x:number,z:number){
 let s=(x*71371+z*51787+98360)>>>0
 return ()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296)
}
// Bake the small architectural parts into one colored mesh per lot.
export class Model {
 parts:T.BufferGeometry[]=[]
 frame=new T.Matrix4()
 local(x:number,y:number,z:number,a:number,fn:()=>void){
  const prev=this.frame
  this.frame=prev.clone().multiply(new T.Matrix4().makeRotationY(a).setPosition(x,y,z))
  fn()
  this.frame=prev
 }
 add(shape:T.BufferGeometry,c:string,x:number,y:number,z:number,w:number,h:number,d:number,rx=0,ry=0,rz=0){
  const g=shape.clone(),p=g.getAttribute('position'),colors=[],color=new T.Color(c)
  for(let i=0;i<p.count;i++){
   const f=.9+.2*p.getY(i)
   colors.push(color.r*f,color.g*f,color.b*f)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  g.deleteAttribute('uv')
  g.scale(w,h,d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z).applyMatrix4(this.frame)
  this.parts.push(g)
 }
 box(...args:Parameters<Model['add']> extends [unknown,...infer A]?A:never){this.add(cube,...args)}
 mesh<M extends T.Material>(mat:M){
  const g=mergeGeometries(this.parts)
  const m=new T.Mesh(g,mat)
  m.receiveShadow=m.castShadow=true
  return m
 }
 tree(x:number,z:number,h:number,slim:boolean,r:()=>number){
  this.add(round,wood,x,h*.23,z,.055,h*.46,.055)
  const w=slim?.225:h*.62
  this.add(ball,slim?'#286345':greens[Math.floor(r()*5)],x,h*.63,z,w,h*.82,w,0,r()*3)
  if(!slim)this.add(ball,'#81a73e',x+w*.22,h*.55,z+.09,w*.72,h*.5,w*.74)
 }
 house(floors:number,r:()=>number){
  const wall=['#ffe4b1','#ffbc79','#fff2d8','#f59470','#ffcd80','#f9ecd4'][Math.floor(r()*6)]
  const roof=['#cd5030','#e86a37','#bc4026','#ef7948'][Math.floor(r()*4)]
  const shutter=r()>.35?teal:'#875241'
  const h=.46*floors+.05,w=.69+r()*.14,d=.67+r()*.12
  this.box(wall,0,h/2,0,w,h,d)
  this.box('#d5b893',0,.047,0,w+.035,.094,d+.035)
  this.box(cream,0,h-.03,0,w+.045,.06,d+.045)
  for(let side=0;side<4;side++)this.local(0,0,0,side*Math.PI/2,()=>{
   const front=(side%2?w:d)/2
   this.local(0,0,front,0,()=>{
    for(let i=0;i<floors;i++){
     const y=i*.46+.25
     for(const x of [-.21,0,.21]){
      if(!i&&!x){
       this.box(shutter,x,.16,.01,.145,.32,.03)
       this.box(cream,x,.33,.025,.18,.03,.05)
       continue
      }
      this.box(cream,x,y,.006,.124,.229,.02)
      this.box(dark,x,y,.019,.092,.197,.015)
      this.box('#7da4a1',x,y+.025,.028,.075,.012,.01)
      for(const s of [-1,1])this.box(shutter,x+s*.072,y,.015,.029,.195,.027)
      this.box(cream,x,y-.11,.027,.15,.025,.07)
     }
     if(i && r()>.63){
      this.box(cream,0,y-.12,.06,.57,.035,.145)
      this.box(iron,0,y-.013,.127,.56,.018,.016)
      for(let b=-4;b<=4;b++)this.box(iron,b*.065,y-.065,.127,.012,.1,.012)
      this.add(ball,'#659743',.16,y-.045,.095,.19,.115,.1)
      this.add(ball,'#fa4963',.18,y+.004,.103,.11,.07,.09)
     }
    }
    if(r()>.64)for(let i=-3;i<=3;i++){
     const c=i%2?cream:roof
     this.box(c,i*.09,.368,.078,.09,.025,.18,.37)
     this.box(c,i*.09,.315,.157,.09,.055,.019)
    }
   })
  })
  const pitch=.31
  this.add(point,roof,0,h+pitch/2,0,(w+.1)*Math.SQRT2,pitch,(d+.1)*Math.SQRT2)
  this.box(roof,0,h,0,w+.095,.047,d+.095)
  this.box(wall,-.2,h+.18,-.09,.105,.29,.12)
  this.box(roof,-.2,h+.33,-.09,.145,.047,.155)
 }
 tower(n:number,beacon:boolean){
  const h=(beacon?1.09:2.02)+(n-1)*.4
  if(beacon){
   for(let i=0;i<5;i++)this.add(round,i%2?'#dc4831':'#fff8da',0,(i+.5)*h/5,0,.52-i*.038,h/5,.52-i*.038)
  }else{
   this.box('#ffd48d',0,h/2,0,.56,h,.56)
   for(const x of [-.26,.26])for(const z of [-.26,.26])this.box(cream,x,h/2,z,.065,h,.065)
   this.box(cream,0,h-.56,0,.64,.073,.64)
  }
  for(let i=0;i<4;i++)this.local(0,0,0,i*Math.PI/2,()=>{
   if(!beacon){
    this.add(round,wood,0,h-.27,.29,.393,.046,.393,Math.PI/2)
    this.add(round,'#fff8dd',0,h-.27,.319,.342,.02,.342,Math.PI/2)
    for(let j=0;j<12;j++)this.box(iron,.141*Math.sin(j*.524),h-.27+.141*Math.cos(j*.524),.332,.015,.022,.01)
    this.box(iron,-.034,h-.234,.34,.023,.112,.015,0,0,.74)
    this.box(iron,.047,h-.248,.34,.022,.122,.015,0,0,-1.16)
   }
   for(let j=0;j<3;j++)this.box(dark,0,.22+j*.4,beacon?.25-j*.034:.28,.081,.177,.025)
  })
  this.box(cream,0,h,0,.69,.09,.69)
  this.add(round,beacon?'#ffca55':dark,0,h+.22,0,.44,.4,.44)
  for(const x of [-.23,.23])for(const z of [-.23,.23])this.box(beacon?iron:cream,x,h+.22,z,.068,.44,.068)
  this.box(iron,0,h+.44,0,.67,.064,.67)
  const cap=beacon?.25:.68
  this.add(spire,beacon?'#d84428':'#31877e',0,h+.47+cap/2,0,.79,cap,.79)
  this.add(round,iron,0,h+.55+cap,0,.024,.24,.024)
  this.add(ball,'#ffc258',0,h+.68+cap,0,.085,.085,.085)
 }
}
export function lot(city:City,x:number,z:number){
 const [kind,n]=city[key(x,z)],m=new Model(),r=random(x,z)
 const park=kind==='Trees',beacon=kind==='Beacon'
 m.box('#bc9979',0,-.165,0,1,.29,1)
 m.box(park?'#a5bc5e':'#ecd4ad',0,-.03,0,1,.06,1)
 for(let i=0;i<4;i++){
  const a=i*Math.PI/2
  if(city[key(x+Math.round(Math.sin(a)),z+Math.round(Math.cos(a)))])continue
  m.local(0,0,0,a,()=>{
   for(let j=-2;j<=2;j++)m.box(j%2?'#deb994':'#cba989',j*.2,-.16,.484,.194,.213,.06)
   m.box(cream,0,-.015,.487,1,.055,.077)
   if(park||beacon)for(let j=0;j<6;j++){
    const size=.14+r()*.28
    m.add(ball,j%2?'#cab498':'#ad9683',r()-.5,-.2,.5+r()*.23,size,size,size,.2,r()*4)
   }
   else for(const s of [-.35,.35])m.add(round,wood,s,-.1,.53,.052,.34,.052)
  })
 }
 if(park){
  m.tree(-.19,-.14,.78+r()*.6,true,r)
  m.tree(.18,.1,.59+r()*.52,r()>.6,r)
  m.tree(-.21,.23,.41+r()*.29,false,r)
  for(let i=0;i<10;i++)m.add(ball,greens[i%5],r()*.8-.4,.08,r()*.8-.4,.24,.18,.23)
 }else if(kind==='House')m.house(n,r)
 else if(kind==='Square'){
  for(let i=-1;i<2;i++)for(let j=-1;j<2;j++)m.box('#f3ddbb',i*.33,.005,j*.33,.314,.01,.314)
  m.tree(-.32,-.32,.78,true,r)
  m.box(wood,.23,.1,-.24,.41,.09,.12)
 }else m.tower(n,beacon)
 return m
}
export function boat(){
 const m=new Model()
 m.add(trunk,wood,0,0,0,.8,.14,.3,Math.PI)
 m.add(round,cream,0,.067,0,.8,.054,.3)
 m.box(wood,0,.5,0,.021,.85,.021)
 for(const s of [-1,1]){
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute([.024*s,.17,0,.355*s,.17,0,.024*s,s>0?.74:.89,0],3))
  g.computeVertexNormals()
  m.add(g,s>0?'#fffef3':'#fff2ce',0,0,0,1,1,1)
 }
 m.box('#ea5032',.082,.904,0,.163,.074,.017)
 return m
}
