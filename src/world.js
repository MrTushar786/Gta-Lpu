import {T,scene,renderer,group,pi,sin,cos,clamp,rand,mat,tex,painted,mesh,box,soft,ball,plane,floor,cyl,ring,rod,sign,batch,mergeWorld,shade,lamp,pool} from './engine'
import * as map from './map'
import {reflective,puddle,waterAt,createTracks} from './fx'
import {finish as weather,dresser} from './materials'
import {createFlora} from './flora'
import osm from './osm-map.json'
export const campus=group(scene), fixed=group(campus),flora=createFlora(campus),walls=[], places=[],roads=[],trees=[],gates=[],lampSpots=[],props=[],debris=[]
const concrete=0xdcc2a4,cream=0xf1dfbf,dark=0x23313a,steel=0x67747b
export const glass=new T.MeshPhysicalMaterial({color:0x132834,roughness:.04,metalness:.06,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:1.75})
glass.userData.look='window'
const carGlass=new T.MeshPhysicalMaterial({color:0x16303f,roughness:.04,metalness:.1,clearcoat:1,clearcoatRoughness:.02,envMapIntensity:1.75}),carPaints=new Map()
carGlass.userData.look='none'
export function wall(x,z,w,d,h=20){const o={x,z,w:w/2,d:d/2,h};walls.push(o);return o}
export function place(name,type,x,z,info,dir=0){const p={name,type,x,z,info,dir,id:places.length};places.push(p);return p}

export const angle=3*pi/4, center=[745,1295], polygons=[]
const unit=Math.SQRT1_2
export const local=(x,z)=>[745+(z-x)*unit,1295-(x+z)*unit]
export const origin=local(0,1.1)
export const roboPark=[647,1198]
export const oat=group(fixed,745,0,1295,angle)
export const rot=(x,z)=>[-((x-745)+(z-1295))*unit,(x-745-z+1295)*unit]
let plant, brick2, panels, pots, leaf, stone

const shape=(q,h=24)=>{const X=q.map(p=>p[0]),Z=q.map(p=>p[1]);return {q,h,x0:Math.min(...X),x1:Math.max(...X),z0:Math.min(...Z),z1:Math.max(...Z)}}
const closed=q=>{const [a,b]=q[0],[c,d]=q[q.length-1];return a===c&&b===d?q:[...q,q[0]]}
function outline(q,h=24){polygons.push(shape(q,h))}
function hit(b,x,z,r){
 if(x<b.x0-r||x>b.x1+r||z<b.z0-r||z>b.z1+r)return false
 let inside=false
 for(let i=0,j=b.q.length-1;i<b.q.length;j=i++){
  const [u,v]=b.q[j],[a,d]=b.q[i],dx=a-u,dz=d-v
  if((v>z)!==(d>z)&&x<(z-v)*dx/dz+u)inside=!inside
  const f=clamp(((x-u)*dx+(z-v)*dz)/(dx*dx+dz*dz||1),0,1)
  if((x-u-f*dx)**2+(z-v-f*dz)**2<r*r)return true
 }
 return inside
}
// Collision lookups go through a coarse grid once the campus is built
const CELL=24,PAD=4,empty={polygons:[],walls:[]}
let grid
function index(){
 grid=new Map()
 const add=(kind,item,x0,x1,z0,z1)=>{
  for(let i=Math.floor((x0-PAD)/CELL);i<=Math.floor((x1+PAD)/CELL);i++)for(let j=Math.floor((z0-PAD)/CELL);j<=Math.floor((z1+PAD)/CELL);j++){
   const k=i+','+j
   let c=grid.get(k)
   if(!c)grid.set(k,c={polygons:[],walls:[]})
   c[kind].push(item)
  }
 }
 for(const b of polygons)add('polygons',b,b.x0,b.x1,b.z0,b.z1)
 for(const b of walls)add('walls',b,b.x-b.w,b.x+b.w,b.z-b.d,b.z+b.d)
}
export function blocked(x,z,r=.3,y=0){
 const near=grid?grid.get(Math.floor(x/CELL)+','+Math.floor(z/CELL))||empty:{polygons,walls}
 return near.polygons.some(b=>y<b.h&&hit(b,x,z,r))||near.walls.some(b=>!b.open&&y<b.h&&Math.abs(x-b.x)<b.w+r&&Math.abs(z-b.z)<b.d+r)
}
// Detailed collision check separating immovable walls/buildings from smashable poles & trees
export function wallHits(x,z,r=.3,y=0){
 const near=grid?grid.get(Math.floor(x/CELL)+','+Math.floor(z/CELL))||empty:{polygons,walls}
 const hitProps=[]
 let solid=false
 for(let i=0;i<near.polygons.length;i++){
  const b=near.polygons[i]
  if(y<b.h&&hit(b,x,z,r)){solid=true;break}
 }
 if(!solid){
  for(let i=0;i<near.walls.length;i++){
   const b=near.walls[i]
   if(b.open||y>=b.h||Math.abs(x-b.x)>=b.w+r||Math.abs(z-b.z)>=b.d+r)continue
   if(b.prop&&!b.prop.broken)hitProps.push(b.prop)
   else solid=true
  }
 }
 return {solid,props:hitProps}
}
const tmpAxis=new T.Vector3(),tmpFallQ=new T.Quaternion()
const stumpMat=new T.MeshStandardMaterial({color:0x5a422b,roughness:.95})
export function smashProp(prop,vx,vz){
 if(!prop||prop.broken)return false
 prop.broken=true;prop.wall.open=true
 const spd=Math.hypot(vx,vz),nx=spd>.01?vx/spd:0,nz=spd>.01?vz/spd:1
 if(prop.kind==='pole'){
  if(prop.lampIdx>=0&&lampSpots[prop.lampIdx])lampSpots[prop.lampIdx][1]=-999
  prop.group.visible=true
  prop.px=prop.x;prop.py=0;prop.pz=prop.z
  prop.vx=vx*1.06+(Math.random()-.5)*2.4;prop.vz=vz*1.06+(Math.random()-.5)*2.4
  prop.vy=3.2+Math.min(5.2,spd*.16)
  prop.ax=nz;prop.az=-nx;prop.angV=4.2+Math.min(6.4,spd*.22)
  prop.life=0;prop.settled=false
 }else{
  flora.hideAt(prop.x,prop.z)
  const stump=cyl(campus,stumpMat,prop.x,.26,prop.z,.24*Math.max(.85,prop.size),.52)
  stump.castShadow=false
  const g=flora.cloneTree(prop.treeKind||(prop.slim?'column':'broad0'),prop.size)||group(campus,prop.x,.48,prop.z)
  if(!g.parent)campus.add(g)
  g.position.set(prop.x,.42,prop.z)
  prop.group=g;prop.px=prop.x;prop.py=.42;prop.pz=prop.z
  prop.vx=vx*.55+(Math.random()-.5)*1.4;prop.vz=vz*.55+(Math.random()-.5)*1.4
  prop.vy=2.2+Math.min(3.8,spd*.09)
  prop.ax=nz;prop.az=-nx;prop.angV=2.6+Math.min(3.2,spd*.10)
  prop.life=0;prop.settled=false
 }
 prop.tilted=0
 debris.push(prop)
 if(debris.length>40){
  const old=debris.shift()
  if(old.kind==='tree'&&old.group)campus.remove(old.group)
 }
 return true
}
export function updateDebris(dt){
 if(!debris.length)return
 for(let i=debris.length-1;i>=0;i--){
  const p=debris[i]
  if(p.settled)continue
  p.life+=dt
  p.vy-=18*dt
  p.px+=p.vx*dt;p.py+=p.vy*dt;p.pz+=p.vz*dt
  const floorY=p.kind==='pole'?.16:.38
  if(p.py<=floorY){
   p.py=floorY
   if(p.vy<-1.8){p.vy*=-.28;p.vx*=.62;p.vz*=.62;p.angV*=.68}
   else{p.vy=0;p.vx*=Math.exp(-6*dt);p.vz*=Math.exp(-6*dt)}
  }
  // Tip flat to ~90 deg along the impact axis so knocked poles/trees rest realistically on the road
  const maxAng=Math.PI*.485
  if(p.tilted<maxAng){
   const step=Math.min(maxAng-p.tilted,p.angV*dt)
   tmpAxis.set(p.ax,0,p.az).normalize()
   tmpFallQ.setFromAxisAngle(tmpAxis,step)
   p.group.quaternion.premultiply(tmpFallQ)
   p.tilted+=step
  }
  p.group.position.set(p.px,p.py,p.pz)
  if(p.py<=floorY+.01&&p.tilted>=maxAng-.02&&Math.hypot(p.vx,p.vz)<.12){
   p.settled=true
  }
 }
}
// Fast 3-sample sightline occlusion test against tall campus buildings (h >= 9 m) via existing spatial grid.
export function occluded(cx,cy,cz,tx,ty,tz){
 if(!grid||cy>18||ty>18)return false
 const dx=tx-cx,dz=tz-cz
 if(dx*dx+dz*dz<324)return false
 const topY=Math.max(cy,ty)+1.2
 for(let s=1;s<=3;s++){
  const f=s*.25,x=cx+dx*f,z=cz+dz*f
  const cell=grid.get(Math.floor(x/CELL)+','+Math.floor(z/CELL))
  if(!cell)continue
  const list=cell.polygons
  for(let i=0;i<list.length;i++){
   const b=list[i]
   if(b.h>=9&&topY<b.h&&hit(b,x,z,0))return true
  }
 }
 return false
}
export function height(x,z){
 if(Math.abs(x-745)>65||Math.abs(z-1295)>65)return 0
 const [u,v]=rot(x,z),a=Math.abs(u),D=-v
 if(a>31||D<10||D>49)return 0
 if(D<25&&a>7.6+(D-14)*.46&&a<10.6+(D-14)*.46&&D>14)return .15*Math.ceil((D-14)*26/11)
 if(D>16&&D<25&&a>15.5&&a<=30&&D>20+(a-15.5)*.25)return 3.9
 if(D>=25&&D<=49-0.012*a*a)return 3.9+.35*clamp(Math.ceil((D-27+.003*a*a)/.84),0,15)
 return 0
}
export function free(x,z,r=.38,ride=false){
 if(x<150+r||x>1440-r||z<348+r||z>2045-r)return false
 if(ride&&height(x,z)>0)return false
 return !blocked(x,z,r)
}

