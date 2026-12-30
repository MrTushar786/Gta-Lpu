import views from '../views.json'
import {software3D} from './software3d'
import {T,instanceCrowd,scene,camera,renderer,gpuFallback,loadTextures,light,golden,toSun,sun,group,ring,sin,cos,pi,clamp,shade,rand,ball,box} from './engine'
import {surfaceState} from './materials'
import {createGrass} from './flora'
import {createPost,createDust,createTracks,reflect,beamLight,inPuddle} from './fx'
import {createTraffic} from './traffic'
import {createPerfManager} from './perf'
import {tryEnhanceVehicle,tryEnhanceCharacter} from './assets-loader'
import {createAudioEngine} from './audio'
import {campus,fixed,places,gates,roads,trees,lampSpots,free,height,makeCampus,walls,polygons,blocked,wallHits,smashProp,updateDebris,occluded,onRoad,angle,local,origin,roboPark,mapArt,surfaceAt,flora} from './world'
import {student,leader,leaders,nameTag,vehicle,specs,torqueAt} from './models'
import * as rooms from './rooms'
import {hudState,loading,menu,controls,fail} from './interface'
// Start in Robo Park facing the yellow robot landmark; keep the theatre stair yaw for Return to theatre.
const startYaw=0,theatreYaw=angle-.53
const P={x:roboPark[0],z:roboPark[1],y:0,yaw:startYaw,pitch:.22,v:0,lat:0,slip:0,steer:0,vy:0,walk:0,hp:100,lastHit:-99,gear:1,rpm:900,manual:false,shiftT:0,shiftCd:0,longG:0,brakePedal:0,wetTires:0,impact:0},held={},rides=[],crowd=[]
let act='',actT=0,actLen=0,combo=0,comboUntil=0,hitstop=0,shake=0,camKick=0,camRollJolt=0,crashCd=0,hitGiven=false,downPos=null,pointerMoved=false,perf,showPerf=true,camYaw=startYaw,lastSetYaw=startYaw,splashCd=0,traffic=null
let postcard=null,reveal=0,viewing=false,player,shadow,vehicleNow,indoor,follow,trip,clock=17.4,t=0,run=false,look=0,fp=false,lampsOn=null,siren=false,lap=0,swim=false,ballShot,challenge,screen='',selected,drag,toastUntil=0,interact,nearName='',sound=true,mapTick=0
const sfx=createAudioEngine()
let data={xp:0,stamps:[],club:'',best:0,hero:'arjun',outfit:{}}
// How each surface behaves under a tyre: sideways grip, bumpiness and dust thrown per wheel
const surfaces={road:{grip:9,bump:.14,dust:.8},hard:{grip:8,bump:.22,dust:1.8},soil:{grip:3.6,bump:1,dust:15},dirt:{grip:3.9,bump:.85,dust:18},grass:{grip:4.2,bump:.75,dust:5},water:{grip:4,bump:.3,dust:0}}
const hue=Object.fromEntries(Object.entries({road:0x9d9890,hard:0xc8b89c,soil:0xcaa876,dirt:0xbf9869,grass:0xa29e70,water:0xbfd0d4,smoke:0xdedbd6,rubber:0x0b0a09,mud:0x4f3b25,spark:0xffb242,wood:0x6d4a2b,leaf:0x4c7e2c,steam:0xe2e6ea,darkSmoke:0x2b2d32}).map(([k,c])=>[k,new T.Color(c)]))
let updateCrowd,post,dust,tracks,grass,partner
// the other main character walks beside you, following your own footsteps round corners
const companion={x:0,z:0,y:0,yaw:0,walk:0,v:0,side:0},trail=[],chase={gap:0,yaw:0,fov:62,y:2.4,at:0}
const otherHero=()=>({arjun:'meera',meera:'arjun',ashok:'rashmi',rashmi:'ashok'})[data.hero]
const noon=new T.Color(1,1,1),amber=new T.Color(1,.72,.47),dusky=new T.Color(.16,.2,.3),dustLight=new T.Color(),focus=new T.Vector4(),introPos=new T.Vector3()
let reflectList=null
const course=[[960,700],[958,757],[948,793],[935,825],[922,853],[907,873],[890,881],[870,884],[839,889]]
 .map(([x,z],i)=>({x,z,name:i===8?'Finish':'Gate '+(i+1)}))
