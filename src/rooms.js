import {T,pi,scene,group,painted,plane,box,soft,cyl,ball,mat,tex,floor,sign,ring,batch,rod,lamp} from './engine'
import {student} from './models'
import {finish} from './materials'
export const room=group(scene),ballGame=group(room)
const permanent=group(room)
const navy=0x172b37,wood=0x8d4c27,white=0xf2ebe0,orange=0xf97616
export const obstacles=[]
export let bounds,spawn,target,water
export const hoop=new T.Vector3(0,3.05,-9)
export const ballMesh=ball(ballGame,0xeb6521,0,1.67,0,.25)
for(let a of [0,pi/2,pi*.25])ring(ballMesh,navy,0,0,0,.499,.018).rotation.y=a
room.visible=false
function furniture(c,x,y,z,w,h,d){
 const o=box(permanent,c,x,y,z,w,h,d)
 obstacles.push({x,z,w:w/2,d:d/2,h:h+y})
 return o
}
export function canWalk(x,z){
 return Math.abs(x)<bounds.x-.4&&Math.abs(z)<bounds.z-.4&&!obstacles.some(b=>Math.abs(x-b.x)<b.w+.33&&Math.abs(z-b.z)<b.d+.33)
}

const poolTime={value:0}
function poolWaterMaterial(){
 const m=new T.MeshPhysicalMaterial({color:0x0c96b8,transparent:true,opacity:.68,roughness:.05,metalness:0,clearcoat:.9,clearcoatRoughness:.04,envMapIntensity:1.55})
 m.userData.water=true
 m.onBeforeCompile=shader=>{
  shader.uniforms.uPoolTime=poolTime
  shader.vertexShader='varying vec3 vPoolW;\n'+shader.vertexShader.replace('#include <project_vertex>','#include <project_vertex>\n vPoolW=(modelMatrix*vec4(transformed,1.)).xyz;')
  shader.fragmentShader=`uniform float uPoolTime;varying vec3 vPoolW;
   float caustic(vec2 p,float t){
    vec2 a=p*1.45+vec2(t*.28,-t*.19),b=p*1.9-vec2(t*.22,t*.31);
    float w=abs(sin(a.x+sin(a.y*1.3+t))+cos(a.y+cos(a.x*1.2-t)));
    float w2=abs(sin(b.x*1.1-cos(b.y+t*.9))+cos(b.y*1.2+sin(b.x-t*.8)));
    return pow(clamp(1.-min(w,w2)*.48,0.,1.),3.6);
   }\n`+shader.fragmentShader.replace('#include <opaque_fragment>',`
    float ndv=clamp(dot(normal,normalize(vViewPosition)),0.,1.);
    float c1=caustic(vPoolW.xz*.55,uPoolTime);
    float c2=caustic(vPoolW.xz*.82+vec2(3.1,1.7),-uPoolTime*.78);
    float web=clamp(c1*.68+c2*.52,0.,1.);
    // Crisp cyan-turquoise Beer-Lambert absorption + shimmering overhead light caustics
    vec3 deep=vec3(.025,.28,.44);
    vec3 shallow=vec3(.12,.68,.82);
    vec3 body=mix(deep,shallow,ndv*.55+.2)+vec3(.65,.95,1.)*web*.62;
    float fres=.04+.92*pow(1.-ndv,3.8);
    outgoingLight=mix(body,outgoingLight*1.25+vec3(.22,.32,.36),fres*.68);
    #include <opaque_fragment>`)
 }
 m.customProgramCacheKey=()=>'pool-water-v2'
 return m
}

function tileFloor(base,grout,rough=.18){
 const map=painted(512,512,(g,w,h)=>{
  g.fillStyle=base;g.fillRect(0,0,w,h)
  for(let y=0;y<h;y+=64)for(let x=0;x<w;x+=64){
   const shade=Math.round((Math.random()-.5)*14)
   g.fillStyle=shade>0?'rgba(255,250,240,'+(shade/220)+')':'rgba(30,28,25,'+(-shade/220)+')'
   g.fillRect(x+2,y+2,60,60)
  }
  g.fillStyle=grout
  for(let i=0;i<w;i+=64){g.fillRect(i,0,2,h);g.fillRect(0,i,w,2)}
 })
 map.repeat.set(4,6)
 return new T.MeshStandardMaterial({map,roughness:rough,envMapIntensity:rough<.25?1.35:.65})
}