function foliage(){
 const t=painted(512,512,(g,w,h)=>{
  for(let i=0;i<230;i++){
   let a=rand()*pi*2,r=Math.sqrt(rand())*207,x=256+sin(a)*r,y=256+cos(a)*r
   const base=1-y/512+rand()*.5
   for(let j=0;j<110;j++){
    const l=14+base*26+rand()*10
    g.fillStyle='hsl('+(72+rand()*23)+',44%,'+l+'%)'
    g.beginPath();g.ellipse(x+rand()*64-32,y+rand()*58-29,3+rand()*6,2+rand()*2,rand()*pi,0,pi*2);g.fill()
   }
  }
 })
 leaf=new T.MeshLambertMaterial({map:t,alphaTest:.43,side:T.DoubleSide})
}
function tree(x,z,size=1){
 shade(fixed,x,.09,z,3*size,2.4*size)
 const treeKind='broad'+Math.floor(Math.abs(x*7.3+z*13.1))%3
 trees.push([x,z]);const w=wall(x,z,.36,.36,5)
 const p={kind:'tree',treeKind,x,z,size,slim:false,wall:w,broken:false}
 w.prop=p;props.push(p)
 rand();rand()
 flora.add(treeKind,x,z,size)
}
// Plantation trees are slim and upright
function slim(x,z){
 const h=7+rand()*3
 for(let k=0;k<5;k++)rand()
 flora.add('column',x,z,h/8.4)
 trees.push([x,z]);const w=wall(x,z,.3,.3,5)
 const p={kind:'tree',treeKind:'column',x,z,size:h/8.4,slim:true,wall:w,broken:false}
 w.prop=p;props.push(p)
}
function pole(x,z,rot=0){
 floor(fixed,pool,x+.6*cos(rot),.095,z-.6*sin(rot),9,9).castShadow=false
 const g=group(campus,x,0,z,rot)
 cyl(g,dark,0,2.8,0,.062,5.6);cyl(g,dark,0,.42,0,.13,.84)
 box(g,dark,.39,5.58,0,1.05,.09,.24)
 box(g,lamp,.6,5.52,0,.56,.04,.2)
 batch(g,0,true)
 const lampIdx=lampSpots.length
 lampSpots.push([x+.6*cos(rot),5.25,z-.6*sin(rot)])
 const w=wall(x,z,.15,.15,5.6)
 const p={kind:'pole',x,z,rot,group:g,wall:w,lampIdx,broken:false}
 w.prop=p;props.push(p)
}
function turnstile(x,z,p,r=0){
 const c=cos(r),s=sin(r),at=u=>[x+u*c,z-u*s],C=Math.abs(c),S=Math.abs(s)
 for(let i of [-1,1]){
  const [X,Z]=at(i*.98),post=group(fixed,X,0,Z,r)
  box(post,steel,0,.54,0,.42,1.08,1.54)
  box(post,dark,0,1.1,0,.45,.12,1.6)
  box(post,lamp,0,1.17,0,.27,.025,.36)
  wall(X,Z,C*.42+S*1.54,S*.42+C*1.54,1.25)
 }
 const [gx,gz]=at(-.7)
 const gate=group(campus,gx,.81,gz,r)
 gate.rotation.order='YXZ'
 for(let i=0;i<3;i++)rod(gate,steel,[0,0,0],[1.43,.43*cos(2*pi*i/3),.43*sin(2*pi*i/3)],.043)
 gates.push({gate,p,x,z})
 wall(x,z,C*1.6+S*.45,S*1.6+C*.45,1.2);gates.at(-1).wall=walls.at(-1)
}

function surface(base,dx,dy,grit){
 const map=painted(1024,1024,(c,w,h)=>{
  c.fillStyle=base;c.fillRect(0,0,w,h)
  for(let y=0;y<h;y+=dy)for(let x=(y/dy%2)*-dx/2;x<w;x+=dx){
   c.fillStyle=rand()>.54?'rgba(20,15,10,'+rand()*.12+')':'rgba(255,234,205,'+rand()*.09+')'
   c.fillRect(x,y,dx-1,dy-1)
   c.fillStyle='rgba(240,225,215,.29)';c.fillRect(x,y,dx,1);c.fillRect(x,y,1,dy)
  }
  const bits=c.getImageData(0,0,w,h)
  for(let i=0;i<bits.data.length;i+=4){
   const n=(rand()-.5)*grit
   for(let j=0;j<3;j++)bits.data[i+j]+=n
  }
  c.putImageData(bits,0,0)
  for(let i=0;i<7000;i++){c.fillStyle='rgba(255,247,233,'+rand()*.16+')';c.fillRect(rand()*w,rand()*h,rand()*5,rand()*4)}
 })
 return mat(0xffffff,{map})
}
// Brickwork and stone panels are drawn by the shader, so they keep their real size on any wall
function masonry(material,color,look){
 material.map=null;material.color.set(color);material.roughness=.88;material.userData.look=look
 return material
}
function slab(g,c,q,h,y=0){
 const outline2=new T.Shape(q.map(([x,z])=>new T.Vector2(x,-z)))
 const geo=new T.ExtrudeGeometry(outline2,{depth:h,bevelEnabled:false})
 const uv=geo.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.125,uv.getY(i)*.125)
 const m=mesh(g,geo,c,0,y,0);m.rotation.x=-pi/2;return m
}
function pot(g,x,y,z,s=1){
 mesh(g,pots,0xab5432,x,y+.21*s,z,s,s,s)
 cyl(g,0xcd8053,x,y+.42*s,z,.258*s,.054*s)
 for(let i=0;i<4;i++)rand()
 flora.add('shrub',...local(x,z),.55*s,y+.42*s,1.15)
}
function theatre(){
 const g=oat,terrace=0xb48875,edge=0xe5c8b5
 const paving=tex('grey_tiles',18,16,0xffe3ce);paving.userData.look='hard'
 const bronze=mat(0x986b47,{metalness:.72,roughness:.33})
 bronze.userData.look='metal'
 const reveals=new T.CylinderGeometry(1.31,1.31,.64,18,1,true)
 const liner=mat(0x633421,{side:T.DoubleSide,metalness:.26,roughness:.54})
 liner.userData.look='metal'
 mesh(g,new T.PlaneGeometry(104,94,14,14),paving,0,.039,-7,1,1,1,false).rotation.x=-pi/2
 // Four floors of circular openings in a folded brick screen. The courtyard behind the holes is open.
 const panel=new T.Shape()
 panel.moveTo(-2.48,0);panel.lineTo(2.48,0);panel.lineTo(2.48,13.9);panel.lineTo(-2.48,13.9);panel.closePath()
 for(let k=0;k<4;k++){
  let hole=new T.Path();hole.absarc(0,1.68+k*3.32,1.32,0,2*pi,true);panel.holes.push(hole)
 }
 const geo=new T.ExtrudeGeometry(panel,{depth:.42,bevelEnabled:false,curveSegments:20})
 const uv=geo.attributes.uv
 for(let j=0;j<uv.count;j++)uv.setXY(j,uv.getX(j)*.15,uv.getY(j)*.15)
 const shell=masonry(surface('#8f5243',32,10,32),0x955646,'brick')
 for(let i=0;i<14;i++){
  const a=(i-6.5)*.099,r=49,frame=group(g,r*sin(a),0,-r*cos(a),-a)
  mesh(frame,geo,shell,0,12.16,0)
  // Projecting eaves, a setback roof rail and angled brackets follow the curved screen.
  box(frame,bronze,0,26.24,.22,4.96,.14,1.65)
  box(frame,steel,0,27.1,-.36,5,.055,.055)
  for(const s of [-1,1]){
   cyl(frame,steel,s*1.99,26.63,-.36,.04,.96)
   rod(frame,bronze,[s*1.97,25.45,.42],[s*1.97,26.18,.96],.055)
   cyl(frame,bronze,s*1.94,19.16,.5,.085,13.92)
  }
  if(i===6||i===7){
   box(frame,dark,0,10.72,.42,4.95,1.42,.28)
   sign(frame,i===6?'LPU    /    OPEN AIR':'THEATRE',0,10.72,.575,4.72,1.08,'#192128','#ffcd83')
  }
  box(frame,0x76463c,-2.34,17.63,.34,.36,17.1,.49)
  box(frame,brick2,.01,4.53,-6,5.04,9.06,11.52)
  box(frame,i%3?0x29262a:0x595952,0,17.45,-4.85,5.7,17,1)
  box(frame,0x2f2624,0,13,-9.6,6.42,26,9)
  box(frame,0x9b624c,0,26,-5.7,6.27,.37,11.6)
  if([2,3,4,5,8,11,12].includes(i))box(frame,brick2,0,26.9,-2.5,5.24,1.52,3)
  for(let k=0;k<4;k++){
   const y=12.1+k*3.32
   mesh(frame,reveals,liner,0,y+1.74,.22).rotation.x=pi/2
   ring(frame,bronze,0,y+1.74,.54,1.36,.084).castShadow=false
   ring(frame,0xc68760,0,y+1.74,.435,1.48,.058).castShadow=false
   box(frame,glass,0,y+1.61,-4.28,4.75,2.87,.12).castShadow=false
   box(frame,lamp,0,y+2.96,-2.9,3.66,.05,.12).castShadow=false
   box(frame,0x684e40,0,y,-2,5.37,.26,4.1)
   box(frame,0x383835,0,y+1.12,-.33,5,.053,.056)
   for(let n=-3;n<=3;n++)box(frame,0x454443,n*.36,y+.63,-.32,.021,.64,.024)
  }
  if(![0,4,9,13].includes(i)){
   for(let k=0;k<10;k++)box(frame,0xaba099,k*.46-2.07,10.66,.01,.24,3.08,.34)
  }
  const pts=[[-2.47,-.1],[2.47,-.1],[3.19,-14],[-3.19,-14]].map(([x,z])=>local((r-z)*sin(a)+x*cos(a),-(r-z)*cos(a)+x*sin(a)))
  outline(pts,26)
 }
 // Upper stepped fan and two separate narrow stair aisles
 for(let i=-12;i<=12;i++){
  const x=i*2.46, offset=.003*x*x
  const half=Math.abs(i)===4,steps=half?30:15
  box(g,brick2,x,1.94,-32+offset,2.47,3.88,14)
  box(g,edge,x,3.88,-26+offset,2.47,.087,2.16)
  for(let j=0;j<steps;j++){
   const d=12.6/steps,H=(j+1)*5.25/steps
   box(g,half?0x976d5b:terrace,x,3.9+H/2,-27-(j+.5)*d+offset,2.47,H,d+.006)
   box(g,half?0xbc9580:edge,x,3.9+H,-27-j*d+offset,2.47,.044,.07)
  }
  const start=39.6-offset,end=Math.sqrt(49**2-x*x)
  box(g,terrace,x,4.57,-(start+end)/2,2.48,9.14,end-start+1.5)
 }
 // The lower triangle projects toward the viewer. Each row has individual pots.
 const triangle=[[-10.5,-24.9],[10.5,-24.9],[0,-12.24]]
 outline(triangle.map(p=>local(...p)),3.86)
 slab(g,brick2,triangle,.65)
 for(let row=0;row<9;row++){
  let z=-12.62-row*1.411,W=1.14+2.39*row,H=.64+row*.405
  box(g,terrace,0,H/2,z,W,H,1.62)
  box(g,edge,0,H,z,W,.072,1.61)
  for(let k=-row;k<=row;k++)pot(g,k*1.112,H,z,1.08)
 }
 for(let s of [-1,1]){
  for(const [u,y,v] of [[11.8,4.8,-22],[10.9,9.6,-36]]){
   const [X,Z]=local(s*u,v)
   lampSpots.push([X,y,Z])
  }
  // Tubular handrails and inset step lighting along the existing walkable stairs.
  for(const side of [-1,1]){
   const point=j=>[s*(9.1+j*.194+side*1.42),1.16+j*.15,-14.21-j*11/26]
   rod(g,bronze,point(0),point(25),.061)
   for(let j=0;j<=25;j+=5){
    const [x,y,z]=point(j)
    cyl(g,steel,x,y-.24,z,.046,.48)
    box(g,lamp,x-s*side*.17,y-.67,z+.21,.115,.11,.15)
   }
  }
  for(const side of [-1,1]){
   const x=s*9.84+side*1.07
   rod(g,steel,[x,4.94,-27],[x,10.18,-39.6],.052)
   for(let j=0;j<=6;j++)cyl(g,steel,x,4.43+j*.875,-27-j*2.1,.04,1.05)
  }
  for(let j=0;j<21;j++)pot(g,s*(j*.529+.08),.03,-11.62-j*.638,.88)
  for(let j=0;j<26;j++){
   const h=(j+1)*.15,z=-14.21-j*11/26,u=9.1+j*.194
   box(g,terrace,s*u,h/2,z,2.94,h,.431)
   box(g,edge,s*u,h,z+.204,2.92,.026,.068)
   for(let x of [u-1.42,u+1.42]){
    box(g,brick2,x*s,(h+.54)/2,z,.29,h+.54,.53,-s*.435)
    box(g,edge,x*s,h+.54,z,.32,.09,.53,s*.435)
   }
  }
  box(g,brick2,10.11*s,2.29,-21.23,.42,4.58,8.27,s*-.57)
  box(g,edge,10.11*s,4.6,-21.23,.46,.13,8.27,s*-.57)
  slab(g,brick2,[[s*15.5,-20],[s*30.62,-24],[s*30.62,-25],[s*15.5,-25]],3.89)
  for(let i=0;i<15;i++){
   let x=s*(16+i),z=-20.36-i*.252
   box(g,brick2,x,4.31,z,1.18,.94,.39,s*.248)
   box(g,edge,x,4.81,z,1.16,.09,.42,s*.248)
  }
  box(g,brick2,30.6*s,3.25,-32.5,.68,6.5,16.8)
  for(let k=0;k<10;k++){
   box(g,brick2,30.6*s,6.53+k*.14,-24.5-k*.9,.65,.35+k*.28,.926)
   for(let y=1;y<=3;y++)box(g,0x261d1c,s*(16+k*1.46),y*.72,-20.1-k*.37,.48,.4,.06,s*.248)
  }
  for(let j=0;j<10;j++){
   const end=group(g,s*(37+j*3.48),0,-(40+j*2.22),s*.57)
   box(end,brick2,0,12.8,-2.7,4.24,25.6,5.3)
   for(let k=0;k<7;k++){
    box(end,0x393432,0,2.3+k*3.54,.016,2.43,2.2,.134)
    box(end,0x745345,0,2.3+k*3.54,.106,.1,2.2,.2)
   }
  }
  for(let k=0;k<(s===-1?5:3);k++){
   const y=5.4+k*3.52
   box(g,brick2,s*42.2,y,-35.21,19.25,1.58,5.58)
   box(g,0xd1b393,s*42.2,y-.8,-35.21,19.28,.08,5.6)
   for(let j of [0,2])box(g,brick2,s*(33+j*9),y-2,-35.29,.47,4,4.64)
  }
  for(let i=0;i<7;i++){
   const X=(i===0?6.65:5.45+i*3.53)*s,Z=-6.8-i*1.77
   box(g,0x926e52,X,.15,Z,1.48,.29,1.46)
   mesh(g,plant,0xd9b289,X,.53,Z,1,.91,1).rotation.y=pi/4
   wall(...local(X,Z),1.3,1.3,.82)
  }
 }
 place('Open Air Theatre','stage',...local(0,-7),'Perform on stage',angle)
}