let race=null
const destination=()=>race?course[race.index]:trip||follow
try{
 const saved=JSON.parse(localStorage.getItem('LPU.v1'))
 if(saved)for(const k of Object.keys(data))if(Object.hasOwn(saved,k))data[k]=saved[k]
}catch{}
if(!Object.hasOwn(leaders,data.hero))data.hero='arjun'
data.outfit||={}
const save=()=>{try{localStorage.setItem('LPU.v1',JSON.stringify(data))}catch{}}
const dist=(a,b=P)=>Math.hypot(a.x-b.x,a.z-b.z)
const damp=T.MathUtils.damp
function toast(msg){
 hudState.patch({toast:msg});toastUntil=performance.now()+3150
}
function startAudio(){if(sound)sfx.unlock()}
function ping(f=540,len=.15,volume=.042,type='sine'){sfx.ping(f,len,volume,type)}
function punchSfx(heavy=false){sfx.punch(heavy)}
// Compact world-space health bar sprite shown only while fighting a student
function hpSprite(){
 const c=document.createElement('canvas');c.width=128;c.height=18
 const ctx=c.getContext('2d'),tex=new T.CanvasTexture(c)
 const s=new T.Sprite(new T.SpriteMaterial({map:tex,depthWrite:false,transparent:true}))
 s.scale.set(.78,.11,1);s.position.y=2.12;s.visible=false
 s.setHp=f=>{
  ctx.clearRect(0,0,128,18)
  ctx.fillStyle='rgba(12,18,24,.82)';ctx.fillRect(0,0,128,18)
  ctx.fillStyle=f>.45?'#ff8c2e':'#ef3e30';ctx.fillRect(3,3,Math.max(0,Math.round(122*f)),12)
  tex.needsUpdate=true;s.visible=f<1&&f>0
 }
 return s
}
// GTA-style boxing combo (jab -> cross -> hook) or heavy kick
function attack(heavy=false){
 if(vehicleNow||indoor||swim||screen||postcard||actT>actLen*.35)return
 viewing=false
 if(heavy){act='kick';actLen=.40;combo=0}
 else{
  if(t>comboUntil)combo=0
  act=['jab','cross','hook'][combo%3];combo=(combo+1)%3;comboUntil=t+.85
  actLen=act==='hook'?.34:.25
 }
 actT=actLen;hitGiven=false;ping(heavy?150:220,.06,.022,'sawtooth')
}
function resolveHit(){
 const heavy=act==='kick'||act==='hook'
 const dmg=heavy?34:20,reach=heavy?2.4:2.1
 const fx=-sin(P.yaw),fz=-cos(P.yaw)
 let best=null,bestD=reach
 for(const c of crowd){
  if(c.state==='ko'||!c.root.visible)continue
  const dx=c.root.position.x-P.x,dz=c.root.position.z-P.z,d=Math.hypot(dx,dz)
  if(d<bestD&&(dx*fx+dz*fz)/(d||1)>.22){best=c;bestD=d}
 }
 if(!best)return
 best.hp=Math.max(0,best.hp-dmg);best.stun=.36;best.hitT=.32;best.act='hit'
 best.vx=fx*(heavy?6.2:3.8);best.vz=fz*(heavy?6.2:3.8)
 best.bar.setHp(best.hp/100)
 punchSfx(heavy);hitstop=.032;shake=heavy?.13:.065
 for(let i=0;i<(heavy?10:6);i++){
  dust.emit(best.root.position.x,1.25+rand()*.35,best.root.position.z,(rand()-.5)*2.8,.8+rand()*1.4,(rand()-.5)*2.8,hue.smoke,.16,.55,.35)
 }
 if(best.hp<=0){
  best.state='ko';best.koT=14;best.bar.visible=false
  data.xp+=15;save();ping(820,.14,.05);toast('KO!   +15 XP')
 }else{
  best.state=best.hp<25&&rand()<.35?'flee':'fight'
  best.fightCd=Math.max(best.fightCd,.65)
 }
}
function award(label,points=15){
 if(!data.stamps.includes(label)){data.stamps.push(label);points+=10}
 data.xp+=points;save();ping(760);setTimeout(()=>ping(1010),95);toast(label+'   +'+points+' XP')
}
function close(){
 screen='';menu.set(null);challenge=null
}
function panel(title,desc='',wide=false){
 screen=title;for(let k in held)held[k]=false
 menu.set({title,desc,wide,close,options:[]})
}
function opt(label,note,fn,style=''){
 const choose=()=>{ping(405,.07);fn()}
 menu.patch({options:[...menu.get().options,{label,note,choose,style}]})
}
function viewpoints(){
 panel('Campus views','Select a camera angle. Press Esc or click anywhere to return to play.')
 const names=['Open Air Theatre','Uni Hospital','Palm avenue','Indoor Stadium','Girls Hostels','Academic blocks','Uni Mall','Swimming pool','Classroom']
 views.forEach((v,i)=>opt(names[i],'View',()=>{
   close()
   if(indoor)exitRoom()
   if(v[0].startsWith('in-')){
    const p=places.find(p=>p.type===v[0].slice(3))
    travel(p);enter(p)
   }
   postcard=v
   hudState.patch({view:true})
 }))
}
function endView(){postcard=null;hudState.patch({view:false,toast:null});toastUntil=0}
function pause(){
 panel('Campus Life',data.xp+' XP   ·   '+data.stamps.length+' achievements   ·   '+(data.club||'No club yet'))
 opt('Resume','Esc',close)
 if(!trip&&!indoor)opt(race?'Restart campus sprint':'Campus sprint',data.best?'Best '+data.best.toFixed(2)+' s':'Sports car · 9 gates',startSprint,'raceCard')
 if(race)opt('End sprint','Keep driving',()=>{race=null;close()})
 opt('Character',leaders[data.hero].short,()=>{
  panel('Choose your character','Switch companions with T. Change colours at Uni Mall.')
  for(const [id,entry] of Object.entries(leaders))opt(entry.name,entry.role,()=>{close();swapHero(id)},id===data.hero?'active':'')
 })
 opt('Campus views','F',viewpoints)
 opt('Campus map','M',mapScreen)
 opt('Controls & activities','?',help)
 opt('Campus record','XP',record)
 opt('Change time','Morning / Noon / Sunset / Night',()=>{panel('Time of day');['Morning','Noon','Sunset','Night'].forEach((n,i)=>opt(n,'',()=>{clock=[7.2,12,17.17,21][i];close()}))})
 opt('Return to Robo Park','Start plaza',()=>{if(indoor)exitRoom();if(vehicleNow)park();trip=null;follow=null;reset();close();Object.assign(P,{x:roboPark[0],z:roboPark[1],yaw:startYaw,pitch:.22});camYaw=lastSetYaw=startYaw;regroup();toast('Robo Park')})
 opt('Return to theatre','Reset position',()=>{travel(places[0]);P.x=origin[0];P.z=origin[1];P.yaw=camYaw=lastSetYaw=theatreYaw;reveal=1;viewing=true})
}
function record(){
 panel('Campus record','Complete activities to earn XP. First visits that earn a stamp give you a 10 XP bonus. Your progress saves on this device.')
 for(let label of ['Attend class','Read a book','Join a club','Visit the mall','Rest at hostel','Swim 25 m','Score a basket','Ambulance run','Open mic','Gym session','Scan campus ID','Campus pass']){
  opt(label,data.stamps.includes(label)?'✓ Complete':'Find on map',()=>mapScreen(places.find(p=>p.type===['class','library','club','mall','hostel','swim','hoops','hospital','stage','gym','gate','office'][['Attend class','Read a book','Join a club','Visit the mall','Rest at hostel','Swim 25 m','Score a basket','Ambulance run','Open mic','Gym session','Scan campus ID','Campus pass'].indexOf(label)])))
 }
}
function help(){
 panel('How to play','Walk up to a building and press E, or use the map to fast travel to its entrance. Visit DSW, play sports, try a class or take an ambulance assignment at Uni Hospital. This is an unofficial fan-made game: the characters are cartoon likenesses, not endorsed by the people or the university.')
 for(let [k,f] of [['W / S','Forward / reverse'],['A / D','Turn left / right'],['Shift + A / D','Drift while driving'],['N · Q / B','Auto/Manual · Shift down/up'],['Drag','Look around'],['J / Click','Boxing combo (fight!)'],['G / X','Heavy kick'],['K / Right-click','Guard / block'],['Shift / Space','Run / jump or brake'],['E / V','Interact / 7 vehicles'],['F / P','Campus views / theatre'],['F2','Toggle FPS / DRS bar'],['M / C','Map / camera'],['H / R','Siren or Horn / recenter view'],['L / T','Headlights / switch character'],['Esc','Pause or go back']])opt(k,f,close)
}
// The static part of the campus map is drawn once: ground, roads, buildings and trees
const MAP={x:150,z:340,w:1310,h:1720}
let chart
function campusChart(){
 const S=1.7,c=document.createElement('canvas');c.width=MAP.w*S;c.height=MAP.h*S
 const g=c.getContext('2d')
 g.setTransform(S,0,0,S,-MAP.x*S,-MAP.z*S)
 g.fillStyle='#8f8964';g.fillRect(MAP.x,MAP.z,MAP.w,MAP.h)
 const path=q=>{g.beginPath();q.forEach(([x,z],i)=>i?g.lineTo(x,z):g.moveTo(x,z))}
 for(const a of mapArt.ground){path(a.q);g.fillStyle=mapArt.colors[a.kind];g.fill()}
 g.lineJoin=g.lineCap='round'
 for(const [w,...q] of mapArt.water){path(q);g.strokeStyle='#4f93b4';g.lineWidth=w;g.stroke()}
 g.fillStyle='#3f6b3c'
 for(const [x,z] of trees){g.beginPath();g.arc(x,z,2.7,0,pi*2);g.fill()}
 const road={concrete:'#f4f1e9',red:'#e2a08b',asphalt:'#dddcd8',highway:'#f2b552',dirt:'#d3bb92',path:'#ecdcbb'}
 for(const r of mapArt.roads){if(r.kind==='path'||r.kind==='dirt')continue;path(r.q);g.strokeStyle='#4a5054';g.lineWidth=r.w+2.4;g.stroke()}
 for(const r of mapArt.roads){path(r.q);g.strokeStyle=road[r.kind];g.lineWidth=r.w;g.stroke()}
 const roof={academic:'#c26a48',dorm:'#d98d69',studio:'#e0b48c',village:'#c4bbac',shed:'#dbd8cf',white:'#e7e3da',hall:'#cfcbc2',grey:'#9ea1a0',solar:'#5b6f91',mall:'#b9584a',gurudwara:'#f4f0e2'}
 g.strokeStyle='#4e342a';g.lineWidth=1
 for(const b of mapArt.blocks){path(b.q);g.fillStyle=roof[b.style]||'#c58a68';g.fill();g.stroke()}
 g.strokeStyle='#8f4a36';g.lineWidth=14;g.beginPath();g.arc(745,1295,40,1.64,3.07);g.stroke()
 return c
}
function drawMap(canvas,big=false){
 const g=canvas.getContext('2d'),width=canvas.width,height=canvas.height,S=big?width/MAP.w:width/150
 g.setTransform(1,0,0,1,0,0);g.fillStyle='#8f8964';g.fillRect(0,0,width,height)
 const pos=indoor||P
 g.scale(S,S)
 if(big)g.translate(-MAP.x,-MAP.z);else g.translate(75-pos.x,75-pos.z)
 function dot(x,z,r,c){g.fillStyle=c;g.beginPath();g.arc(x,z,r,0,pi*2);g.fill()}
 function text(str,x,z,size,color){
  g.font='bold '+size+'px Arial';g.textAlign='center';g.textBaseline='middle';g.lineJoin='round'
  g.strokeStyle='#14222acc';g.lineWidth=size*.27;g.strokeText(str,x,z);g.fillStyle=color;g.fillText(str,x,z)
 }
 chart||=campusChart()
 g.drawImage(chart,MAP.x,MAP.z,MAP.w,MAP.h)
 const dest=destination()
 if(race){
  g.strokeStyle='#ffac37';g.lineWidth=big?4:1.8;g.beginPath()
  g.moveTo(P.x,P.z)
  for(let i=race.index;i<course.length;i++)g.lineTo(course[i].x,course[i].z)
  g.stroke()
 }
 if(dest){
  g.setLineDash([7,5]);g.strokeStyle='#ff8a1c';g.lineWidth=big?4:1.6;g.beginPath();g.moveTo(pos.x,pos.z);g.lineTo(dest.x,dest.z);g.stroke();g.setLineDash([])
 }
 if(big)for(const [str,x,z] of mapArt.labels)text(str,x,z,19,'#fff')
 for(let p of places){
  const active=(big?selected:dest)===p
  if(active)continue
  dot(p.x,p.z,big?5.5:2.3,'#14232c');dot(p.x,p.z,big?3.8:1.6,p.type==='class'?'#a3c6ff':'#ffd27d')
 }
 const mark=big?selected:dest
 if(mark){
  dot(mark.x,mark.z,big?14:3.6,'#14232c');dot(mark.x,mark.z,big?10:2.6,'#ff8a1c')
  if(big)text(mark.name,clamp(mark.x,MAP.x+150,MAP.x+MAP.w-150),mark.z-31,28,'#ffc36b')
 }
 if(!race)for(let r of rides)if(r!==vehicleNow)dot(r.x,r.z,big?4:1.7,'#70ece2')
 g.save();g.translate(pos.x,pos.z);g.rotate(-P.yaw)
 let n=big?19:6
 g.beginPath();g.moveTo(0,-n);g.lineTo(n*.73,n);g.lineTo(0,n*.52);g.lineTo(-n*.73,n);g.closePath()
 g.lineWidth=big?3:1;g.strokeStyle='white';g.stroke();g.fillStyle='#ff7316';g.fill();g.restore()
 if(!big){
  dot(pos.x,pos.z-64,7,'#142532')
  g.fillStyle='white';g.textAlign='center';g.textBaseline='alphabetic';g.font='bold 8px Arial';g.fillText('N',pos.x,pos.z-61)
 }
}
function mapScreen(p=trip||follow||places[0]){
 selected=p;panel('Campus map','Select a pin or destination. North is up · roads and buildings © OpenStreetMap contributors and hand-traced',true)
 const choose=id=>{
  selected=places[id]
  menu.patch({map:{...menu.get().map,selected}})
 }
 menu.patch({map:{
  selected,choose,paint:canvas=>drawMap(canvas,true),
  items:places.map(q=>({id:q.id,name:q.name,distance:Math.round(dist(q,indoor||P))})),
  pick(e){
   const x=e.offsetX/e.target.clientWidth*MAP.w+MAP.x,z=e.offsetY/e.target.clientHeight*MAP.h+MAP.z
   choose(places.slice().sort((a,b)=>dist(a,{x,z})-dist(b,{x,z}))[0].id)
  },
  track(){follow=selected;close();if(trip)toast('Finish the ambulance run to resume tracking')},
  travel:()=>travel(selected)
 }})
}