export function enterRoom(p){
 for(let obj of permanent.children)if(obj.isInstancedMesh)obj.dispose()
 permanent.clear()
 obstacles.length=0
 room.visible=true
 const g=permanent,t=p.type,pool=t==='swim',court=t==='hoops',mall=t==='mall'
 ballGame.visible=court
 const w=pool?13:court||mall?10:8,d=pool?17:mall?16:court?12:10,h=pool?13:mall?20:court?11:5
 bounds={x:w,z:d};spawn=d-4.43;target={x:0,z:-d+4.5}
 const baseFloor=court?tileFloor('#d89c5e','#8f5e34',.38):tileFloor('#ddd6ca','#a8a094',.45)
 floor(g,baseFloor,0,0,0,2*w,2*d)
 for(let side of [-1,1]){
  box(g,white,side*w,h/2,0,.22,h,2*d)
  box(g,white,0,h/2,side*d,2*w,h,.22)
  box(g,navy,0,.58,side*(d-.13),2*w,1.16,.08)
  if(!pool&&!mall)for(let j=-d+2;j<d;j+=4){
   box(g,mat(0x88b4c8,{roughness:.06,metalness:.1,envMapIntensity:1.4}),side*(w-.15),h*.63,j,.08,h*.47,3.26)
   box(g,navy,side*(w-.24),h*.63,j,.075,h*.47,.059)
   box(g,white,side*(w-.37),h*.394,j,.45,.129,3.51)
  }
 }
 for(let z=-d+1;z<d;z+=3){
  if(t!=='class')box(g,navy,0,h-.17,z,w*2,.27,.134)
  for(let i of [-1,1])box(g,lamp,w*i*.46,h-.34,z,t==='class'?1.19:w*.67,.08,t==='class'?.89:.19)
 }
 box(g,mall?lamp:t==='class'?0xf2eee3:0xa9b8bd,0,h,0,w*2,.1,d*2).castShadow=false
 box(g,navy,0,1.34,d-.17,2.27,2.7,.09)
 sign(g,'EXIT',0,2.96,d-.25,1.4,.43,'#15704e','#ffffff',pi)
 if(!mall&&!pool&&t!=='class')sign(g,p.name.toUpperCase(),0,h-.92,-d+.2,8,1.04)
 if(pool){
  const deck=tileFloor('#d8b85c','#9a7f38',.68);deck.map.repeat.set(7,9)
  floor(g,deck,0,.022,0,26,34)
  for(let i of [-1,1]){
   box(g,0x1f59ac,i*9.62,.048,0,.82,.047,31)
   box(g,0x1f59ac,0,.048,i*14.37,26,.047,.79)
   box(g,0x5ab8c6,i*12.78,.94,0,.26,1.86,34)
   box(g,0x5ab8c6,0,.94,i*16.82,26,1.86,.24)
   for(let j=0;j<10;j++){
    box(g,0x708280,0,3.38+j,i*16.86,26,.061,.21)
    box(g,0x708280,i*12.78,3.38+j,0,.19,.061,34)
   }
   for(let j=-3;j<=3;j++){
    box(g,0x596365,i*12.62,7.9,j*5,.15,10,.26)
    box(g,0x596365,j*4,7.9,i*16.66,.15,10,.26)
    ball(g,lamp,i*12.35,11.76,j*5,.28)
   }
  }
  for(let k=-8;k<=8;k++)box(g,0x6a7877,k*1.53,12.84,0,.19,.23,34)
  // Tiled underwater pool bottom with visible dark-blue lane lines under caustic water
  const poolTiles=tileFloor('#1a98bc','#0e6b8a',.28);poolTiles.map.repeat.set(8,12)
  box(g,poolTiles,0,.015,0,16,.018,25)
  for(let j=-3;j<=3;j++)box(g,0x0b3962,j*2+1,.026,0,.22,.008,22.2)
  water=poolWaterMaterial()
  const surface=new T.PlaneGeometry(16,25,60,80)
  const o=new T.Mesh(surface,water);o.rotation.x=-pi/2;o.position.y=.084;o.renderOrder=2
  room.add(o);water.surface=o
  for(let j=-4;j<=4;j++){
   box(g,0xe2e3db,j*2,.101,0,.064,.068,25)
   for(let k=-12;k<=12;k++)box(g,Math.abs(k)>9?0xf24721:0xffcc35,j*2,.115,k,.106,.075,.56)
  }
  for(let side of [-1,1]){
   box(g,0xdec268,side*9,.04,0,1.9,.06,26)
   for(let j=-3;j<=3;j++)box(g,navy,j*2+1,.06,side*12.8,.59,.12,.6)
  }
 }else if(court){
  box(g,white,0,3.55,-9.67,1.9,1.19,.14)
  box(g,navy,0,3.44,-9.56,.63,.527,.038)
  box(g,white,0,3.44,-9.51,.53,.429,.038)
  ring(g,orange,0,hoop.y,hoop.z,.31,.032).rotation.x=pi/2
  for(let i=0;i<12;i++){
   const a=i*pi/6
   rod(g,white,[.3*Math.cos(a),3.04,-9+.3*Math.sin(a)],[.175*Math.cos(a+.55),2.59,-9+.175*Math.sin(a+.55)],.009)
  }
  for(let i of [-1,1]){
   box(g,white,i*2.4,.018,-6,.087,.02,8)
   box(g,white,i*8,.018,0,.087,.02,21)
   box(g,white,0,.018,i*10.5,16,.02,.087)
  }
  ring(g,white,0,.027,-2,1.92,.046).rotation.x=pi/2
  box(g,white,0,.018,-2,4.8,.02,.092)
  target={x:0,z:-2}
 }else if(t==='class'){
  box(g,0x695043,0,2.49,-9.72,15.93,4.98,.27)
  box(g,0x382a27,-6.1,1.26,-9.5,1.91,2.5,.2)
  for(let x of [-6.5,-5.7])box(g,lamp,x,1.23,-9.37,.26,1.95,.08)
  cyl(g,0x482927,-6.1,3.79,-9.51,1,.18).rotation.x=pi/2
  box(g,white,4.1,2.21,-9.47,3.27,1.42,.13)
  const deck=painted(480,320,c=>{
   c.fillStyle='white';c.fillRect(0,0,480,320)
   c.fillStyle='#234452';c.font='bold 20px Arial';c.fillText('PHYSICS     /     FORCE  &  MASS',29,44)
   for(let i=0;i<9;i++){c.fillStyle=i%2?'#137495':'#359ed1';c.fillRect(35+i*46,253-i*20,33,24+i*20)}
  })
  plane(g,new T.MeshBasicMaterial({map:deck}),0,2.91,-9.36,4.1,2.75)
  box(g,white,0,4.33,-4,.68,.26,.65)
  for(let row=0;row<6;row++)for(let side of [-1,0,1]){
   const x=side*5.22,z=-5.85+row*1.91
   furniture(0x34343e,x,.79,z,3.66,.097,.71)
   for(let k of [-1,0,1]){
    const u=x+k*1.17
    furniture(0x2345a0,u,.48,z+.62,.87,.09,.62)
    box(g,0x2649a9,u,.74,z+.93,.87,.59,.093)
    for(let i of [-1,1])box(g,navy,u+i*.37,.4,z,.08,.81,.42)
    box(g,navy,u,.23,z+.61,.1,.45,.11)
   }
  }
 }else if(t==='library'){
  box(g,0x17443d,0,2.02,-d+.2,8.25,2.31,.15)
  sign(g,'READING ROOM',0,2.25,-d+.32,6.85,.79,null)
  for(let j=-4;j<=5;j+=2.45)for(let i of [-1,1]){
   furniture(wood,i*3.35,.77,j,4.7,.12,.84)
   for(let k of [-1,1]){
    box(g,navy,i*3.35+k*1.88,.37,j,.11,.74,.62)
    const x=i*3.35+k*1.1
    box(g,white,x,.85,j,.51,.04,.35)
    furniture(navy,x,.46,j+.66,.73,.11,.63)
    box(g,navy,x,.73,j+.95,.73,.63,.08)
    cyl(g,navy,x,.23,j+.65,.082,.46)
   }
  }
  for(let s of [-1,1]){
   furniture(wood,s*7.38,1.65,0,.95,3.3,16)
   for(let j=0;j<6;j++)for(let k=0;k<72;k++)box(g,[navy,0x8f3630,0xe49034,0x237883][k%4],s*6.96,j*.52+.32,k*.22-7.8,.24,.447,.18)
  }
  furniture(wood,-3,.56,-7.23,3,1.12,.87)
 }else if(t==='hostel'){
  for(let i of [-1,1]){
   furniture(wood,i*5,.38,-3.27,2.44,.76,4.21)
   soft(g,white,i*5,.81,-3.27,2.43,.25,4.16)
   soft(g,i>0?0x34769a:0xe28743,i*5,.91,-2.8,2.42,.23,3.25)
   soft(g,white,i*5,.99,-4.77,1.75,.28,.79)
   furniture(wood,i*4,1.65,-9.15,3,3.3,1.34)
   furniture(wood,i*5,.46,4,3,.92,1.21)
   box(g,navy,i*5,1.43,4,1.27,.856,.09)
  }
 }else if(mall){
  // Glossy warm-ivory marble porcelain tiles reflecting skylight & shopfronts (fixes flat striped blue floor)
  const marble=tileFloor('#e8e1d5','#b7aea0',.13);marble.map.repeat.set(5,8)
  floor(g,marble,0,.012,0,20,32)
  for(let s of [-1,1]){
   for(let j=-12;j<=12;j+=6){
    cyl(g,white,s*5.68,10,j,.354,20)
    for(let k=1;k<=4;k++){
     box(g,white,s*7.46,k*4-.38,j,5.68,1.01,6.06)
     for(let i=1;i<5;i++)box(g,0x5e6265,s*4.72,k*4+i*.25,j,.053,.044,6)
     box(g,0xb57347,s*9.46,2+k*4,j,.44,3.85,6)
    }
   }
   for(let i=0;i<5;i++){
    let z=-12+i*6
    furniture(0x643e35,7.49*s,1.2,z,3.44,2.41,5.96)
    box(g,0x293245,5.73*s,2.73,z,.19,1.02,5.94)
    sign(g,['LPU BOOKS','CAFÉ','FASHION','WHSmith','SPORT'][i],5.58*s,2.67,z,5.34,.99,'#263344','#fff',-s*pi/2)
    for(let k=0;k<8;k++)box(g,[0x976e48,0x6b9694,0xd5956a,0xa45936][k%4],s*5.73,1.11,z-2.45+.7*k,.22,1.68,.59)
   }
  }
  for(let j=-4;j<=4;j++)cyl(g,[0x923137,0x90ae2c,0x7a4171][(j+4)%3],j*1.8,2,-14,.56,4)
  for(let k=1;k<=4;k++)box(g,white,0,k*4,-14,11,1.03,3)
  for(let k=0;k<3;k++){
   const h=2+4*k
   for(let j=0;j<22;j++)box(g,0x667679,-3.55,k*4+.18*j+.21,(k%2?-1:1)*(4.99-j*.37),1.68,.26,.42)
   box(g,0x49525a,-3.55,h,1,1.8,.48,9.14).rotation.x=k%2?-.45:.45
   for(let s of [-1,1])box(g,mat(0x86adc5,{transparent:true,opacity:.4,roughness:.05,metalness:.1}),-3.55+s*.94,h+.47,1,.12,1.34,9.14).rotation.x=k%2?-.45:.45
   sign(g,['BOOKS','FOOD COURT','FASHION'][k],1.6,h+3,-10,3,1.18,'#5c4886')
  }
  obstacles.push({x:-3.55,z:1,w:1.05,d:4.24,h:12})
 }else{
  for(let i of [-1,1]){
   furniture(navy,4*i,.61,-3,4,1.22,1.54)
   box(g,wood,4*i,1.25,-3,4.1,.1,1.61)
   box(g,navy,4*i,1.78,-3,1.13,.82,.08)
   for(let j=0;j<4;j++)furniture(t==='gym'?navy:orange,4*i,.45,2+j*1.55,3,.9,.91)
  }
  sign(g,p.info.toUpperCase(),0,2.24,-d+.3,9,1.05,'#964624')
 }
 // Subtle procedural surface micro-detail on room walls & furniture
 const done=new Set()
 g.traverse(o=>{
  if(!o.isMesh||!o.material.isMeshStandardMaterial||o.material.transparent||o.material.userData.finished||o.material.userData.water||o.material.map)return
  if(!done.has(o.material)){
   done.add(o.material)
   const copy=o.material.clone()
   finish(copy,copy.color.getHex()===wood?'wood':'plaster')
   o.material=copy
  }
 })
 batch(permanent)
 if(t==='class'||t==='library'){
  const tutor=student(g,0x2c5261)
  tutor.root.rotation.y=pi;tutor.root.position.set(t==='class'?1.12:-2.9,0,-8.2)
  for(let i=0;i<(t==='class'?20:5);i++){
   const learner=student(g,[0xf46727,0x632646,0x227a95,0x997363,0x525674][i%5])
   learner.root.position.set((i%2?1:-1)*(i<3?2.25:4.45),-.33,-3.34+2.45*(i%4))
   if(t==='class')learner.root.position.set(((i%3)-1)*5.22+((Math.floor(i/3)+i)%3-1)*1.17,-.33,-5.23+Math.floor(i/4)*1.91)
   learner.pose(0,0,'E-cart')
  }
 }
}
export function leaveRoom(){
 if(water){room.remove(water.surface);water.surface.geometry.dispose();water.dispose();water=null}
 room.visible=false
}
export function waves(t){
 if(!water)return
 poolTime.value=t
 const a=water.surface.geometry.attributes.position
 for(let i=0;i<a.count;i++)a.setZ(i,.028*Math.sin(a.getX(i)*5.5+t*2.8)+.02*Math.sin(a.getY(i)*6.5+t*3.6+a.getX(i)*1.8))
 a.needsUpdate=true;water.surface.geometry.computeVertexNormals()
}