// Roads: every surface is one mesh, so bends and crossings join cleanly.
const lines=[]
function prepare(){
 for(const [id,w,kind] of map.roads)lines.push({q:osm.roads[id],w,kind})
 for(const [w,kind,...q] of map.traced)lines.push({q,w,kind})
 for(const {q,w,kind} of lines){
  const walk=kind==='path'||w<4
  for(let i=1;i<q.length;i++){
   const [a,b]=q[i-1],[c,d]=q[i],l=Math.hypot(c-a,d-b)
   if(l)roads.push([(a+c)/2,(b+d)/2,l,Math.atan2(c-a,d-b),w,walk,kind])
  }
 }
}
export function onRoad(x,z,margin=0,drive=false){
 return roads.some(([X,Z,l,a,w,walk])=>(!drive||!walk)&&Math.abs((x-X)*cos(a)-(z-Z)*sin(a))<w/2+margin&&Math.abs((x-X)*sin(a)+(z-Z)*cos(a))<l/2+margin)
}
// What the tyres are rolling over, for dust, grip, bumps and tracks
export function surfaceAt(x,z){
 let found
 for(const [X,Z,l,a,w,,kind] of roads){
  if(Math.abs((x-X)*cos(a)-(z-Z)*sin(a))<w/2&&Math.abs((x-X)*sin(a)+(z-Z)*cos(a))<l/2+w/2){if(kind!=='dirt')return 'road';found='dirt'}
 }
 if(found)return found
 if(Math.hypot(x-745,z-1295)<55)return 'hard'
 let top
 for(const a of areas)if((!top||a.level>top.level)&&hit(a,x,z,0))top=a
 return top?.kind==='lawn'||top?.kind==='meadow'?'grass':['paved','plaza','parking','red'].includes(top?.kind)?'hard':'soil'
}
// Ground layers use polygon offsets, so overlapping surfaces never flicker
const layers=new Map()
function layered(source,level){
 const key=source.uuid+level
 if(!layers.has(key)){
  const m=source.clone()
  Object.assign(m,{polygonOffset:true,polygonOffsetFactor:-level,polygonOffsetUnits:-level*4})
  if(source.userData.water)reflective(m);else weather(m,source.userData.ground)
  layers.set(key,m)
 }
 return layers.get(key)
}
function paint(base,{stripes=0,joints=0,grain=22}={}){
 const t=painted(512,512,(c,w,h)=>{
  c.fillStyle=base;c.fillRect(0,0,w,h)
  for(let i=0;i<170;i++){
   c.fillStyle=rand()>.5?'rgba(255,240,210,.07)':'rgba(40,30,15,.07)'
   c.beginPath();c.ellipse(rand()*w,rand()*h,8+rand()*44,5+rand()*28,rand()*pi,0,pi*2);c.fill()
  }
  if(stripes)for(let y=0;y<h;y+=stripes){c.fillStyle='rgba(30,22,10,.17)';c.fillRect(0,y,w,stripes*.45)}
  const bits=c.getImageData(0,0,w,h)
  for(let i=0;i<bits.data.length;i+=4){
   const n=(rand()-.5)*grain
   for(let j=0;j<3;j++)bits.data[i+j]+=n
  }
  c.putImageData(bits,0,0)
  if(joints){
   c.fillStyle='rgba(90,80,70,.18)'
   for(let v=0;v<w;v+=joints){c.fillRect(v,0,2,h);c.fillRect(0,v,w,2)}
  }
 })
 return new T.MeshStandardMaterial({map:t,roughness:.93})
}
// Colours double as the key for the campus map
const kinds={
 field:'#8b755b',crop:'#5d7c3b',orchard:'#76804c',soil:'#bea582',sand:'#cdb184',meadow:'#8f9457',lawn:'#6d9440',
 paved:'#cdbfae',plaza:'#d3ccc0',parking:'#a19d98',red:'#b16f60',water:'#3f625c',
}
let materials
// the grass photo is olive-brown, so lawns get a linear-space tint towards the green seen on site
const tinted=(m,r,g,b)=>{const copy=m.clone();copy.color.setRGB(r,g,b);return copy}
const surfaced=(m,ground)=>{m.userData.ground=ground;return m}
function ground(){
 materials={
  field:[paint('#8e775c',{stripes:32}),24],crop:[paint('#617f3d',{stripes:28}),22],orchard:[paint('#7b7f50'),18],
  soil:[paint('#bda27d'),23],sand:[paint('#d0b78c',{grain:30}),13],meadow:[tinted(tex('grass'),1.05,1.55,1.25),23],lawn:[tinted(tex('grass'),.72,1.55,.85),17],
  paved:[paint('#bbb2a3',{joints:64,grain:18}),9],plaza:[paint('#cbc5ba',{joints:64,grain:14}),12],parking:[paint('#99968f',{grain:30}),11],
  red:[surface('#b06d5e',64,32,20),7],water:[new T.MeshStandardMaterial({color:0x44675f,roughness:.16,metalness:.35}),8],
 }
 for(const [kind,[material]] of Object.entries(materials))
  if(kind==='water')material.userData.water=true
  else surfaced(material,kind==='meadow'||kind==='lawn'?'grass':['paved','plaza','parking','red'].includes(kind)?'hard':'soil')
 const base=mesh(fixed,new T.PlaneGeometry(2700,3400,54,68),weather(paint('#948a68',{grain:30}),'soil'),715,-.025,1185,1,1,1,false)
 base.rotation.x=-pi/2;base.material.map.repeat.set(90,113)
 const oval=(kind,x,z,rx,rz)=>[kind,Array.from({length:48},(_,i)=>[x+rx*sin(i*pi/24),z+rz*cos(i*pi/24)])]
 const done=[]
 for(const [kind,q] of [...map.ground,...map.ovals.map(v=>oval(...v))]){
  const b=shape(q)
  b.kind=kind
  b.level=1+done.reduce((n,a)=>a.x0<b.x1&&a.x1>b.x0&&a.z0<b.z1&&a.z1>b.z0?Math.max(n,a.level):n,0)
  done.push(b)
  const [material,scale]=materials[kind]
  surfacePatch(q,layered(material,Math.min(b.level,8)),Math.min(b.level,8)*.0028,scale)
 }
 areas.push(...done)
}
export const areas=[]
function surfacePatch(q,material,y,scale){
 const geo=new T.ShapeGeometry(new T.Shape(q.map(([x,z])=>new T.Vector2(x,-z))))
 const uv=geo.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/scale,uv.getY(i)/scale)
 mesh(fixed,geo,material,0,y,0,1,1,1,false).rotation.x=-pi/2
}
function networkSurface(list,pad,y,material){
 const verts=[],uv=[]
 const pt=(x,z)=>{verts.push(x,y,z);uv.push(x/8,z/8)}
 for(const {q,w} of list){
  const r=w/2+pad
  for(let i=0;i<q.length;i++){
   const [a,b]=q[i]
   for(let j=0;j<10;j++){
    const u=j*pi/5,v=(j+1)*pi/5
    pt(a,b);pt(a+r*sin(u),b+r*cos(u));pt(a+r*sin(v),b+r*cos(v))
   }
   if(!i)continue
   const [c,d]=q[i-1],l=Math.hypot(c-a,d-b)
   if(!l)continue
   const X=(d-b)*r/l,Z=(a-c)*r/l
   pt(a+X,b+Z);pt(a-X,b-Z);pt(c+X,d+Z)
   pt(c+X,d+Z);pt(a-X,b-Z);pt(c-X,d-Z)
  }
 }
 if(!verts.length)return
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.computeVertexNormals()
 mesh(fixed,geo,material,0,0,0,1,1,1,false)
}
function network(){
 const drains=map.water.map(([w,...q])=>({q,w}))
 networkSurface(drains,2.6,.026,layered(materials.soil[0],8))
 networkSurface(drains,0,.03,layered(materials.water[0],9))
 const of=(...k)=>lines.filter(l=>k.includes(l.kind))
 const asphalt=tex('asphalt_02',1,1,0x737579),highway=tex('asphalt_02',1,1,0x55575b)
 const light=paint('#7e7d79',{grain:26}),dirt=paint('#ab916a'),red=surface('#a35f51',64,32,22),path=tex('grey_tiles',1,1,0xd4bea2)
 for(const m of [asphalt,highway,light,red])surfaced(m,'road')
 surfaced(dirt,'soil');surfaced(path,'hard')
 networkSurface(of('concrete','red','asphalt'),.5,.036,layered(surfaced(mat(0xd9d4c8),'hard'),9))
 networkSurface(of('highway'),1.2,.036,layered(surfaced(mat(0xc9c4b4),'hard'),9))
 networkSurface(of('dirt'),0,.042,layered(dirt,10))
 networkSurface(of('path'),0,.047,layered(path,11))
 networkSurface(of('concrete'),0,.052,layered(light,12))
 networkSurface(of('asphalt'),0,.056,layered(asphalt,13))
 networkSurface(of('red'),0,.06,layered(red,14))
 networkSurface(of('highway'),0,.064,layered(highway,15))
 // lane markings on the national highway and the main diagonal avenue
 const dashes=(q,gap,long,width)=>{
  for(let i=1;i<q.length;i++){
   const [a,b]=q[i-1],[c,d]=q[i],l=Math.hypot(c-a,d-b),r=Math.atan2(c-a,d-b)
   for(let u=long;u<l-long;u+=gap)box(fixed,0xe9e5d6,a+(c-a)*u/l,.07,b+(d-b)*u/l,width,.012,long,r).castShadow=false
  }
 }
 for(const l of of('highway'))dashes(l.q,9,4,.22)
 for(const l of of('asphalt','concrete')){
  if(l.w>=7&&l.q!==osm.roads[18460])dashes(l.q,7,2.65,.14)
 }
 dashes(osm.roads[18460],7,3,.18)
 wheelRuts(of('dirt'))
 for(const [w,...q] of map.water)for(let i=1;i<q.length;i++){
  const [a,b]=q[i-1],[c,d]=q[i],l=Math.hypot(c-a,d-b)
  for(let u=0;u<l;u+=8)waterAt(a+(c-a)*u/l,b+(d-b)*u/l,w/2)
 }
 for(const p of map.puddles)puddle(campus,...p)
}
// Old tyre marks pressed into the dirt tracks
function wheelRuts(dirtRoads){
 const ruts=createTracks(fixed,7000,-19),brown=new T.Color(0x6b5133)
 dirtRoads.forEach(({q,w},n)=>{
  for(const side of [-1,1]){
   for(let i=1;i<q.length;i++){
    const [a,b]=q[i-1],[c,d]=q[i],l=Math.hypot(c-a,d-b),off=side*Math.min(.78,w*.22)
    for(let u=0;u<l;u+=.8)ruts.add(n+':'+side,a+(c-a)*u/l-(d-b)/l*off,b+(d-b)*u/l+(c-a)/l*off,.46,brown,.78)
   }
  }
 })
}