function reset(){
 race=null
 reveal=0;viewing=false
 Object.assign(P,{v:0,lat:0,slip:0,steer:0,y:0,vy:0,pitch:.145,pitchTarget:null,gear:1,rpm:800,shiftT:0,shiftCd:0,longG:0,brakePedal:0});look=0;fp=false;swim=false;lap=0;ballShot=null;tracks.lift()
}
function travel(p){
 if(indoor)exitRoom()
 if(vehicleNow)park()
 trip=null;follow=null;reset();close()
 Object.assign(P,{x:p.x,z:p.z,yaw:p.dir});camYaw=lastSetYaw=p.dir
 regroup()
 toast(p.name+'   ·   '+p.info)
}
function enter(p){
 reset();close();indoor=p;campus.visible=false;rooms.enterRoom(p)
 Object.assign(P,{x:0,z:rooms.spawn,yaw:0,pitch:-.136});camYaw=lastSetYaw=0
 regroup()
 toast(p.info+'   ·   E for activity')
}
function exitRoom(){
 if(!indoor)return
 rooms.leaveRoom();campus.visible=true;reset();close()
 Object.assign(P,{x:indoor.x,z:indoor.z,yaw:indoor.dir});camYaw=lastSetYaw=indoor.dir;indoor=null
 regroup()
}
function park(){
 const v=vehicleNow;if(!v)return
 for(let side of [1,-1,2,-2]){
  let x=P.x+cos(P.yaw)*side*1.7,z=P.z-sin(P.yaw)*side*1.7
  if(free(x,z)){P.x=x;P.z=z;break}
 }
 vehicleNow=null;trip=null;siren=false;lampsOn=null;reset();v.update(.1,0,0,0,false,t);v.lamps(false,false)
 regroup()
}
const canStand=(x,z)=>indoor?rooms.canWalk(x,z):free(x,z,.3)
function regroup(){
 trail.length=0
 const r=[cos(P.yaw),-sin(P.yaw)],b=[sin(P.yaw),cos(P.yaw)]
 const spot=[[1.1,.1],[-1.1,.1],[0,1.5],[0,-1.5],[0,0]].map(([u,v])=>[P.x+r[0]*u+b[0]*v,P.z+r[1]*u+b[1]*v]).find(([x,z])=>canStand(x,z))||[P.x,P.z]
 Object.assign(companion,{x:spot[0],z:spot[1],y:indoor?0:height(...spot),yaw:P.yaw,side:P.yaw,v:0})
}
function accompany(dt){
 if(vehicleNow||swim){companion.v=0;return}
 const last=trail[trail.length-1]
 if(!last||Math.hypot(P.x-last.x,P.z-last.z)>.3){trail.push({x:P.x,z:P.z});if(trail.length>48)trail.shift()}
 const turn=(a,b)=>Math.atan2(sin(b-a),cos(b-a))
 companion.side+=turn(companion.side,P.yaw)*(1-Math.exp(-2.5*dt))
 const gap=Math.hypot(P.x-companion.x,P.z-companion.z)
 if(gap>15){regroup();return}
 // beside you when there is room, otherwise along your footsteps
 const beside={x:P.x+cos(companion.side)*1.1,z:P.z-sin(companion.side)*1.1}
 let to=beside
 if(gap>4||!canStand(beside.x,beside.z)){
  while(trail.length>1&&Math.hypot(trail[0].x-companion.x,trail[0].z-companion.z)<.5)trail.shift()
  to=gap>1.3?trail[0]:companion
 }
 const dx=to.x-companion.x,dz=to.z-companion.z,d=Math.hypot(dx,dz)
 let speed=0
 if(d>(to===beside?.3:.05)){
  speed=Math.min(d*3.2,7.6,Math.abs(P.v)+1.6+Math.max(0,gap-2.5)*1.4)
  const step=Math.min(d,speed*dt),x=companion.x+dx/d*step,z=companion.z+dz/d*step
  if(canStand(x,z)){companion.x=x;companion.z=z}else speed=0
 }
 const facing=speed>.7?Math.atan2(-dx,-dz):P.yaw
 companion.yaw+=turn(companion.yaw,facing)*(1-Math.exp(-7*dt))
 companion.v=damp(companion.v,speed,10,dt);companion.walk+=dt*companion.v*2.4
 companion.y=damp(companion.y,indoor?0:height(companion.x,companion.z),14,dt)
}
function swapHero(id=otherHero()){
 data.hero=id;save();changePlayer();toast('You are now '+leaders[data.hero].name)
}
// the ambulance is tall, so its camera sits higher to see the road and headlight beam past it
const chasePitch=v=>v.name==='Ambulance'||v.name==='Campus Bus'?-.26:v.name==='SUV'?-.20:-.16
function drive(v,summon=false){
 if(vehicleNow)park()
 if(summon){
  let found=false
  for(let r of [0,3,6,9,13,17,24,30])for(let i=0;i<12&&!found;i++){
   const x=P.x+cos(i*pi/6)*r,z=P.z+sin(i*pi/6)*r
   const clear=[-v.s.base/2,0,v.s.base/2,3.4].every(offset=>{
    const xx=x-sin(P.yaw)*offset,zz=z-cos(P.yaw)*offset
    return free(xx,zz,v.s.hit+.18,true)&&!rides.some(a=>a!==v&&Math.hypot(a.x-xx,a.z-zz)<a.s.hit+v.s.hit+.5)
   })
   if(clear){Object.assign(v,{x,z,angle:P.yaw});found=true}
  }
  if(!found){toast('Move closer to a road');return}
 }
 reset();vehicleNow=v;Object.assign(P,{x:v.x,z:v.z,yaw:v.angle,pitch:chasePitch(v)})
 v.phys?.setPose(v.x,v.z,v.angle);camYaw=lastSetYaw=v.angle
 chase.y=Math.max(.38,(v.name==='Campus Bus'?2.85:v.name==='Ambulance'?1.93:v.name==='SUV'?1.85:v.name==='E-cart'?1.64:1.68)-sin(P.pitch)*(v.name==='Bicycle'?4.25:v.name==='Campus Bus'?12.8:v.name==='Ambulance'?8.4:v.name==='SUV'?7.2:6.3))
 close();toast(v.name+'   ·   Space to brake   ·   Shift to drift   ·   E to exit')
}
function vehicles(){
 if(indoor){toast('Leave the building to use vehicles');return}
 panel('Vehicles ('+rides.length+')','Choose any car, bike, shuttle or bus to bring it right to you.')
 if(!trip)opt('Campus sprint','9 gates to Uni Mall',startSprint,'raceCard')
 if(vehicleNow&&vehicleNow.damage>0)opt('Repair '+vehicleNow.name,'Fix body damage ('+Math.round(vehicleNow.damage)+'%)',()=>{vehicleNow.repair();close();toast(vehicleNow.name+' repaired')})
 rides.forEach(v=>opt(v.name,specs[v.name].note,()=>drive(v,true)))
 if(vehicleNow)opt('Walk','E',()=>{park();close()})
}
function startSprint(){
 if(vehicleNow)park()
 const car=rides.find(r=>r.name==='Sports Car')
 car.repair?.()
 Object.assign(car,{x:960,z:650,angle:pi})
 drive(car)
 follow=null
 race={index:0,elapsed:0,started:false}
 toast('W to start · Drive through the amber gates')
}
function advanceSprint(dt){
 if(!race)return
 if(!race.started&&Math.abs(P.v)<.3)return
 race.started=true
 race.elapsed+=dt
 if(dist(course[race.index])>6)return
 ping(560+race.index*62,.12)
 if(++race.index<course.length)return
 const time=race.elapsed
 race=null
 const record=!data.best||time<data.best
 if(record)data.best=time
 award('Campus sprint',35)
 toast((record?'Personal best':'Finish')+' · '+time.toFixed(2)+' s · Best '+data.best.toFixed(2)+' s')
}
const quizzes=[
 ['A 2 kg ball accelerates at 3 m/s². What is the net force?',['5 N','6 N','1.5 N'],1],
 ['A cart covers 60 m in 10 seconds at constant speed. What is its speed?',['6 m/s','60 m/s','10 m/s'],0],
 ['What happens to kinetic energy when speed doubles?',['It doubles','It stays the same','It quadruples'],2]
]
function activity(p){
 let type=p.type
 if(type==='class'||type==='library'){
  const q=quizzes[(p.id+data.stamps.length)%quizzes.length]
  panel(type==='class'?p.name+'  /  Physics':'Study session',q[0])
  q[1].forEach((a,i)=>opt(a,'',()=>{close();if(i===q[2])award(type==='class'?'Attend class':'Read a book',25);else toast('Try again   ·   '+['F = m × a','v = d / t','K = ½mv²'][quizzes.indexOf(q)])}))
 }else if(type==='club'){
  panel('Student clubs','Choose a club for your student profile.')
  for(let n of ['Photography','Robotics','Debate','Bhangra'])opt(n,data.club===n?'Joined':'Join',()=>{data.club=n;close();award('Join a club')})
 }else if(type==='mall'){
  panel(p.name,'Pick a new '+(data.hero==='rashmi'?'saree':'jacket')+' colour at the campus store.')
  for(let [n,c] of [['Signature',leaders[data.hero].look],['Verto orange',0xd9661a],['Indigo',0x274496],['Forest',0x296e58]])opt(n,'Try on',()=>{data.outfit[data.hero]=c;changePlayer();close();award('Visit the mall')})
 }else if(type==='hospital'){
  panel('Ambulance dispatch','Drive to the marked pickup at Uni Mall and bring the passenger back to Uni Hospital. Use H to toggle the siren.')
  opt('Start assignment','40 XP',()=>{exitRoom();P.x=960;P.z=623;P.yaw=pi;drive(rides[2],true);if(vehicleNow){trip=pickup("mall");siren=true}})
 }else if(type==='hostel'){clock=8;award('Rest at hostel')}
 else if(type==='office')award('Campus pass')
 else if(type==='swim'){P.x=1;P.z=11.56;P.yaw=0;P.pitch=-.29;lap=1;toast('Swim to the far wall with W')}
 else if(type==='hoops'){Object.assign(P,{x:0,z:-2,yaw:0,pitch:.045});ballShot={aim:true,start:t};toast('Press Space / E in the green zone')}
 else if(type==='stage'||type==='gym'){
  panel(type==='stage'?'Open mic':'Gym session','Press the highlighted keys in order to complete your routine.')
  let seq=Array.from({length:7},()=>'WASD'[Math.floor(rand()*4)]),i=0
  menu.patch({step:0})
  challenge=k=>{
   if(!'wasd'.includes(k))return
   if(k.toUpperCase()===seq[i]){i++;ping(560)}else{ping(180);return}
   if(i===seq.length){close();award(type==='stage'?'Open mic':'Gym session',20)}else menu.patch({step:i})
  }
  seq.forEach(k=>opt(k,'',()=>challenge(k.toLowerCase())))
 }
}