// Building shells follow the mapped outline; windows and balconies are laid along each wall.
export const blocks=[]
const shapes={}
const paints={white:0xe4e0d7,hall:0xd5d1c8,studio:0xd9c3a5,gurudwara:0xf2eee2}
const homes=[0xd8c9b0,0xc7b19c,0xc2c6c2,0xd2b29a,0xe0d6c2,0xb9a79a]
const fan=new T.CylinderGeometry(.245,.245,.032,12)
function structure(key,n,style,poly){
 const q=closed(poly),high=3.42*n
 shapes[key]=q
 blocks.push({q,style,h:high})
 const paintWith=style==='village'?homes[Math.floor(rand()*homes.length)]:style==='grey'?panels:paints[style]||brick2
 outline(q,high)
 slab(fixed,paintWith,q,high)
 slab(fixed,style==='village'?0xb3aa9b:0xbcb19f,q,.25,high)
 const winding=Math.sign(q.slice(1).reduce((a,[x,z],j)=>a+q[j][0]*z-q[j][1]*x,0))
 const host=style==='dorm'||style==='studio',academic=style==='academic'
 let accent=Math.floor(rand()*3)
 for(let j=1;j<q.length;j++){
  const [x,z]=q[j-1],[X,Z]=q[j],L=Math.hypot(X-x,Z-z)
  if(L<4.75)continue
  const face=group(fixed,(x+X)/2,0,(z+Z)/2)
  face.rotation.y=Math.atan2(z-Z,X-x)+(winding>0?pi:0)
  if(style==='village'){
   for(let row=0;row<n;row++)for(let u=-L/2+2.4;u<L/2-1.6;u+=4.4)box(face,0x2f3b40,u,1.8+3.42*row,.06,1.3,1.4,.1)
   box(face,paintWith,0,high+.6,-.12,L,.75,.24)
   continue
  }
  const bays=Math.max(1,Math.floor(L/(host?4.8:4.14))),pitch=L/bays
  for(let row=0;row<n;row++){
   const y=1.95+3.42*row
   box(face,glass,0,y,.065,L-.81,host?1.97:1.89,.16)
   box(face,style==='grey'||style==='white'?concrete:0xb48673,0,y-1,.14,L-.74,.117,.42)
   if(!host)box(face,0x413934,0,y+.29,.17,L-.86,.077,.106)
  }
  accent++
  for(let b=0;b<bays;b++){
   const x=-L/2+pitch*(b+.5),colored=academic&&b%4===1
   box(face,colored?[0xd98433,0xd9b23c,0x71a04f][accent%3]:paintWith,x,high/2,.143,pitch*(host?.32:.375),high,.46)
   if(b>0)box(face,host?0xbbada1:steel,x-pitch/2,high/2,.159,.099,high,.12)
   if(host&&b%2===0)for(let k=1;k<n;k+=2){
    const y=3.42*k+2.45
    box(face,0xc6b6a4,x+.9,y,.44,.94,.61,.46).castShadow=false
    const fM=mesh(face,fan,dark,x+.79,y,.68);fM.rotation.x=pi/2;fM.castShadow=false
   }
   if((academic||style==='study')&&b%3===1){
    box(face,0xb3673e,x,high*.5+1.63,.56,.26,high-3.26,.85,.42).castShadow=false
   }
   if(academic&&b%4===3)for(let k=1;k<n;k++){
    box(face,0x3d7d6b,x,3.42*k+.93,.5,pitch*.92,.86,.1)
    box(face,0xd8cdbb,x,3.42*k+.42,.34,pitch*.96,.18,.46)
   }
   if(style==='mall'){
    box(face,glass,x,2.5,.46,pitch*.86,4.5,.2)
    box(face,[0xa23d35,0x2e5d8a,0xd9a441,0x3f7d55][(b+j)%4],x,5.1,.7,pitch*.86,.62,.6)
   }
  }
  if(L>14){
   box(face,steel,0,high+.24,.14,L,.12,1.22)
   for(const s of [-1,1]){
    const u=s*(L*.5-.32)
    cyl(face,steel,u,high*.5,.29,.091,high).castShadow=false
   }
   box(face,0xbeb099,0,high+.28,-4,5,.73,4)
   if(host)for(let i=0;i<3;i++)cyl(face,0x34363a,i*2-2,high+1.1,-4,.76,1.77)
   if(style==='study'){
    box(face,glass,L*.36,high*.5,.27,Math.min(L*.25,6),high,.88)
    for(let i=0;i<n;i++)box(face,0xab9b84,L*.36,i*3.42,.6,Math.min(L*.25,6),.21,.76)
   }
  }
 }
 if(['academic','dorm','solar','mall','study'].includes(style)&&n>3)solar(q,high,style==='solar'||style==='academic'?1:1.45)
 if(style==='gurudwara'){
  const b=shape(q),x=(b.x0+b.x1)/2,z=(b.z0+b.z1)/2
  ball(fixed,0xf7f4ea,x,high+1.2,z,11,9,11)
  cyl(fixed,0xd9a63a,x,high+6.4,z,.25,2.4)
  for(let s of [-1,1])for(let t of [-1,1])ball(fixed,0xf7f4ea,x+s*(b.x1-b.x0)*.38,high+.6,z+t*6,3.4,3.2,3.4)
  cyl(fixed,0xe58a1f,b.x0-4,11,z,.22,22);box(fixed,0xf29a20,b.x0-2.9,20.8,z,2.2,1.4,.08)
  wall(b.x0-4,z,.5,.5)
 }
}
// Solar panel rows, as seen on nearly every large LPU roof
function solar(q,high,gap=1){
 const b=shape(q),inside=(x,z)=>[[-2.6,-1.4],[2.6,-1.4],[-2.6,1.4],[2.6,1.4]].every(([u,v])=>hit(b,x+u,z+v,0))
 for(let x=b.x0+4;x<b.x1-3;x+=6.2*gap)for(let z=b.z0+3;z<b.z1-2;z+=4*gap){
  if(!inside(x,z))continue
  box(fixed,0x2c3f5e,x,high+.62,z,5.2,.09,2.7).rotation.x=.17
  box(fixed,steel,x,high+.38,z,4.6,.3,.12)
 }
}
function sheds(){
 for(const [poly,h,color,panel] of map.sheds){
  const q=closed(poly),b=shape(q),w=b.x1-b.x0,d=b.z1-b.z0
  blocks.push({q,style:'shed',h})
  outline(q,h)
  slab(fixed,color,q,h)
  if(panel)solar(q,h)
  else box(fixed,0xb4b2aa,(b.x0+b.x1)/2,h+.14,(b.z0+b.z1)/2,w>d?w*.96:.7,.24,w>d?.7:d*.96)
  for(let u=b.x0+3;u<b.x1-2;u+=5)for(let z of [b.z0-.05,b.z1+.05])box(fixed,0x3c464c,u,h*.36,z,2.1,h*.58,.08)
 }
 const vault=new T.CylinderGeometry(1,1,1,22,1,false,0,pi).rotateZ(pi/2)
 for(const [x0,z0,x1,z1,h] of map.domes){
  const x=(x0+x1)/2,z=(z0+z1)/2,q=[[x0,z0],[x1,z0],[x1,z1],[x0,z1],[x0,z0]]
  blocks.push({q,style:'white',h});outline(q,h)
  box(fixed,0xdcd8cd,x,1.6,z,x1-x0,3.2,z1-z0)
  mesh(fixed,vault,0xf1efe7,x,3.2,z,x1-x0,h-3.2,(z1-z0)/2)
 }
 for(const [x,z,w,l] of map.barrels){
  mesh(fixed,vault,0x5579c6,x,34.2,z,l,3.6,w/2).rotation.y=pi/2
  // glass stair cores in the recesses between the teaching blocks
  box(fixed,glass,x,17.1,z-13,8,34.2,3.4)
  for(let j=0;j<=10;j++)box(fixed,0xa59e96,x,j*3.42,z-13,8.2,.18,3.5)
  wall(x,z-13,8,3.4,35)
 }
 for(const [x,z,r] of map.waterTowers){
  for(let i=0;i<6;i++)cyl(fixed,0xc9bfae,x+r*.62*sin(i*pi/3),10,z+r*.62*cos(i*pi/3),.42,20)
  cyl(fixed,0xbdb3a3,x,10,z,1.3,20)
  cyl(fixed,0xd5ccbc,x,22.5,z,r,5.6);cyl(fixed,0xb0a695,x,25.6,z,r*1.05,.7);ball(fixed,0xc5bcad,x,25.8,z,r*1.8,3,r*1.8)
  wall(x,z,r*1.5,r*1.5,26)
 }
 // sewage treatment tanks beside the academic wedge
 for(const [x,z,r] of [[600,1409,12],[600,1387,8],[617,1387,8]]){
  cyl(fixed,0xa9a69c,x,.9,z,r,1.8);cyl(fixed,0x3b4a3f,x,1.83,z,r-.9,.06)
  wall(x,z,r*1.7,r*1.7,2)
 }
}

function hospital(){
 const g=group(fixed,991.5,0,643,pi)
 g.scale.x=.94
 const q=[[971,643],[1012,643],[1012,693],[971,693],[971,643]]
 outline(q,21)
 blocks.push({q,style:'grey',h:21})
 for(let s of [-1,1]){
  const x=s*12.6
  box(g,panels,x,10.5,-22,17.4,21,44)
  for(let k=0;k<10;k++)box(g,0x908e85,x,1+k*2.08,.006,17.38,.028,.036)
  for(let i=0;i<10;i++)for(let j=0;j<5;j++)box(g,glass,s*21.33,2.5+j*3.66,-3-i*4.29,.08,1.58,1.2)
 }
 box(g,glass,0,8.52,-5,8,17,1)
 for(let j=0;j<=4;j++)box(g,panels,0,j*4.22,-4.02,8,.72,2.7)
 box(g,0x272726,0,5.64,1.86,9.83,.3,7.9)
 box(g,glass,20,11,.05,2.75,20,.13)
 for(let j=0;j<20;j++)box(g,steel,0,22.18,11-j*1.33,8.45,.11,.09)
 for(let j=-4;j<=4;j++)box(g,steel,j,22.27,-2,.104,.18,26.22)
 for(let j of [-4,4])for(let k=0;k<2;k++)box(g,dark,j,21.04+k*1.07,-2,.14,.15,26.11)
 for(let j of [-4,4])for(let k=0;k<18;k++)rod(g,dark,[j,21,-15+k*1.42],[j,22,-14.29+k*1.42],.068)
 sign(g,'UNI HOSPITAL',-8.7,5.99,.082,7.94,2.14,'#6d131b')
 sign(g,'3',-9.4,20,.09,1.71,1.89,'#944954')
 for(let i=0;i<21;i++){
  box(g,0xc9bca1,-4.8-i*.65,.34+i*.04,4,.66,.65+i*.08,3)
  rod(g,steel,[-4.8-i*.65,.65+i*.08,5.48],[-4.8-i*.65,1.69+i*.08,5.48],.03)
 }
 rod(g,steel,[-4.8,1.69,5.48],[-17.8,3.29,5.48],.055)
 place('Uni Hospital','hospital',992,637,'Ambulance dispatch',pi)
}
function emblem(parent,x,y,z,r){
 const logo=painted(512,512,c=>{
  c.translate(256,256);c.fillStyle='#d6b877';c.beginPath();c.arc(0,0,255,0,pi*2);c.fill()
  c.fillStyle='#291a15';c.font='bold 21px Arial';c.textAlign='center'
  const s='LOVELY PROFESSIONAL UNIVERSITY'
  for(let i=0;i<s.length;i++){c.save();c.rotate((i-14.5)*.115);c.fillText(s[i],0,-222);c.restore()}
  c.beginPath();c.arc(0,0,210,0,pi*2);c.clip()
  for(let j=0;j<8;j++){const a=-1.69+j*.25;c.fillStyle=j%2?'#19171a':'#ad601e';c.beginPath();c.moveTo(-140,152);c.lineTo(-140+500*cos(a),152+500*sin(a));c.lineTo(-140+500*cos(a+.252),152+500*sin(a+.252));c.fill()}
 })
 cyl(parent,0x30291c,x,y,z,r,.29).rotation.x=pi/2
 const m=new T.MeshBasicMaterial({map:logo,alphaTest:.3})
 for(let s of [-1,1])plane(parent,m,x,y,z+s*.155,2*r,2*r,s<0?pi:0)
}
function gateway(){
 const g=group(fixed,960,0,505,pi)
 g.scale.set(.68,.81,.68)
 cyl(g,0x611b17,0,.54,0,7.32,1.05)
 cyl(g,cream,0,1.02,0,7.36,.094)
 cyl(g,0x69852b,0,1.38,0,7.26,.69)
 for(let i=0;i<72;i++)ball(g,0x72802c,6.75*sin(i*.087),1.51,6.75*cos(i*.087),1.12,.84,1.12)
 emblem(g,0,3.87,0,2.25)
 sign(g,'NAAC  A++',0,.57,7.35,2.51,.67,'#571d1e')
 wall(960,505,7.1,7.1,5)
 // palm avenue
 for(let i=0;i<13;i++)for(let s of [-1,1]){
  const x=960+s*15,z=408+14*i
  if(onRoad(x,z,.7))continue
  const h=7+rand()*2
  flora.add('palm',x,z,h/8.4)
  wall(x,z,.53,.53,8);trees.push([x,z])
  if(i<12&&!onRoad(x,z+7,1))box(fixed,0x65822a,x,.47,z+7,1.72,.95,12.3)
 }
 // striped kerb island between the two carriageways
 for(let z=524;z<584;z+=1.6)box(fixed,(z/1.6|0)%2?0x22242a:0xece9df,960.4,.17,z,1.5,.3,1.6)
 for(let z=528;z<582;z+=9)for(const d of [-1,0,1])flora.add('shrub',960.4,z+d*1.1,1.5,.2)
 wall(960.4,554,1.5,60,1.4)
 const gate=group(fixed,974,0,390,pi-.14)
 box(gate,concrete,0,6.84,0,56,1.64,20)
 for(let i=-3;i<=3;i++){
  const x=974-i*8
  if(onRoad(x,390,.8,true)||onRoad(x,385,.8,true)||onRoad(x,395,.8,true))continue
  box(gate,panels,i*8,3,1,.84,6.4,14);wall(x,390,.84,13,7)
 }
 sign(gate,'LOVELY PROFESSIONAL UNIVERSITY',0,6.8,10.02,33,1.45,'#bba58c','#442c20')
 // red logo tower and the two display tanks at the entrance
 box(fixed,0x9e2b25,996,13,381,4.2,26,4.2);box(fixed,cream,996,26.4,381,4.8,.8,4.8);wall(996,381,4.2,4.2,27)
 emblem(fixed,996,21,378.7,1.8)
 for(const [x,z,r] of [[950,372,.5],[1001,398,-2.4]]){
  const tank=group(fixed,x,0,z,r)
  box(tank,0x4b5532,0,1,0,3.2,1.1,5.6);box(tank,0x58633b,0,1.95,-.3,2.3,.85,2.5)
  rod(tank,0x3f482b,[0,2.05,.8],[0,2.5,4.9],.16)
  for(let s of [-1,1]){box(tank,0x2a2b25,s*1.78,.6,0,.55,1.05,6);for(let k=-2;k<=2;k++)cyl(tank,0x45473c,s*1.82,.55,k*1.2,.44,.6).rotation.z=pi/2}
  wall(x,z,4.6,5.6,2.6)
 }
 place('Main Gate','gate',962,383,'Scan your student ID',pi)
 turnstile(962,386,places.at(-1))
}