function scan(p){
 let g=gates.find(a=>a.p===p)
 if(g){g.wall.open=true;g.until=t+4;g.angle=(g.angle||0)+2*pi/3}
 ping(975)
 if(p.type==='hostel')enter(p);else award('Scan campus ID')
}
function shoot(){
 const b=ballShot
 if(!b?.aim)return
 b.aim=false;b.age=0;b.vz=-7/(1.07+(b.power-.5)*.66);b.vy=6.29;b.pos=new T.Vector3(.05,1.91,-2)
 ping(124)
}
function ballUpdate(dt){
 const b=ballShot,o=rooms.ballMesh
 if(indoor?.type!=='hoops')return
 if(!b){o.position.set(.39,.15,-1.7);return}
 if(b.aim){
  b.power=.5+.5*sin((t-b.start)*3.3)
  o.position.set(.29,1.42,-2.4)
 }else{
  b.age+=dt;const prev=b.pos.y
  b.vy-=9.81*dt;b.pos.z+=b.vz*dt;b.pos.y+=b.vy*dt
  if(b.pos.z< -9.38&&b.pos.y>2.85&&b.pos.y<4.15)b.vz=Math.abs(b.vz)*.62
  if(prev>3.05&&b.pos.y<=3.05&&!b.scored&&Math.abs(b.pos.z+9)<.242){b.scored=true;award('Score a basket',30)}
  if(b.pos.y<.14){b.pos.y=.14;b.vy*=-.63;b.vz*=.65;ping(95)}
  o.position.copy(b.pos);o.rotation.x+=dt*6
  if(b.age>2){if(!b.scored)toast('Missed   ·   E to try again');ballShot=null}
 }
}
function pickup(type){
 const p=places.find(q=>q.type===type)
 return {...p,x:type==='mall'?839:960,z:type==='mall'?889:630,name:p.name+' · Roadside'}
}
function context(){
 if(vehicleNow){
  if(trip&&dist(trip)<11 && Math.abs(P.v)<3){
   return [trip.type==='mall'?'Pick up passenger':'Complete assignment',()=>{
    if(trip.type==='mall'){trip=pickup('hospital');toast('Return to Uni Hospital')}
    else{trip=null;siren=false;award('Ambulance run',40)}
   }]
  }
  return ['Exit '+vehicleNow.name,()=>{if(Math.abs(P.v)>2)toast('Brake first with Space');else park()}]
 }
 if(indoor){
  if(ballShot?.aim)return ['Shoot   '+Math.round(ballShot.power*100)+'%',shoot]
  if(P.z>rooms.spawn+.76&&Math.abs(P.x)<2)return ['Leave '+indoor.name,exitRoom]
  if(swim)return [lap?'Swim to the far wall':'Start 25 m swim',()=>activity(indoor)]
  return [indoor.info,()=>activity(indoor)]
 }
 let v=rides.find(v=>dist(v)<3.65)
 const p=places.filter(p=>dist(p)<5.2).sort((a,b)=>dist(a)-dist(b))[0]
 if(v&&(!p||dist(v)<dist(p)))return ['Ride '+v.name,()=>drive(v)]
 if(!p)return
 if(p.type==='gate'||p.type==='hostel')return ['Scan ID   ·   '+p.name,()=>scan(p)]
 if(p===places[0])return ['Perform on stage',()=>activity(p)]
 return ['Enter '+p.name,()=>enter(p)]
}
function action(k){
 if(postcard){endView();return}
 startAudio()
 if(k==='escape'){if(screen)close();else if(indoor)exitRoom();else pause();return}
 if(screen){if(challenge)challenge(k);else if(k==='m'||k==='v')close();return}
 if(k==='p'&&!indoor){travel(places[0]);P.x=origin[0];P.z=origin[1];P.yaw=camYaw=lastSetYaw=theatreYaw;reveal=1;viewing=true;return}
 if('wasdcre '.includes(k))viewing=false
 if(k==='f'){viewpoints();return}
 if(k==='f2'){showPerf=!showPerf;return}
 if(k==='n'&&vehicleNow){P.manual=!P.manual;toast(P.manual?'Manual gearbox (Q down · B up)':'Automatic gearbox');return}
 if(k==='q'&&vehicleNow&&P.manual){if(P.gear>-1){P.gear--;P.shiftT=.14;P.shiftCd=.28;sfx.shift(vehicleNow.name==='Sports Car',false);vehicleNow.popExhaust?.()}return}
 if((k==='b'||k===']')&&vehicleNow&&P.manual){if(P.gear<vehicleNow.s.gears.length){P.gear++;P.shiftT=.14;P.shiftCd=.28;sfx.shift(vehicleNow.name==='Sports Car',true);vehicleNow.popExhaust?.()}return}
 if(k==='['&&vehicleNow&&P.manual){if(P.gear>-1){P.gear--;P.shiftT=.14;P.shiftCd=.28;sfx.shift(vehicleNow.name==='Sports Car',false);vehicleNow.popExhaust?.()}return}
 if(k==='m')mapScreen()
 if(k==='v')vehicles()
 if(k==='help'||k==='?')help()
 if(k==='c'){fp=!fp;look=0;P.pitch=fp?0:vehicleNow?chasePitch(vehicleNow):.04}
 if(k==='r'){look=0;P.pitchTarget=null;P.pitch=vehicleNow?chasePitch(vehicleNow):.06}
 if(k==='t'){swapHero();return}
 if(k==='l'&&vehicleNow){lampsOn=!(headlight.intensity>0);toast('Headlights '+(lampsOn?'on':'off'))}
 if(k==='h'&&vehicleNow){if(vehicleNow.name==='Ambulance'){siren=!siren;toast('Siren '+(siren?'on':'off'))}else sfx.horn(vehicleNow.name)}
 if(k==='j'||k==='z'){attack(false);return}
 if(k==='g'||k==='x'){attack(true);return}
 if(k==='e'){let a=context();if(a)a[1]();else toast('Approach an entrance, a ride or the stage')}
 if(k===' '){
  if(ballShot?.aim)shoot()
  else if(!vehicleNow&&!swim&&P.vy===0)P.vy=4.8
 }
}
const key=e=>({arrowup:'w',arrowdown:'s',arrowleft:'a',arrowright:'d'})[e.key.toLowerCase()]||e.key.toLowerCase()
addEventListener('keydown',e=>{
 const k=key(e)
 if(e.ctrlKey||e.metaKey||e.altKey)return
 if(k===' '||e.key.startsWith('Arrow'))e.preventDefault()
 if(!e.repeat)action(k)
 if(!screen&&!postcard)held[k]=true
})
addEventListener('keyup',e=>held[key(e)]=false)
addEventListener('blur',()=>{for(let k in held)held[k]=false;drag=null})
Object.assign(controls,{
 action,record,pause,
 paintMini:canvas=>drawMap(canvas),
 pointerDown(e){
  if(postcard){endView();return false}
  viewing=false;startAudio()
  if(e.button===2){held.k=true;return false}
  downPos=[e.clientX,e.clientY];pointerMoved=false
  drag=[e.clientX,e.clientY]
  return true
 },
 pointerMove(e){
  if(!drag)return
  if(downPos&&Math.hypot(e.clientX-downPos[0],e.clientY-downPos[1])>6)pointerMoved=true
  let d=(e.clientX-drag[0])*.005
  if(vehicleNow)look-=d
  else camYaw-=d
  P.pitchTarget=null;P.pitch=clamp(P.pitch-(e.clientY-drag[1])*.004,-.8,.63)
  drag=[e.clientX,e.clientY]
 },
 pointerUp(e){
  if(e.button===2){held.k=false;return}
  if(downPos&&!pointerMoved&&!vehicleNow&&!indoor&&!screen&&!postcard)attack(false)
  downPos=null
 },
 pointerCancel(){drag=null},
 sprint(){run=!run;toast('Sprint '+(run?'on':'off'))},
 move(key,down){held[key]=down;if(down)startAudio()},
 audio(){sound=!sound;sfx.setMuted(!sound);if(sound)startAudio();hudState.patch({sound});ping()},
 objective(){if(indoor)exitRoom();else mapScreen()}
})
function emitCrashFX(x,y,z,kind,power=1){
 if(!dust)return
 const n=Math.round((kind==='tree'?18:14)*clamp(power,.5,1.6))
 for(let i=0;i<n;i++){
  const ang=rand()*pi*2,sp=(2.2+rand()*6.8)*clamp(power,.6,1.4)
  if(kind==='tree'){
   const isLeaf=i%3!==0
   dust.emit(x+(rand()-.5)*.8,y+(isLeaf?1.4+rand()*2.2:rand()*.9),z+(rand()-.5)*.8,cos(ang)*sp,1.8+rand()*3.8,sin(ang)*sp,isLeaf?hue.leaf:hue.wood,isLeaf?.36:.18,.88,isLeaf?1.6:.85)
  }else{
   const isSpark=i%3!==0
   dust.emit(x+(rand()-.5)*.5,y+.35+rand()*.6,z+(rand()-.5)*.5,cos(ang)*sp*(isSpark?1.4:.7),1.4+rand()*3.6,sin(ang)*sp*(isSpark?1.4:.7),isSpark?hue.spark:hue.smoke,isSpark?.11:.42,isSpark?.95:.55,isSpark?.38:1.1)
  }
 }
}
function applyCrashShock(v,kind,spd,dmg,side=0){
 const power=clamp(spd/24,.25,1.6)
 if(kind==='pole')sfx.poleSnap(power)
 else if(kind==='tree')sfx.treeSnap(power)
 else sfx.crash(power)
 shake=Math.max(shake,clamp(spd/28,.11,.46))
 camKick=Math.max(camKick,clamp(spd/45,.06,.24))
 camRollJolt=(side||(Math.random()>.5?1:-1))*clamp(spd/110,.012,.058)
 if(crashCd<=0){
  hitstop=Math.max(hitstop,spd>14?.044:.024)
  crashCd=.16
 }
 if(v?.setDamage&&dmg>0){
  v.setDamage(v.damage+dmg,side)
 }
}
// Inspect vehicle footprint separating immovable walls/buildings from breakable poles & trees
function scanVehicleHits(x,z,yaw,v){
 if(x<150+v.s.hit||x>1440-v.s.hit||z<348+v.s.hit||z>2045-v.s.hit||height(x,z)>0)return {solid:true,props:[]}
 const seen=new Set(),hitProps=[]
 let solid=false
 const pts=[[x,z,v.s.hit]]
 const rad=v.s.track*.56+.13
 for(const i of [-1,1])pts.push([x+i*v.s.base*.49*sin(yaw),z+i*v.s.base*.49*cos(yaw),rad])
 for(const [px,pz,pr] of pts){
  const res=wallHits(px,pz,pr,0)
  if(res.solid){solid=true;break}
  for(const p of res.props)if(!seen.has(p)){seen.add(p);hitProps.push(p)}
 }
 if(!solid&&!race&&rides.some(a=>a!==v&&Math.hypot(a.x-x,a.z-z)<a.s.hit+v.s.hit))solid=true
 return {solid,props:hitProps}
}
// Each wheel presses a track into soft ground, cuts wet streaks out of puddles, throws wake & dust
function spray(v,dt,surface){
 const {base,track,r}=v.s,bike=!track,speed=Math.hypot(P.v,P.lat),slide=Math.abs(P.lat)
 const fx=-sin(P.yaw),fz=-cos(P.yaw),rx=cos(P.yaw),rz=-sin(P.yaw)
 const soft=surface==='soil'||surface==='dirt'||surface==='grass',braking=held[' ']&&speed>5
 P.wetTires=Math.max(0,(P.wetTires||0)-dt*(speed>2?1:.3))
 if(splashCd>0)splashCd=Math.max(0,splashCd-dt)
 const dryMark=soft?(surface==='grass'?.55:.85):slide>.75||braking?clamp(slide*.24+(braking?.35:0),0,.68):0
 const amount=(surfaces[surface].dust*clamp(speed/8,0,1.6)+(slide>.8?slide*(soft?9:5.5):0))*(bike?.3:1)
 let wheel=0,splashed=false
 for(const i of [-1,1])for(const j of bike?[0]:[-1,1]){
  const x=P.x+rx*track*j/2-fx*base*i/2,z=P.z+rz*track*j/2-fz*base*i/2
  const wetHit=!bike&&inPuddle(x,z)
  if(wetHit&&speed>1.5){
   P.wetTires=2.4;splashed=true
   for(let s=0;s<(speed>10?3:1);s++){
    const j1=(Math.random()-.5)*1.4,j2=(Math.random()-.5)*1.4
    dust.emit(x,r*.35,z,(-fx*speed*.18)+rx*j*1.6+j1,0.55+Math.random()*1.2,(-fz*speed*.18)+rz*j*1.6+j2,hue.water,.36,.52,.55)
   }
  }
  const wetMark=P.wetTires>0?clamp(P.wetTires*.18,0,.36):0
  tracks.add(wheel++,x,z,bike?.11:r*.66,soft?hue.mud:hue.rubber,speed>.3?Math.max(dryMark,wetMark):0)
  for(let q=amount*dt;q>Math.random();q--){
   const back=P.v*(.08+Math.random()*.16),j1=Math.random()-.5,j2=Math.random()-.5
   dust.emit(x-fx*.25+j1*.3,.14+Math.random()*.2,z-fz*.25+j2*.3,-fx*back+j1*1.7,.25+Math.random()*.95,-fz*back+j2*1.7,
    slide>.8&&!soft?hue.smoke:hue[surface],bike?.34:.55,surface==='road'?.2:.42,surface==='road'?1.1:2)
  }
 }
 if(splashed&&splashCd<=0&&speed>3){sfx.splash(clamp(speed/20,.25,1));splashCd=.42}
 // Engine steam / dark smoke rising from damaged hood!
 if(!bike&&v.damage>=40&&Math.random()<dt*(v.damage>=70?18:9)){
  const dark=v.damage>=70
  dust.emit(P.x+fx*(base*.52)+(Math.random()-.5)*.45,.95,P.z+fz*(base*.52)+(Math.random()-.5)*.45,-fx*speed*.25+(Math.random()-.5)*.8,1.3+Math.random()*.9,-fz*speed*.25+(Math.random()-.5)*.8,dark?hue.darkSmoke:hue.steam,dark?.52:.40,dark?.56:.34,1.35)
 }
 // High-speed slipstream vortex motes behind rear diffuser
 if(!bike&&speed>13&&Math.random()<dt*(speed*.9)){
  const j1=Math.random()-.5,j2=Math.random()-.5
  dust.emit(P.x-fx*(base*.65)+rx*j1*.7,.32+Math.random()*.28,P.z-fz*(base*.65)+rz*j1*.7,fx*speed*.14+j2*1.1,.35+Math.random()*.55,fz*speed*.14+j1*1.1,hue.smoke,.48,.16,.85)
 }
}
function simulate(dt){
 if(hitstop>0){hitstop-=dt;return}
 t+=dt;clock=(clock+dt/330)%24
 shake=Math.max(0,shake-dt*.72)
 camKick*=Math.exp(-9*dt)
 camRollJolt*=Math.exp(-10*dt)
 if(crashCd>0)crashCd=Math.max(0,crashCd-dt)
 updateDebris(dt)
 if(actT>0){
  actT=Math.max(0,actT-dt)
  if(!hitGiven&&actT<=actLen*.55){hitGiven=true;resolveHit()}
  if(actT===0)act=''
 }
 if(P.hp<100&&t-P.lastHit>5)P.hp=Math.min(100,P.hp+dt*12)
 if(held.w||held.a||held.s||held.d)viewing=false
 if(!viewing)reveal=Math.max(0,reveal-dt*1.18)
 // Sync camera orbit if external script/teleport changed P.yaw
 if(Math.abs(P.yaw-lastSetYaw)>1e-4){camYaw=P.yaw;lastSetYaw=P.yaw}
 const throttle=(held.w?1:0)-(held.s?1:0),turn=(held.a?1:0)-(held.d?1:0),v=vehicleNow
 let acc=0,yawRate=0,surface,steppedByPhys=false
 if(v){
  const s=v.s,drift=held.shift&&Math.abs(P.v)>3
  const speedRatio=clamp(Math.abs(P.v)/Math.max(12,s.v),0,1)
  // Responsive high-speed steering rack (sharp turn-in without giant lazy circles);
  // counter-assist only engages once slide gets big so natural slight tail-out drift feels alive.
  const maxSteer=drift?(.64/(1+speedRatio*1.05)):(.58/(1+speedRatio*1.15+speedRatio*speedRatio*1.45))
  const counterAssist=Math.abs(P.v)>6&&Math.abs(P.slip)>.16?-clamp(P.slip*(drift?.28:.18),-.14,.14):0
  const steerRate=turn!==0?(drift?8.2:7.0):(10.5+speedRatio*6.5)
  P.steer=damp(P.steer,turn*maxSteer+counterAssist,steerRate,dt)
  if(P.shiftT>0)P.shiftT=Math.max(0,P.shiftT-dt)
  if(P.shiftCd>0)P.shiftCd=Math.max(0,P.shiftCd-dt)

  // Automatic Reverse / 1st switching when nearly stopped
  if(!P.manual){
   if(P.gear>=0&&throttle<-.05&&P.v<.9)P.gear=-1
   else if(P.gear===-1&&throttle>.05&&P.v>-.9)P.gear=1
  }
  const activeThrottle=P.gear===-1?Math.max(0,-throttle):Math.max(0,throttle)
  const brake=held[' ']||(P.gear===-1?throttle>.05&&P.v<-.3:throttle<-.05&&P.v>.3)
  // Smooth brake pedal ramp (~0.15s build-up so weight shifts naturally to front tires before peak bite)
  P.brakePedal=brake?damp(P.brakePedal,1,held[' ']?14:9,dt):0
  const road=onRoad(P.x,P.z,0,true)
  surface=surfaceAt(P.x,P.z)

  // Wheel-coupled multi-gear RPM + bell-curve torque delivery + shift cut
  const gearRatio=P.gear===-1?-s.gears[0]*.9:P.gear===0?0:s.gears[P.gear-1]
  const wheelRpm=(Math.abs(P.v)/(2*pi*s.r))*60
  const coupledRpm=wheelRpm*Math.abs(gearRatio)*s.final
  const targetRpm=P.gear===0?s.idle+(s.redline-s.idle)*activeThrottle:clamp(Math.max(coupledRpm,s.idle),s.idle,s.redline)
  P.rpm=damp(P.rpm,targetRpm,14,dt)
  if(!P.manual&&P.gear>=1&&P.shiftCd<=0){
   if(P.rpm>=s.upshift&&P.gear<s.gears.length&&activeThrottle>.2){P.gear++;P.shiftT=.12;P.shiftCd=.32;camKick=Math.max(camKick,v.name==='Sports Car'?.085:.045);sfx.shift(v.name==='Sports Car',true);v.popExhaust?.()}
   else if(P.rpm<=s.downshift&&P.gear>1){P.gear--;P.shiftT=.08;P.shiftCd=.30;camKick=Math.max(camKick,v.name==='Sports Car'?.06:.03);sfx.shift(v.name==='Sports Car',false);v.popExhaust?.(.10)}
  }
  const dmgDrag=v.damage>80?.85:1
  const tMult=P.shiftT>0||P.gear===0?0:torqueAt(s,P.rpm)*dmgDrag
  const gearBoost=P.gear>0?(1+.18*Math.max(0,(s.gears[P.gear-1]/s.gears[0])-.35)):1
  const dir=P.gear===-1?-1:1
  const drag=.12+s.drag*P.v*P.v+(road?0:.045*Math.abs(P.v))+(drift?.65:0)
  acc=brake?(Math.abs(P.v)>.05?-Math.sign(P.v)*s.brake:0):dir*activeThrottle*s.acc*tMult*gearBoost
  P.longG=damp(P.longG,acc/9.81,8,dt)

  if(v.phys){
   // REAL 3D rigidbody cannon-es RaycastVehicle step!
   const prevX=P.x,prevZ=P.z
   const sGrip=road?1:(surface==='hard'?.92:surface==='grass'?.68:.62)
   v.phys.step(dt,{engineAccel:brake?0:acc,brake,steer:P.steer,turning:turn!==0,drift,surfaceGrip:sGrip,bump:surfaces[surface].bump,maxSpeed:s.v,brakeRate:s.brake*P.brakePedal,engineBrake:P.gear>0?.42:.25})
   const st=v.phys.getState()
   // Smart destructible collision: poles & fast tree hits smash right through; solid walls bounce & crunch
   const hits=scanVehicleHits(st.x,st.z,st.yaw,v)
   const wv=v.phys.chassisBody.velocity
   const wSpd=Math.hypot(wv.x,wv.z)
   if(!hits.solid&&hits.props.length===0){
    P.x=st.x;P.z=st.z;P.yaw=st.yaw;P.v=st.vFwd;P.lat=st.vLat
   }else if(!hits.solid&&hits.props.length>0&&hits.props.every(p=>p.kind==='pole'?wSpd>=3.2:wSpd>=10.5)){
    let hitTree=false,keep=1,totDmg=0,side=0
    for(const p of hits.props){
     smashProp(p,wv.x,wv.z)
     const relX=(p.x-st.x)*cos(st.yaw)-(p.z-st.z)*sin(st.yaw)
     side=relX>=0?1:-1
     if(p.kind==='tree'){
      hitTree=true;keep=Math.min(keep,v.name==='Campus Bus'?.85:v.name==='SUV'?.75:.66)
      totDmg+=Math.round(clamp(wSpd*.95,18,32))
      emitCrashFX(p.x,.8,p.z,'tree',wSpd/18)
     }else{
      keep=Math.min(keep,v.name==='Campus Bus'?.94:v.name==='SUV'?.90:.86)
      totDmg+=Math.round(clamp(wSpd*.45,8,16))
      emitCrashFX(p.x,.9,p.z,'pole',wSpd/18)
     }
    }
    const yawKick=side*(hitTree?.32:.14)
    v.phys.dampSpeed(keep,yawKick)
    v.phys.jolt(0,0,hitTree?.9:.45,hitTree?.45:.20,side*(hitTree?.35:.15))
    const ns=v.phys.getState()
    P.x=ns.x;P.z=ns.z;P.yaw=ns.yaw;P.v=ns.vFwd;P.lat=ns.vLat
    applyCrashShock(v,hitTree?'tree':'pole',wSpd,totDmg,side)
   }else{
    if(wSpd>2){
     const side=(Math.random()>.5?1:-1)
     emitCrashFX(st.x-sin(st.yaw)*(v.s.base*.45),.65,st.z-cos(st.yaw)*(v.s.base*.45),'wall',wSpd/18)
     applyCrashShock(v,'wall',wSpd,Math.round(clamp(wSpd*1.3,6,34)),side)
     v.phys.stopAt(prevX,prevZ,.24,side*clamp(wSpd*.03,.08,.45))
     v.phys.jolt(0,0,.35+clamp(wSpd*.04,0,.9),clamp(wSpd*.03,0,.4),side*.2)
    }else v.phys.stopAt(prevX,prevZ,.18)
    P.x=prevX;P.z=prevZ;P.v=st.vFwd*-.22;P.lat=st.vLat*-.22
   }
   P.impact=st.impact||0
   if(P.impact>.32)shake=Math.max(shake,P.impact*.065)
   P.slip=damp(P.slip,Math.atan2(P.lat,Math.max(4,Math.abs(P.v))),6,dt)
   v.syncPhys(v.phys.getState())
   yawRate=(st.yaw-camYaw)*0
   camYaw=P.yaw;lastSetYaw=P.yaw;steppedByPhys=true
   if(!drag)look=damp(look,0,Math.abs(P.v)>.8?3.2:0,dt)
  }else{
   const next=P.v+dt*acc
   P.v=brake&&(Math.abs(P.v)<=.05||P.v*next<=0)?0:Math.sign(next)*clamp(Math.abs(next)-drag*dt,0,next<0?12:s.v)
   const lateral=(road?9.6:6.9)/Math.max(1,Math.abs(P.v)*.62)
   const weightTransfer=brake?1.12:1
   yawRate=clamp(Math.tan(P.steer)*P.v/s.base,-lateral,lateral)*(drift?1.72:weightTransfer)
   const turned=yawRate*dt,c=cos(turned),n=sin(turned)
   P.yaw+=turned;camYaw=P.yaw;lastSetYaw=P.yaw
   ;[P.v,P.lat]=[P.v*c-P.lat*n,P.v*n+P.lat*c]
   P.lat*=Math.exp(-(drift?1.1:surfaces[surface].grip)*dt)
   P.slip=damp(P.slip,Math.atan2(P.lat,Math.max(4,Math.abs(P.v))),5,dt)
   if(!drag)look=damp(look,0,Math.abs(P.v)>.8?3:0,dt)
  }
 }else if(!ballShot){
  // TRUE GTA-STYLE CAMERA-RELATIVE 360° MOVEMENT ON FOOT!
  const strafe=(held.d?1:0)-(held.a?1:0)
  const fwdX=-sin(camYaw),fwdZ=-cos(camYaw)
  const rgtX=cos(camYaw),rgtZ=-sin(camYaw)
  let mx=fwdX*throttle+rgtX*strafe
  let mz=fwdZ*throttle+rgtZ*strafe
  const mLen=Math.hypot(mx,mz)
  const maxWalk=swim?2.35:held.shift||run?6.8:3.65
  if(mLen>.01){
   mx/=mLen;mz/=mLen
   const wantYaw=Math.atan2(-mx,-mz)
   const diff=Math.atan2(sin(wantYaw-P.yaw),cos(wantYaw-P.yaw))
   P.yaw+=diff*(1-Math.exp(-13*dt))
   lastSetYaw=P.yaw
   if(!indoor&&!fp&&!drag&&P.pitch===.145)P.pitchTarget=-.14
   P.v=damp(P.v,maxWalk,14,dt)
   const X=P.x+mx*P.v*dt,Z=P.z+mz*P.v*dt
   if(ok(X,Z)){P.x=X;P.z=Z}
   else if(ok(P.x,Z))P.z=Z
   else if(ok(X,P.z))P.x=X
  }else{
   P.v=damp(P.v,0,14,dt)
  }
  if(P.pitchTarget!=null&&!drag&&!fp&&!indoor)P.pitch=damp(P.pitch,P.pitchTarget,2.4,dt)
  steppedByPhys=true
 }else P.v=0
 if(!steppedByPhys){
  const X=P.x-(sin(P.yaw)*P.v-cos(P.yaw)*P.lat)*dt,Z=P.z-(cos(P.yaw)*P.v+sin(P.yaw)*P.lat)*dt
  if(ok(X,Z)){P.x=X;P.z=Z}
  else if(v){if(Math.abs(P.v)>2)ping(82);P.v*=-.18;P.lat*=-.18}
  else if(ok(P.x,Z))P.z=Z
  else if(ok(X,P.z))P.x=X
 }
 function ok(x,z){
  if(indoor)return rooms.canWalk(x,z)
  if(!free(x,z,v?v.s.hit:.33,!!v))return false
  if(v){
   for(let i of [-1,1])if(!free(x+i*v.s.base*.49*sin(P.yaw),z+i*v.s.base*.49*cos(P.yaw),v.s.track*.56+.13,true))return false
   // Personal vehicles parked during free roam are off the course until the sprint ends.
   return !!race||!rides.some(a=>a!==v&&Math.hypot(a.x-x,a.z-z)<a.s.hit+v.s.hit)
  }
  return height(x,z)-P.y<.65
 }
 swim=indoor?.type==='swim'&&Math.abs(P.x)<8&&Math.abs(P.z)<12.5
 if(lap&&swim&&P.z<=-12.15){lap=0;award('Swim 25 m',30)}
 if(!swim)lap=0
 const ground=indoor?0:height(P.x,P.z)
 P.vy-=9.81*dt;P.y+=P.vy*dt
 if(P.y<=ground||swim){P.vy=0;P.y=ground}
 const before=P.walk
 P.walk+=dt*(swim?4.3:v?.name==='Bicycle'?P.v*2.7:Math.abs(P.v)*2.4)
 if(!v&&Math.floor(before/pi)!==Math.floor(P.walk/pi))ping(swim?220:96,.09,.024,'triangle')
 if(v){
  const brakingNow=held[' ']||(P.gear===-1?(held.w&&!held.s)&&P.v<-.3:(held.s&&!held.w)&&P.v>.3)
  Object.assign(v,{x:P.x,z:P.z,angle:P.yaw})
  if(!v.phys){v.root.position.set(P.x,.058,P.z);v.root.rotation.y=P.yaw}
  v.update(dt,P.v,P.steer,acc,siren,t,surfaces[surface].bump,P.v*yawRate,brakingNow)
  spray(v,dt,surface)
  advanceSprint(dt)
 }
 if(traffic){
  const darkT=clamp(Math.max((clock-17.35)/1.45,(6.95-clock)/1.1),0,1)
  const pvx=v?.phys?v.phys.chassisBody.velocity.x:-sin(P.yaw)*P.v
  const pvz=v?.phys?v.phys.chassisBody.velocity.z:-cos(P.yaw)*P.v
  traffic.update(dt,P.x,P.z,camera.position.x,camera.position.y,camera.position.z,perf?160+115*perf.reach:275,lampsOn??darkT>.05,!!indoor,(c,spd)=>{
   if(!trip&&spd>2.5){
    sfx.horn(c.kind)
    emitCrashFX((P.x+c.x)*.5,.7,(P.z+c.z)*.5,'wall',spd/18)
    applyCrashShock(v,'wall',spd,Math.round(clamp(spd*.95,8,28)),(Math.random()>.5?1:-1))
    v?.phys?.dampSpeed(.72,(Math.random()>.5?1:-1)*.25)
   }
  },occluded,pvx,pvz)
 }
 accompany(dt)
 dust.update(dt)
 // Interactive crowd AI: walking, boxing retaliation, fleeing, KO knockdown & recovery
 for(const c of crowd){
  if(c.hitT>0)c.hitT=Math.max(0,c.hitT-dt)
  if(c.stun>0)c.stun=Math.max(0,c.stun-dt)
  if(c.vx||c.vz){
   const nx=c.root.position.x+c.vx*dt,nz=c.root.position.z+c.vz*dt
   if(!indoor&&free(nx,nz,.35)){c.root.position.x=nx;c.root.position.z=nz}
   c.vx*=Math.exp(-8*dt);c.vz*=Math.exp(-8*dt)
   if(Math.hypot(c.vx,c.vz)<.05)c.vx=c.vz=0
  }
  if(c.state==='ko'){
   c.koT-=dt
   if(c.koT<=0){c.state='walk';c.hp=100;c.act='';c.bar.setHp(1)}
  }else if((c.state==='fight'||c.state==='flee')&&!indoor){
   const dx=P.x-c.root.position.x,dz=P.z-c.root.position.z,d=Math.hypot(dx,dz)
   if(d>28||vehicleNow){c.state='walk';c.hp=100;c.bar.setHp(1);continue}
   c.fightCd=Math.max(0,(c.fightCd||0)-dt)
   if(c.state==='flee'){
    const nx=c.root.position.x-dx/(d||1)*3.6*dt,nz=c.root.position.z-dz/(d||1)*3.6*dt
    if(free(nx,nz,.35)){c.root.position.x=nx;c.root.position.z=nz}
    c.yaw=Math.atan2(dx,dz)
   }else if(c.stun<=0){
    c.yaw=Math.atan2(-dx,-dz)
    if(d>1.55){
     const nx=c.root.position.x+dx/(d||1)*2.5*dt,nz=c.root.position.z+dz/(d||1)*2.5*dt
     if(free(nx,nz,.35)){c.root.position.x=nx;c.root.position.z=nz}
     c.act=''
    }else if(c.fightCd<=0){
     c.act='cross';c.hitT=.32;c.fightCd=1.15+rand()*.6
     const blocked=!!held.k
     const dmg=blocked?3:11
     P.hp=Math.max(0,P.hp-dmg);P.lastHit=t;shake=blocked?.03:.08;punchSfx(!blocked)
     if(blocked)toast('Blocked!')
     else if(P.hp<=0){P.hp=100;c.state='walk';c.hp=100;c.bar.setHp(1);toast('Knocked down! Catch your breath')}
    }
   }
  }
 }
 for(let gate of gates){
  gate.gate.rotation.x=damp(gate.gate.rotation.x,gate.angle||0,6,dt)
  if(gate.until<t&&dist(gate)>1.75)gate.wall.open=false
 }
 ballUpdate(dt)
}