function stadium(){
 const g=group(fixed,472.5,0,1467,.012)
 const q=closed(osm.buildings[37297])
 shapes[37297]=q
 blocks.push({q,style:'solar',h:19})
 outline(q,19)
 box(g,brick2,0,5,0,117,10,84)
 box(g,0xcacbc9,0,13.22,0,117.5,6.5,84.42)
 for(let s of [-1,1]){
  box(g,0xecede9,0,17.35,s*21,118,1.06,42.6).rotation.x=s*.061
  for(let i=-5;i<=5;i++){
   box(g,0x9b9d9b,i*10,18.2,s*19,1.6,.46,1.6)
   box(g,0x2d3032,i*10,3.8,s*42.1,1.79,1.09,.13)
  }
  for(let j=-4;j<=4;j++){
   box(g,glass,s*58.6,4,j*9, .24,7.89,6.9)
   box(g,concrete,s*58.75,6,j*9+3.77,.71,12,.35)
  }
  for(let j=-36;j<=36;j+=9){
   const man=group(g,j,8.66,s*42.38)
   for(let k=-4;k<5;k++)box(man,0x629cbd,k, -2.5,0,.71,5+sin((j+k)*.26)*3,.18)
   const red=0x9c3233
   ball(man,red,0,2,.22,1.02)
   rod(man,red,[0,1.45,.22],[-.55,-1.5,.22],.54)
   for(let side of [-1,1]){
    rod(man,red,[0,1.02,.22],[side*2.5,2.2+sin(j*side)*2,.22],.28)
    rod(man,red,[-.53,-1.42,.22],[side*2,-4+sin(j*side),.22],.34)
   }
  }
 }
 // solar roof, row by row
 for(let x=-54;x<=54;x+=6.4)for(let z=-38;z<=38;z+=4.6){
  if(Math.abs(z)<2.5)continue
  box(g,0x2c3f5e,x,19.3-Math.abs(z)*.061,z,5.4,.1,3.2).rotation.x=Math.sign(z)*.061
 }
 sign(g,'INDOOR SPORTS COMPLEX',45,11.3,-42.44,22,2.5,'#5c3932','#fff',pi)
 for(let i=-50;i<=50;i+=5){
  box(g,steel,i,1.58,-50,.15,3.2,.15)
  box(g,0xdcded6,i,3.26,-50,5.05,.21,4.12)
 }
 place('Indoor Stadium','swim',515,1419,'Swim a 25 m length',pi)
 place('Gym','gym',538,1433,'Training challenge',pi/2)
}
// Open-sided steel pavilion with a solar roof south of Uni Mall
function unipolis(){
 const q=closed(osm.buildings[23431]),b=shape(q)
 blocks.push({q,style:'solar',h:13})
 slab(fixed,panels,q,.55,13)
 for(let x=736;x<=842;x+=17)for(let z=942;z<=1056;z+=19){
  if(!hit(b,x,z,0))continue
  box(fixed,steel,x,6.5,z,.55,13,.55);wall(x,z,.55,.55,13)
  for(let s of [-1,1])rod(fixed,steel,[x,10.6,z],[x+s*3.4,13,z],.11)
 }
 solar(q,13.4)
 sign(fixed,'BALDEV RAJ MITTAL UNIPOLIS',845.4,11.3,972,32,2.3,'#69423b','#fff',pi/2)
 place('Baldev Raj Mittal UniPolis','stage',853,972,'Open mic · Covered pavilion',pi/2)
}
function landmarks(){
 // rounded eastern end of the Uni Mall wedge
 const corner=group(fixed,868,0,906)
 for(let i=0;i<10;i++){
  cyl(corner,brick2,0,1.12+i*3.42,0,8,2.24)
  cyl(corner,glass,0,2.84+i*3.42,0,7.98,1.18)
 }
 for(let i=0;i<16;i++){
  const a=i*.18+.44
  box(corner,steel,8.03*sin(a),17,8.03*cos(a),.105,34,.11,a)
 }
 wall(868,906,13,13,34)
 // Admissions: the red stair between the towers of Block 31
 const stair=group(fixed,799,0,1254,pi)
 box(stair,panels,0,20,-4,12,18,3).rotation.x=-.25
 for(let j=0;j<34;j++)box(stair,j%6?0xb77964:0xe2bb9c,0,4.08-j*.12,j*.5,11,8.16-j*.24,.5)
 sign(stair,'ADMISSIONS',0,12.4,-.6,10,1.7,'#f2ece0','#7a2a22')
 sign(stair,'31',0,27,-.2,4,3,'#8f3a30')
 outline([[793,1238],[805,1238],[805,1278],[793,1278]],9)
 place('Admissions','office',799,1233,'Collect a campus pass',pi)
 for(let x=752;x<=780;x+=4){
  cyl(fixed,0xd8d8d8,x,4,1231,.09,8);box(fixed,[0xf29a20,0xffffff,0x2f8a3a,0x274496][x/4%4],x+.8,7.3,1231,1.5,.95,.05)
  wall(x,1231,.2,.2,8)
 }
 // Block 14 lettering
 const b=group(fixed,882,0,1021,pi)
 for(let i=-2;i<=2;i++){
  box(b,glass,i*3.15,14,.61,1.5,22,.21)
  for(let j=0;j<6;j++)box(b,0x84534a,i*3.15,4+j*3.52,.76,1.58,.35,.32)
 }
 box(b,0x8f1229,7.5,15,.84,1.86,20,.4)
 for(let [j,letter] of [...'BUSINESS'].entries())sign(b,letter,7.5,22-2*j,1.09,1.39,1.72,'#99182c')
 sign(b,'14',7.5,25,1.12,1.9,1.45,'#964038')
}

function nearestWall(key,near){
 const q=shapes[key]
 if(!q)throw Error('No building '+key)
 const b=shape(q)
 let best
 for(let i=1;i<q.length;i++){
  const [x,z]=q[i-1],[X,Z]=q[i],dx=X-x,dz=Z-z,L=Math.hypot(dx,dz)
  if(L<4)continue
  const keep=Math.min(.5,2.4/L),f=clamp(((near[0]-x)*dx+(near[1]-z)*dz)/(L*L),keep,1-keep)
  const px=x+f*dx,pz=z+f*dz,away=Math.hypot(near[0]-px,near[1]-pz)
  if(best&&away>=best.away)continue
  let nx=dz/L,nz=-dx/L
  if(hit(b,px+nx*.6,pz+nz*.6,0)){nx=-nx;nz=-nz}
  best={x:px,z:pz,nx,nz,away,dir:Math.atan2(nx,nz),top:blocks.find(v=>v.q===q)?.h||12}
 }
 return best
}
// A door belongs to a real wall: the player arrives in front of it, facing in
function door(name,type,key,near,info){
 const w=nearestWall(key,near),g=group(fixed,w.x+w.nx*.3,0,w.z+w.nz*.3,w.dir)
 box(g,glass,0,1.73,.3,4.15,3.46,.3)
 for(let j of [-2,0,2])box(g,steel,j,1.67,.49,.086,3.36,.072)
 soft(g,dark,0,3.6,1.1,5.9,.26,2.42)
 box(g,dark,0,4.17,2.04,5.75,1.08,.21)
 for(const s of [-1,1]){
  rod(g,steel,[s*2.48,5.52,.48],[s*2.48,3.72,2.14],.036)
  cyl(g,steel,s*.14,1.42,.62,.034,.72)
 }
 for(let i=-1;i<=1;i+=2)cyl(g,lamp,i*1.6,3.46,1.86,.11,.046).castShadow=false
 sign(g,name.toUpperCase(),0,4.2,2.16,5.6,.92,'#813833')
 floor(g,stone,0,.085,2.4,6,4.4)
 const p=place(name,type,w.x+w.nx*4.9,w.z+w.nz*4.9,info,w.dir)
 if(name.startsWith('Block ')&&w.top>12){
  const number=name.split(' ')[1]
  sign(g,number,0,Math.min(w.top-3,15),.85,4.6,3.6,'#efe6d4','#7a2a22')
 }
 if(type==='hostel')turnstile(p.x-2.2*sin(w.dir),p.z-2.2*cos(w.dir),p,w.dir)
}
function boards(){
 for(const [text,x,z,key] of map.boards){
  const w=nearestWall(key,[x,z]),width=Math.min(24,text.length*.85)
  const y=Math.max(4.6,Math.min(w.top-1.6,11))
  sign(fixed,text,w.x+w.nx*.95,y,w.z+w.nz*.95,width,1.9,'#6d2b2a','#fff',w.dir)
 }
}

function court(name,cx,cz){
 const g=group(fixed,cx,.05,cz),W=15,L=28
 floor(g,0xc9b899,0,0,0,21,33);floor(g,0x3f7d86,0,.004,0,W,L)
 const line=(x,z,w,l)=>box(g,cream,x,.02,z,w,.015,l)
 line(0,0,W,.085)
 for(let s of [-1,1]){
  line(s*W/2,0,.085,L);line(0,s*L/2,W,.085)
  const end=s*L/2
  floor(g,0xd9a53f,0,.008,end-s*2.9,4.9,5.8)
  for(let side of [-1,1])line(side*2.45,end-s*2.9,.08,5.8)
  line(0,end-s*5.8,4.92,.09)
  ring(g,cream,0,.027,end-s*5.8,1.8,.036).rotation.x=pi/2
  box(g,steel,0,1.79,end+s*.79,.16,3.58,.16)
  box(g,steel,0,3.34,end,.13,.13,2.35)
  box(g,cream,0,3.48,end-s*1.2,1.82,1.07,.09)
  ring(g,0xe85113,0,3.05,end-s*1.5,.237,.032).rotation.x=pi/2
 }
 ring(g,cream,0,.025,0,1.8,.039).rotation.x=pi/2
 place(name,'hoops',cx,cz,'Free throw challenge',0)
}
function volleyball([x,z]){
 const g=group(fixed,x,.05,z),line=(x,z,w,l)=>box(g,cream,x,.02,z,w,.015,l)
 for(let s of [-1,1]){line(s*4.5,0,.09,18);line(0,s*9,9,.09);cyl(g,dark,s*5,1.25,0,.06,2.5)}
 for(let k=0;k<9;k++)box(g,k?dark:cream,0,2.43-k*.105,0,9.9,.027,.027)
}
function car(x,z,color,r=0){
 const g=group(fixed,x,0,z,r)
 if(!carPaints.has(color)){const m=new T.MeshPhysicalMaterial({color,roughness:.28,metalness:.42,clearcoat:1,clearcoatRoughness:.045,envMapIntensity:1.7});m.userData.look='carpaint';carPaints.set(color,m)}
 const paint=carPaints.get(color)
 soft(g,paint,0,.68,0,4.12,.74,1.88)
 soft(g,carGlass,-.19,1.2,0,2.5,.6,1.72)
 soft(g,paint,-.25,1.5,0,1.9,.16,1.74)
 for(let s of [-1,1]){
  box(g,0xe8e4d8,2.06,.74,s*.62,.05,.14,.36)
  box(g,0xa3221c,-2.06,.76,s*.62,.05,.14,.36)
  for(let t of [-1,1]){
   cyl(g,0x17181a,s*1.32,.34,t*.86,.34,.25).rotation.x=pi/2
   cyl(g,0x9aa0a4,s*1.32,.34,t*.995,.19,.02).rotation.x=pi/2
  }
 }
}
function parking(){
 for(const a of areas.filter(a=>a.kind==='parking')){
  for(let x=a.x0+4;x<a.x1-3;x+=9.5)for(let z=a.z0+3;z<a.z1-2;z+=3.3){
   if(!hit(a,x-2.4,z,0)||!hit(a,x+2.4,z,0)||onRoad(x,z,3))continue
   box(fixed,0xede6d1,x,.07,z-1.63,5.3,.012,.085)
   if(rand()>.34||!free(x,z,2.5))continue
   car(x,z,[0xbfc0b9,0xf6f5ed,0xaaa59b,0x474c56,0x954033,0xf6f5ed][Math.floor(rand()*6)])
   wall(x,z,4.14,1.96,1.56)
  }
 }
 // university buses
 const busPaint=new T.MeshPhysicalMaterial({color:0xe0ab1e,roughness:.3,metalness:.25,clearcoat:1,clearcoatRoughness:.05,envMapIntensity:1.65});busPaint.userData.look='carpaint'
 const bus=(x,z,r=0)=>{
  const g=group(fixed,x,0,z,r)
  soft(g,busPaint,0,1.7,0,9.4,2.4,2.5);box(g,carGlass,0,2.25,0,9.45,.85,2.52);box(g,0xf2d266,0,2.97,0,9.2,.16,2.4)
  for(let s of [-1,1])for(let t of [-1,1])cyl(g,dark,s*3.2,.48,t*1.2,.48,.34).rotation.x=pi/2
  const C=Math.abs(cos(r)),S=Math.abs(sin(r))
  wall(x,z,C*9.4+S*2.5,S*9.4+C*2.5,3.2)
 }
 for(let k=0;k<3;k++)bus(899,1213+k*4.2)
 for(const [x,z,r] of [[288,915,-.4],[312,920,-.55],[309,934,-.95],[336,928,.25],[352,961,.05],[314,1001,.3]])bus(x,z,r)
}
function features(){
 const prism=new T.CylinderGeometry(1,1,1,3),cone=new T.ConeGeometry(1,1,24)
 // plaza: rows of triangular planters, the Robo Park mech statue and its banners
 for(let row=0;row<4;row++)for(let i=0;i<12;i++){
  const x=559+i*19.6+(row%2)*5,z=1151+row*18
  if(x>786||Math.hypot(x-647,z-1176)<13||(Math.abs(x-647)<7&&z>1176&&z<1204)||Math.abs(x-626)<5&&row<3||Math.abs(x-668)<5&&row<3||onRoad(x,z,4))continue
  const turn=(i+row)%2?pi:0
  mesh(fixed,prism,0xbdb6a8,x,.2,z,3.4,.4,3.4).rotation.y=turn
  mesh(fixed,prism,0x5f7f38,x,.44,z,2.7,.16,2.7).rotation.y=turn
  wall(x,z,3.6,3.6,.55)
 }
 // Iconic LPU Robo Park mech statue: arched cockpit drum, ribbed pelvis, black fender knee shields,
 // hip gantry truss, wide metallic yellow shins, and twin X-angled shoulder wing pods.
 const robot=group(fixed,647,0,1176)
 const paintLook=(hex,roughness=.32,metalness=.26)=>{const m=mat(hex,{roughness,metalness});m.userData.look='carpaint';return m}
 const metalLook=(hex,roughness=.34,metalness=.52)=>{const m=mat(hex,{roughness,metalness});m.userData.look='metal';return m}
 const yellowMat=paintLook(0xe8b720,.30,.22)
 const yellowDeep=paintLook(0xc79413,.34,.24)
 const armorDark=metalLook(0x1b1e23,.28,.58)
 const visorDark=metalLook(0x13161b,.16,.72)
 const wingSilver=paintLook(0xcfd5dc,.24,.56)
 const hubAmber=paintLook(0xd6771c,.24,.55)
 const trimOrange=paintLook(0xd46a1c,.30,.36)
 const trussMat=metalLook(0x22252b,.42,.78)
 // Base plinth and terracotta potted shrub border
 box(robot,0x8f8c85,0,.26,0,9.8,.52,5.4)
 box(robot,0x5c5b57,0,.55,0,9.2,.08,4.8)
 const potSpots=[
  ...Array.from({length:11},(_,k)=>[-4.5+k*.9,2.85]),
  [-4.9,1.8],[-4.9,.7],[-4.9,-.4],[4.9,1.8],[4.9,.7],[4.9,-.4],
 ]
 potSpots.forEach(([px,pz],k)=>{
  mesh(fixed,pots,0xab5432,647+px,.31,1176+pz,1.45,1.45,1.45)
  cyl(fixed,0xcd8053,647+px,.62,1176+pz,.37,.08)
  flora.add('shrub',647+px,1176+pz,.92+(k%3)*.12,.64,1.25)
 })
 // Articulated wide-stance towering mech legs (+3.2 m taller for real Robo Park proportions)
 const lift=3.2
 const fenderGeo=new T.CylinderGeometry(1.06,1.06,1.42,18)
 const fenderStripe=new T.CylinderGeometry(1.078,1.078,.09,18)
 for(const s of [-1,1]){
  const leg=group(robot,s*2.72,0,0)
  // Heavy armored foot
  const foot=group(leg,s*.06,.56,.10,s*.14)
  box(foot,armorDark,0,.17,.26,1.82,.34,2.82)
  soft(foot,yellowMat,0,.50,.08,1.64,.60,2.18)
  box(foot,yellowDeep,0,.32,1.12,1.48,.38,.82).rotation.x=.38
  box(foot,armorDark,0,.44,.98,.52,.42,1.02).rotation.x=.30
  for(const a of [-1,1])cyl(foot,armorDark,a*.84,.74,-.10,.36,.24).rotation.z=pi/2
  // Much taller lower shin: yellow outer fairings framing a black center trough & yellow pinstripe
  const shin=group(leg,0,1.26,-.08);shin.rotation.z=s*.025
  box(shin,yellowMat,0,2.98,-.14,1.52,5.96,1.62)
  for(const a of [-1,1]){
   const cheek=box(shin,yellowMat,a*.60,3.02,.52,.40,5.68,.64);cheek.rotation.y=a*.22
  }
  box(shin,armorDark,0,3.06,.66,.96,5.42,.26)
  box(shin,yellowMat,0,3.02,.81,.18,5.08,.07)
  box(shin,armorDark,0,2.98,-.86,1.06,5.58,.42)
  rod(shin,trussMat,[s*.50,.36,-1.04],[s*.50,5.88,-.72],.085)
  rod(shin,trussMat,[-s*.50,.36,-1.04],[-s*.50,5.88,-.72],.085)
  // Knee pivot joint & larger curved black wheel-fender thigh shield with amber stripe
  cyl(leg,armorDark,0,4.28+lift,-.06,.62,1.62).rotation.z=pi/2
  mesh(leg,fenderGeo,armorDark,0,4.82+lift,.42).rotation.z=pi/2
  mesh(leg,fenderStripe,trimOrange,0,4.82+lift,.42).rotation.z=pi/2
  box(leg,armorDark,0,4.68+lift,-.08,1.22,1.08,1.02)
  // Angled yellow upper thigh reaching inward to hip truss
  const thigh=box(leg,yellowMat,-s*.54,5.38+lift,-.06,1.26,1.86,1.32);thigh.rotation.z=s*.66
  box(leg,yellowDeep,-s*1.00,5.88+lift,-.06,1.06,1.02,1.42)
  cyl(leg,armorDark,-s*1.08,5.76+lift,-.06,.54,1.26).rotation.z=pi/2
 }
 const upper=group(robot,0,lift,0)
 // Horizontal ribbed pelvis drum with 3 crisp black vertical racing stripes
 const pelvisGeo=new T.CylinderGeometry(1.10,1.10,2.52,22)
 const pelvisStripe=new T.CylinderGeometry(1.125,1.125,.14,22)
 mesh(upper,pelvisGeo,yellowMat,0,5.78,-.04).rotation.z=pi/2
 for(const x of [-.66,0,.66])mesh(upper,pelvisStripe,armorDark,x,5.78,-.04).rotation.z=pi/2
 box(upper,armorDark,0,6.42,-.10,2.15,.52,1.48)
 // Exposed black steel hip gantry truss spanning between both thighs
 for(const y of [5.86,6.36]){
  box(upper,trussMat,0,y,-.44,5.75,.09,.09)
  box(upper,trussMat,0,y,-.08,5.75,.09,.09)
 }
 for(let i=0;i<=8;i++){
  const x=-2.78+i*.695
  box(upper,trussMat,x,6.11,-.44,.08,.56,.08)
  box(upper,trussMat,x,6.11,-.08,.08,.56,.08)
  rod(upper,trussMat,[x,6.11,-.44],[x,6.11,-.08],.04)
  if(i<8){
   const nx=x+.695
   rod(upper,trussMat,[x,5.86,-.44],[nx,6.36,-.44],.038)
   rod(upper,trussMat,[x,6.36,-.08],[nx,5.86,-.08],.038)
  }
 }
 // Iconic rounded cylindrical cockpit torso + protruding visor snout & twin chin vents
 const shellGeo=new T.CylinderGeometry(1.88,1.88,2.65,26)
 mesh(upper,shellGeo,yellowMat,0,8.12,-.16).rotation.x=pi/2
 mesh(upper,new T.TorusGeometry(1.90,.09,8,28),armorDark,0,8.12,1.16)
 mesh(upper,new T.TorusGeometry(1.90,.08,8,28),armorDark,0,8.12,-1.48)
 // Upper protective sun hood arch across the top front lip of the cockpit drum
 mesh(upper,new T.TorusGeometry(1.94,.12,8,26,pi),yellowDeep,0,8.14,1.18)
 mesh(upper,new T.TorusGeometry(2.04,.055,6,26,pi*.86),armorDark,0,8.14,1.22).rotation.z=pi*.07
 // Tapered forward visor housing, recessed dark screen & twin chin vents
 const snout=box(upper,yellowMat,0,8.14,1.50,1.96,1.74,1.34);snout.rotation.x=.08
 box(upper,yellowDeep,0,9.02,1.46,1.82,.26,1.18).rotation.x=.14
 box(upper,visorDark,0,8.24,2.18,1.36,1.24,.10).rotation.x=.08
 for(const s of [-1,1]){
  box(upper,armorDark,s*.72,8.24,2.18,.08,1.32,.14).rotation.x=.08
  const cheek=box(upper,yellowDeep,s*1.26,7.94,1.20,.64,1.36,1.32);cheek.rotation.y=s*.28
 }
 const chin=box(upper,yellowDeep,0,7.06,1.16,2.24,.78,1.62);chin.rotation.x=-.20
 for(const s of [-1,1])box(upper,armorDark,s*.44,7.08,1.86,.72,.46,.24).rotation.x=-.14
 box(upper,yellowDeep,0,6.68,.32,1.85,.62,1.52)
 // Twin swept X-angled shoulder wing/jet pods with brushed silver plates & amber hub caps
 for(const s of [-1,1]){
  rod(upper,trussMat,[s*1.72,8.65,-.32],[s*3.38,8.78,.05],.085)
  rod(upper,trussMat,[s*1.82,7.92,.12],[s*3.38,8.60,.15],.08)
  rod(upper,trussMat,[s*1.62,7.55,-.72],[s*3.52,8.25,-.28],.065)
  rod(upper,trussMat,[s*1.58,9.28,-.22],[s*3.18,9.32,-.08],.06)
  const wing=group(upper,s*3.58,8.68,.20)
  // Primary swept outer wing fin with brushed-silver front armor plate
  const mainFin=group(wing,s*1.28,.44,-.10);mainFin.rotation.z=s*.34
  box(mainFin,yellowMat,0,0,0,3.05,.82,1.06)
  box(mainFin,wingSilver,0,0,.55,2.76,.60,.08)
  box(mainFin,armorDark,0,.35,.54,2.86,.08,.12)
  box(mainFin,armorDark,0,-.35,.54,2.86,.08,.12)
  // Secondary upper rear thruster fin
  const rearFin=box(wing,yellowDeep,s*1.04,1.02,-.76,2.38,.56,.62);rearFin.rotation.z=s*.24
  // Underside dark angled intake scoop
  const scoop=box(wing,armorDark,s*.90,-.36,-.14,1.62,.62,1.24);scoop.rotation.z=s*.34
  box(wing,yellowDeep,s*1.52,-.12,-.14,.18,.68,1.28).rotation.z=s*.34
  // Signature front diagonal X-blade (black armor framed in yellow)
  const blade=group(wing,0,-.06,.66);blade.rotation.z=s*.46
  box(blade,yellowMat,0,0,0,.98,3.72,.34)
  box(blade,armorDark,0,0,.18,.78,3.44,.06)
  box(blade,wingSilver,0,1.26,.22,.56,.42,.04)
  box(blade,wingSilver,0,-1.24,.22,.56,.42,.04)
  // Circular metallic amber shoulder hub cap at the pivot
  cyl(wing,armorDark,0,.14,.86,.38,.18).rotation.x=pi/2
  ball(wing,hubAmber,0,.14,.94,.52,.52,.28)
 }
 wall(647,1176,10.0,6.2,16)
 for(const x of [626,668]){
  for(let k=0;k<11;k++)box(fixed,[0xc9433b,0x2f68a8,0xe0a52c,0x4f8c4a][(k+x)%4],x,.075,1166+k*2,3,.012,1.8)
 }
 // Smt. Mittal's samadhi in its oval garden
 box(fixed,0x9d4a3c,801,.2,1180,9,.4,9);box(fixed,0x1f2126,801,.75,1180,4.2,.7,2.4);box(fixed,0xcfae58,801,1.14,1180,3.2,.08,1.8)
 for(let s of [-1,1])for(let t of [-1,1]){cyl(fixed,cream,801+s*3.6,1.9,1180+t*3.6,.22,3.4);wall(801+s*3.6,1180+t*3.6,.45,.45,4)}
 mesh(fixed,cone,0x8c3a32,801,4.7,1180,6,2.2,6).rotation.y=pi/4
 wall(801,1180,4.2,2.4,1.3)
 ring(fixed,0xbdb6a8,801,.12,1215,7.6,.22).rotation.x=pi/2
 cyl(fixed,0xd9d2c3,801,1.3,1215,.35,2.6);ball(fixed,0xcfae58,801,2.8,1215,.8);wall(801,1215,.8,.8,3)
 // monument in the oval garden by the gate, flag in Baldev Raj Mittal Park
 box(fixed,0x8f3228,995,.18,488,16,.36,16);box(fixed,0x29282c,995,.5,488,8,.3,8)
 box(fixed,cream,995,2.4,488,1.6,3.6,1.6);ball(fixed,0xcfae58,995,4.7,488,1.5);wall(995,488,2,2,6)
 box(fixed,0x8f3228,995,.12,500,2.4,.1,8)
 cyl(fixed,cream,989,.35,597,4.2,.7);cyl(fixed,0xd8d8d8,989,10,597,.16,19)
 for(const [c,y] of [[0xf28c28,19.2],[0xf7f7f2,18.4],[0x2f8a3a,17.6]])box(fixed,c,991,y,597,3.8,.8,.05)
 wall(989,597,3,3,3)
 // clipped hedge court and fountain before Uni Hospital
 for(let i=0;i<5;i++)for(let j=0;j<3;j++){
  const x=976+i*7,z=617+j*6.4
  if(i===2&&j===1)continue
  box(fixed,0xd8d0bf,x,.16,z,3.2,.3,3.2);ball(fixed,0x436a2b,x,1,z,2.4,1.7,2.4);wall(x,z,2.4,2.4,1.8)
 }
 ring(fixed,0x2a2b30,990,.45,623.4,2.3,.4).rotation.x=pi/2;cyl(fixed,0x45706f,990,.28,623.4,2.1,.4);wall(990,623.4,5,5,.8)
 // helipads
 for(const [x,z] of [[620,1080],[1351,965.5]]){
  ring(fixed,cream,x,.08,z,9,.24).rotation.x=pi/2
  for(let s of [-1,1])box(fixed,cream,x+s*3.4,.08,z,1.3,.014,10)
  box(fixed,cream,x,.08,z,6,.014,1.3)
 }
 // cricket square and the ring of spectator tents
 floor(fixed,0xbfa57a,357,.07,1837,3.4,22)
 for(let s of [-1,1])for(let k=-1;k<=1;k++)cyl(fixed,cream,357+k*.14,.42,1837+s*10,.04,.8)
 for(const [from,to] of [[-6,38],[79,147],[181,197],[214,250],[279,333]])for(let d=from;d<=to;d+=6.4){
  const a=d*pi/180,x=357+86*sin(a),z=1837-86*cos(a),g=group(fixed,x,0,z,-a)
  box(g,0xf2efe4,0,3.1,0,8.6,.2,6.4).rotation.x=.08
  for(let s of [-1,1]){cyl(g,steel,s*3.9,1.55,-2.8,.09,3.1);cyl(g,steel,s*3.9,1.3,2.8,.09,2.6)}
 }
 // practice nets
 for(let k=0;k<5;k++){box(fixed,0x55705c,418+k*5,.09,1959,3.8,.02,22);for(let s of [-1,1])cyl(fixed,steel,416+k*5,1.6,1959+s*11,.07,3.2)}
}
// Trees stand where the imagery shows rows and plantations
function planting(){
 const clear=(x,z,m)=>!onRoad(x,z,m)&&free(x,z,1.1)&&!places.some(p=>Math.hypot(p.x-x,p.z-z)<7)&&!areas.some(a=>a.kind==='parking'&&hit(a,x,z,0))
 for(const [spacing,...q] of map.rows){
  for(let i=1;i<q.length;i++){
   const [a,b]=q[i-1],[c,d]=q[i],l=Math.hypot(c-a,d-b)
   for(let u=0;u<l;u+=spacing){
    const x=a+(c-a)*u/l,z=b+(d-b)*u/l
    if(clear(x,z,.7))tree(x,z,.74+rand()*.34,false)
   }
  }
 }
 for(const [spacing,q] of map.woods){
  const b=shape(q)
  for(let x=b.x0+spacing/2;x<b.x1;x+=spacing)for(let z=b.z0+spacing/2;z<b.z1;z+=spacing){
   const X=x+(rand()-.5)*spacing*.55,Z=z+(rand()-.5)*spacing*.55
   if(hit(b,X,Z,0)&&clear(X,Z,1.6))slim(X,Z)
  }
 }
 const bush=(x,z,s)=>{rand();flora.add('shrub',x,z,s*1.05)}
 for(const a of areas.filter(a=>a.kind==='orchard'))for(let x=a.x0+4;x<a.x1;x+=8)for(let z=a.z0+4;z<a.z1;z+=8)if(hit(a,x,z,0)&&clear(x,z,1))bush(x,z,2+rand())
 // small shrubs soften the large lawns' edges
 for(const a of areas.filter(a=>a.kind==='lawn'&&a.x1-a.x0>12)){
  for(let x=a.x0+1.5;x<a.x1;x+=6){for(const z of [a.z0+1,a.z1-1])if(hit(a,x,z,0)&&clear(x,z,.5))bush(x,z,.9)}
 }
 // street lamps on the avenues
 for(const id of [18460,30242,24623,54489,50022]){
  const q=osm.roads[id],w=map.roads.find(r=>r[0]===id)[1]
  let carry=12
  for(let i=1;i<q.length;i++){
   const [a,b]=q[i-1],[c,d]=q[i],l=Math.hypot(c-a,d-b),r=Math.atan2(c-a,d-b)
   let u=carry
   for(;u<l;u+=34){
    const x=a+(c-a)*u/l-cos(r)*(w/2+1.1),z=b+(d-b)*u/l+sin(r)*(w/2+1.1)
    if(clear(x,z,.3))pole(x,z,r)
   }
   carry=u-l
  }
 }
}