const headlight=new T.SpotLight(0xffedc2,0,58,.64,.52,1.35)
scene.add(headlight,headlight.target)
// Dynamic pooled practical streetlamps (nearest 3 only = half the forward light loop cost across every pixel)
const streetLights=Array.from({length:3},()=>{const l=new T.PointLight(0xffc67d,0,30,1.7);scene.add(l);return l})
const strobeLight=new T.PointLight(0xff2014,0,22,1.8)
scene.add(strobeLight)
const bestLampIdx=new Int32Array(3),bestLampDist=new Float32Array(3)
const marker=group(campus)
const arch=group(campus)
const gateLight=new T.MeshBasicMaterial({color:new T.Color(3,1.15,.04)})
for(const side of [-1,1]){
 box(arch,gateLight,side*4.4,2.1,0,.12,4.2,.18)
 for(let n=0;n<3;n++)box(arch,gateLight,side*(4.4-n*.35),.11,0,.22,.06,1.4)
}
box(arch,gateLight,0,4.2,0,8.92,.12,.18)
const beacon=new T.MeshBasicMaterial({color:0xff9b22,transparent:true,opacity:.92})
ring(marker,beacon,0,.115,0,2.25,.072).rotation.x=pi/2
const arrow=new T.Mesh(new T.ConeGeometry(.57,1,6),beacon)
arrow.rotation.z=pi;marker.add(arrow)
let smoothRoll=0
function graphics(){
 const v=vehicleNow,cart=v?.name==='E-cart',bike=v?.name==='Bicycle',van=v?.name==='Ambulance',bus=v?.name==='Campus Bus',closed=van||bus||v?.name==='Sports Car'||v?.name==='SUV'||v?.name==='Sedan'
 const dest=destination()
 arch.visible=!!race
 if(race){
  const next=course[race.index+1]||dest,prev=course[race.index-1]||{x:960,z:650}
  arch.position.set(dest.x,0,dest.z)
  arch.rotation.y=Math.atan2(next.x-prev.x,next.z-prev.z)
 }
 marker.visible=!!dest
 if(dest){
  marker.position.set(dest.x,0,dest.z)
  arrow.position.y=2.65+.27*sin(t*3)
 }
 // lamps come on as the light fades; L overrides them
 const dark=clamp(Math.max((clock-17.35)/1.45,(6.95-clock)/1.1),0,1),lamps=lampsOn??dark>.05,power=Math.max(dark,.36)
 headlight.intensity=v&&lamps?(bike?85:265)*power:0
 const braking=!!v&&(held[' ']||P.v*((held.w?1:0)-(held.s?1:0))<-.2)
 for(const r of rides){
  for(const b of r.beams)b.visible=r===v&&lamps&&!fp
  r.lamps(r===v&&lamps,r===v&&braking)
 }
 beamLight(t,.08+.46*dark)
 if(v&&lamps){
  const offset=van?2.58:bike?.74:1.71
  headlight.position.set(P.x-sin(P.yaw)*offset,1.07,P.z-cos(P.yaw)*offset)
  headlight.target.position.set(P.x-sin(P.yaw)*17,0,P.z-cos(P.yaw)*17)
 }
 // Live ambulance red/blue strobe light casting coloured reflections across wet roads & buildings
 if(siren&&rides[2]){
  const side=Math.floor(t*6)%2
  strobeLight.color.set(side?0xff2416:0x1a8cff)
  strobeLight.intensity=!indoor?(26+dark*36):0
  strobeLight.position.set(rides[2].x,3.3,rides[2].z)
 }else strobeLight.intensity=0
 // Zero-GC nearest 3 streetlamp PointLights active after dusk
 if(!indoor&&dark>.06&&lampSpots.length){
  bestLampDist[0]=bestLampDist[1]=bestLampDist[2]=85*85
  bestLampIdx[0]=bestLampIdx[1]=bestLampIdx[2]=-1
  const cx=camera.position.x,cz=camera.position.z
  for(let i=0;i<lampSpots.length;i++){
   const p=lampSpots[i],d=(p[0]-cx)*(p[0]-cx)+(p[2]-cz)*(p[2]-cz)
   if(d<bestLampDist[0]){bestLampDist[2]=bestLampDist[1];bestLampIdx[2]=bestLampIdx[1];bestLampDist[1]=bestLampDist[0];bestLampIdx[1]=bestLampIdx[0];bestLampDist[0]=d;bestLampIdx[0]=i}
   else if(d<bestLampDist[1]){bestLampDist[2]=bestLampDist[1];bestLampIdx[2]=bestLampIdx[1];bestLampDist[1]=d;bestLampIdx[1]=i}
   else if(d<bestLampDist[2]){bestLampDist[2]=d;bestLampIdx[2]=i}
  }
  for(let i=0;i<3;i++){
   const idx=bestLampIdx[i]
   if(idx>=0){const p=lampSpots[idx];streetLights[i].position.set(p[0],p[1],p[2]);streetLights[i].intensity=42*dark}else streetLights[i].intensity=0
  }
 }else for(let i=0;i<3;i++)streetLights[i].intensity=0
 const speedNorm=v?clamp(Math.abs(P.v)/Math.max(15,v.s.v),0,1):0
 const a=(v?P.yaw+look+clamp(P.slip*.42,-.32,.32)+P.steer*speedNorm*.09:camYaw),bounce=v&&!v.phys?v.body.position.y:0
 const x=P.x-(cart?.27:0)*cos(P.yaw)+(cart?.14:bike?.13:0)*sin(P.yaw)
 const z=P.z+(cart?.27:0)*sin(P.yaw)+(cart?.14:bike?.13:0)*cos(P.yaw)
 player.root.position.set(x,P.y+.055+bounce,z);player.root.rotation.y=P.yaw
 player.root.visible=!fp&&!closed
 const pAct=actT>0?act:(held.k&&!v&&!indoor&&!swim?'block':'')
 const pActP=actLen>0?1-actT/actLen:0
 player.pose(P.walk,P.v,swim?'swim':v?.name,bike?v.body.rotation.z:0,pAct,pActP)
 shadow.visible=!swim;shadow.position.set(P.x,P.y+.078,P.z)
 // in the e-cart the other character rides beside you
 partner.root.visible=!v||cart
 if(cart){
  partner.root.position.set(P.x+.27*cos(P.yaw)+.14*sin(P.yaw),P.y+.055+bounce,P.z-.27*sin(P.yaw)+.14*cos(P.yaw));partner.root.rotation.y=P.yaw
  partner.pose(0,0,'E-cart')
 }else if(!v){
  partner.root.position.set(companion.x,companion.y+.055,companion.z);partner.root.rotation.y=companion.yaw
  partner.pose(companion.walk,companion.v)
 }
 partner.tag.visible=!cart&&camera.position.distanceTo(partner.root.position)>3.2
 const reach=perf.reach
 const crowdRange=28+42*reach
 for(let c of crowd){
  const dx=c.root.position.x-P.x,dz=c.root.position.z-P.z
  c.root.visible=!indoor&&(dx*dx+dz*dz)<crowdRange*crowdRange&&!occluded(camera.position.x,camera.position.y,camera.position.z,c.root.position.x,1.2,c.root.position.z)
  if(!c.root.visible)continue
  if(c.state==='ko'){
   c.pose(t,0,'',c.lean||0,'ko',1);continue
  }
  if(c.state==='fight'||c.state==='flee'){
   c.root.rotation.y=c.yaw
   const a=c.hitT>0?c.act:''
   c.pose(t*3.6,c.state==='flee'?3.6:0,c.state==='fight'&&!a?'fight':'',0,a,c.hitT>0?1-c.hitT/.32:0)
   continue
  }
  const step=t*c.rate+c.ph
  const X=c.x+Math.sin(step)*c.span
  if(c.oat){
   const [x,z]=local(X,c.z)
   c.root.position.set(x,.06,z)
  }else c.root.position.x=X
  c.root.rotation.y=(cos(step)>0?-pi/2:pi/2)+(c.oat?angle:0)
  c.pose(t*3.7,1.87)
 }
 const gap=fp?0:v?bike?4.25:bus?12.8:van?8.4:v.name==='SUV'?7.2:v.name==='Sports Car'?6.1:6.4:indoor?3.95:4.18
 const eye=P.y+(swim?.62:bus?2.85:van?1.93:v?.name==='SUV'?1.85:cart?1.64:fp?1.68:indoor?1.34:1.68)
 let travel=gap
 // the camera has a little weight: it swings and settles instead of snapping, but never passes through a wall
 const beat=clamp(t-chase.at,0,.1);chase.at=t
 const swing=Math.atan2(sin(a-chase.yaw),cos(a-chase.yaw))
 chase.yaw=v&&!drag&&Math.abs(swing)<1.4?chase.yaw+swing*(1-Math.exp(-11*beat)):a
 const view=chase.yaw,dx=sin(view)*cos(P.pitch),dz=cos(view)*cos(P.pitch)
 const blocks=rooms.obstacles
 if(gap)for(let d=.2;d<=gap;d+=.18){
  const X=P.x+dx*d,Z=P.z+dz*d,Y=eye-sin(P.pitch)*d
  if((indoor&&(Math.abs(X)>rooms.bounds.x-.35||Math.abs(Z)>rooms.bounds.z-.35))||
  (indoor&&blocks.some(b=>Y<b.h&&Math.abs(X-b.x)<b.w+.14&&Math.abs(Z-b.z)<b.d+.14))||
  (!indoor&&(blocked(X,Z,.16,Y)||height(X,Z)>Y-.14))){travel=d-.19;break}
 }
 chase.gap=travel<chase.gap?travel:damp(chase.gap,travel,6,beat);travel=chase.gap
 // Dynamic camera feel: layered speed rumble, offroad chatter, gearshift kick & crash jolt!
 const surf=v?surfaceAt(P.x,P.z):'road'
 const vibAmp=v&&!fp&&speedNorm>.20?Math.pow(speedNorm,1.85)*(surf==='road'?.026:.054):0
 const vibX=vibAmp*(Math.cos(t*43)*.62+Math.sin(t*19)*.28)
 const vibY=vibAmp*(Math.sin(t*31)+Math.sin(t*57)*.52)
 const sx=(shake>0?(Math.random()-.5)*shake:0)+vibX
 const sy=(shake>0?(Math.random()-.5)*shake:0)+vibY-camKick*.18
 const sz=camKick*.28
 const wantCamY=Math.max(.38,eye-sin(P.pitch)*travel)
 chase.y=v&&!fp?damp(chase.y,wantCamY,11,beat):wantCamY
 camera.position.set(P.x+dx*(travel+sz)+sx,chase.y+sy,P.z+dz*(travel+sz))
 player.root.visible&&=travel>2.15
 if(fp&&v){
  camera.position.x-=sin(P.yaw)*(van?2.56:cart?1.49:.49)
  camera.position.z-=cos(P.yaw)*(van?2.56:cart?1.49:.49)
 }
 const vibRoll=vibAmp*(Math.sin(t*27)*.18)
 const targetRoll=v&&!postcard&&!fp?clamp(-P.slip*.045,-.04,.04)+camRollJolt+vibRoll:0
 const accelPitch=v&&!postcard&&!fp?clamp(-P.longG*.014,-.028,.028):0
 smoothRoll=damp(smoothRoll,targetRoll,10,beat)
 camera.rotation.order='YXZ';camera.rotation.set(P.pitch+accelPitch,view,smoothRoll,'YXZ')
 const blend=reveal*reveal*(3-2*reveal)
 if(blend>0){
  camera.position.lerp(introPos.set(...views[0].slice(1,4)),blend)
  camera.rotation.set(P.pitch*(1-blend),view+(angle-view)*blend,0,'YXZ')
  if(blend>.7){player.root.visible=false;shadow.visible=false;partner.root.visible=false}
 }
 chase.fov=damp(chase.fov,62+(v?speedNorm*speedNorm*12:0),6,beat)
 camera.fov=blend>.99?views[0][6]:chase.fov+10*blend;camera.updateProjectionMatrix()
 if(postcard){
  const [name,X,Y,Z,yaw,pitch,fov]=postcard
  camera.position.set(X,Y,Z);camera.rotation.set(pitch,yaw,0,'YXZ')
  camera.fov=fov;camera.updateProjectionMatrix();player.root.visible=false;shadow.visible=false;partner.root.visible=false
  light(X,Z,clock,indoor,t,!!renderer,42,!!renderer)
 }else light(P.x,P.z,clock,indoor,t,!!renderer,42,!!renderer)
 if(!indoor){
  const cull=postcard?620:150+115*reach
  for(let i=0;i<fixed.children.length;i++){
   const o=fixed.children[i],b=o.boundingSphere||o.geometry?.boundingSphere
   if(b)o.visible=b.center.distanceTo(camera.position)-b.radius<cull
  }
  for(let i=0;i<rides.length;i++){
   const r=rides[i]
   r.root.visible=r===v||(!race&&Math.hypot(r.x-camera.position.x,r.z-camera.position.z)<cull&&!occluded(camera.position.x,camera.position.y,camera.position.z,r.x,1.4,r.z))
  }
  flora.update(camera.position,postcard?620:110+135*reach,t,renderer?48*reach:-Infinity)
 }else for(let i=0;i<rides.length;i++)rides[i].root.visible=false
 if(!indoor){
  // Keep pedestrians immediately in front of the chase lens out of the shot.
  for(const c of crowd){
   if(!c.root.visible)continue
   const p=c.root.position,eye=camera.position
   if(Math.abs(p.y+1-eye.y)<2 && (p.x-eye.x)**2+(p.z-eye.z)**2<2.2**2)c.root.visible=false
  }
  updateCrowd(camera,perf.inH)
 }
 if(!renderer){
  if(controls.viewCanvas)software3D(controls.viewCanvas,scene,camera,postcard?420:128,perf.inW,perf.inH,fixed)
  return
 }
 surfaceState.on.value=1
 grass.mesh.visible=!indoor
 if(grass.mesh.visible)grass.update(camera.position)
 if(indoor)rooms.waves(t)
 const hour=clock,warm=indoor?0:golden(hour),day=clamp(Math.min(hour-5.5,19.4-hour),0,1),nightAmt=indoor?0:clamp(1-day*1.22,0,1)
 dust.points.visible=!indoor
 const {inW,inH}=perf
 dust.view(inH,camera.fov,dustLight.copy(noon).lerp(amber,warm).lerp(dusky,indoor?0:1-day))
 const mirOn=!indoor
 if(mirOn){
  reflectList||=[...fixed.children,...flora.meshes]
  reflect(scene,camera,reflectList,t,true,[grass.mesh,dust.points],reach)
 }else reflect(scene,camera,[],t,false)
 const sharpAmt=.11+(1-perf.scale)*.12
 focus.set(P.x,1,P.z,van?4.3:cart?2.9:1.7)
 post(scene,camera,{focus,speed:v&&!postcard?Math.abs(P.v):0,warm,time:t,night:nightAmt,dof:postcard?.36:0,inW,inH,sharpness:sharpAmt})
}
function hud(){
 if(vehicleNow){
  const surf=surfaceAt(P.x,P.z)
  const offroad=surf==='soil'||surf==='dirt'||surf==='grass'
  const thr=(held.w?1:0)-(held.s?1:0)
  const braking=held[' ']||(P.gear===-1?thr>.05&&P.v<-.3:thr<-.05&&P.v>.3)
  sfx.updateVehicle(vehicleNow,{rpm:P.rpm,speed:P.v,throttle:Math.abs(thr),slip:P.slip,braking,offroad,siren,paused:!!screen||!!postcard,time:t})
 }else sfx.updateVehicle(null,{})
 if(screen||postcard)return
 const near=indoor||nearestPlace()
 if(follow&&!indoor&&dist(follow)<4)follow=null
 const dest=destination()
 hudState.patch({
  time:[Math.floor(clock),Math.floor(clock*60)%60].map(n=>('0'+n).slice(-2)).join(':'),
  xp:data.xp,hp:Math.max(0,P.hp),hero:leaders[data.hero],inside:!!indoor,
  prompt:lap&&swim?null:context()?.[0],
  aim:ballShot?.aim&&Math.abs(ballShot.power-.5)<.057,
  toast:performance.now()>toastUntil?null:hudState.get().toast,
  vehicle:vehicleNow?.name,speed:Math.round(Math.abs(P.v)*3.6),damage:vehicleNow?.damage||0,
  gear:P.gear===-1?'R':P.gear===0?'N':'G'+P.gear,manual:P.manual,
  rpm:vehicleNow?Math.round(clamp((P.rpm-vehicleNow.s.idle)/(vehicleNow.s.redline-vehicleNow.s.idle),0,1)*100):0,
  stats:showPerf?perf.stats():null,
  zone:indoor?indoor.name:(Math.hypot(P.x-roboPark[0],P.z-1176)<32?'Robo Park':dist(near)<36?near.name:'Campus Road'),
  objective:indoor?'Leave building ×':dest?dest.name+' · '+Math.round(dist(dest))+' m':null,
  sprint:race?{index:race.index,total:course.length,time:race.elapsed.toFixed(2)}:null,
  angle:dest?Math.atan2(dest.x-P.x,P.z-dest.z)+P.yaw:0,
  mapTick:++mapTick
 })
}
function nearestPlace(){
 let best=places[0],bestD=1e12
 for(let i=0;i<places.length;i++){
  const p=places[i],d=(p.x-P.x)*(p.x-P.x)+(p.z-P.z)*(p.z-P.z)
  if(d<bestD){bestD=d;best=p}
 }
 return best
}
function changePlayer(){
 for(const p of [player,partner])if(p)scene.remove(p.root)
 const other=otherHero()
 player=leader(scene,data.hero,data.outfit[data.hero]);partner=leader(scene,other,data.outfit[other])
 partner.tag=nameTag(other);partner.root.add(partner.tag);shade(partner.root,0,.012,0,1.3,.9)
}
async function loadingStage(label){
 loading.patch({label})
 await new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)))
}
async function boot(){
 await loadingStage('Loading textures…')
 await loadTextures()
 await loadingStage('Building campus…')
 makeCampus();changePlayer();regroup()
 traffic=createTraffic(campus)
 dust=createDust(scene);tracks=createTracks(campus)
 if(renderer){
  post=createPost();grass=createGrass(campus,surfaceAt)
 }
 perf=createPerfManager(renderer,camera,sun)
 if(!renderer)hudState.patch({cpuWarning:gpuFallback||'Software 3D active — enable Graphics Acceleration in browser settings for GPU rendering.'})
 addEventListener('resize',perf.onResize)
 addEventListener('visibilitychange',perf.reset)
 shadow=shade(scene,0,.09,0,1.5,1.1)
 rides.push(
  vehicle(campus,'E-cart',...local(-8,-3),angle-1.1),
  vehicle(campus,'Bicycle',...local(8,-2),angle+1.02),
  vehicle(campus,'Ambulance',1003,637,pi+.18),
  vehicle(campus,'Sports Car',...local(-10,-12),angle+.25),
  vehicle(campus,'SUV',952,580,pi),
  vehicle(campus,'Sedan',846,892,pi/2),
  vehicle(campus,'Campus Bus',960,440,pi)
 )
 // Optionally upgrade procedural meshes to real .glb models placed in assets/models/ (http(s) only)
 for(const r of rides)tryEnhanceVehicle(r)
 tryEnhanceCharacter(data.hero,1.9).then(g=>{if(g&&player){player.root.children.forEach(c=>c.visible=false);player.root.add(g.root)}})
 for(let i=0;i<36;i++){
  const palette=[0x2c567d,0xbb4e35,0xebe4d4,0x2e423d,0x6e3a52,0xc77d24,0x1f252d,0x496d38]
  const c=student(campus,palette[i%palette.length],i%6)
  c.oat=i<14;c.x=i<14?(i%2?1:-1)*(10+rand()*8):i<28?613+rand()*102:948+rand()*26
  c.z=i<14?-6-rand()*10:i<28?1224+rand()*8:560+rand()*260;c.span=i<14?3.5:18;c.ph=rand()*6;c.rate=1.35/c.span
  c.hp=100;c.state='walk';c.act='';c.hitT=0;c.stun=0;c.vx=0;c.vz=0;c.fightCd=0;c.koT=0;c.lean=(rand()-.5)*.4
  c.bar=hpSprite();c.root.add(c.bar)
  const [x,z]=i<14?local(c.x,c.z):[c.x,c.z]
  c.root.position.set(x,.056,z)
  shade(c.root,0,.012,0,1.35,.8);crowd.push(c)
 }
 updateCrowd=instanceCrowd(campus,crowd)
 await loadingStage('Entering campus…')
 let last=performance.now(),lastHUD=0
 function tick(now){
  let wallDt=(now-last)/1000
  let dt=Math.min(.1,Math.max(0,wallDt));last=now
  if(!screen){
   while(!postcard&&dt>0){let d=Math.min(dt,1/90);simulate(d);dt-=d}
   graphics()
   perf.tick(wallDt)
  }else perf.reset()
  if(now-lastHUD>65){hud();lastHUD=now}
  requestAnimationFrame(tick)
 }
 tick(last);hud();loading.set(null)
}
boot().catch(e=>{fail(e.message||'Could not load campus');console.error(e)})