// colours that are clipped hedges and planting, village windows, stone terraces/slabs, solar glass, or steelwork
const greens=new Set([0x72802c,0x69852b,0x65822a,0x436a2b,0x5f7f38,0x55705c])
const stones=new Set([0xb48875,0xe5c8b5,0x976d5b,0xbc9580,0xbcb19f,0xdcc2a4,0xc9bca1,0xd1b393,0xd8cdbb,0xab9b84])
const dress=dresser(m=>{
 const c=m.color.getHex()
 return greens.has(c)?'leafy':c===0x2f3b40?'window':c===0x2c3f5e?'solar':stones.has(c)?'tile':c===dark||c===steel?'metal':m.map?'hard':'plaster'
})

export const mapArt={ground:[],roads:lines,blocks,water:map.water,labels:map.labels,colors:kinds}
export function makeCampus(){
 prepare()
 foliage()
 brick2=masonry(surface('#965947',32,10,26),0x9d5d4a,'brick')
 stone=tex('grey_tiles',8,8,0xffefce)
 panels=masonry(surface('#999b96',256,64,43),0x9fa19b,'panel')
 plant=new T.ConeGeometry(1,1,4)
 pots=new T.CylinderGeometry(.25,.16,.43,12)
 ground()
 mapArt.ground=areas
 network()
 theatre()
 hospital();gateway();stadium()
 for(const [n,style,...ids] of map.buildings)for(const id of ids){
  if(!osm.buildings[id])throw Error('No outline for building '+id)
  structure(id,n,style,osm.buildings[id])
 }
 for(const [key,n,style,q] of map.extra)structure(key,n,style,q)
 for(const q of map.houses)structure('house',2,'village',q)
 sheds()
 unipolis()
 landmarks()
 for(const d of map.doors)door(...d)
 boards()
 for(const v of map.hoops)court(...v)
 map.volleyball.forEach(volleyball)
 parking()
 features()
 planting()
 dress(fixed)
 if(renderer)mergeWorld(fixed,140)
 else batch(fixed,112,true)
 for(const o of fixed.children){if(!o.boundingSphere)o.computeBoundingSphere?.()}
 flora.build()
 index()
}
