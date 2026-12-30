// Lightweight ambient campus AI traffic cruising real OpenStreetMap avenues.
// Zero cannon-es cost + low-draw-call batched silhouettes + dynamic headlights/brake lights + polite player yield.
import {T,group,soft,box,cyl,shade,batch,pi,sin,cos,clamp} from './engine'
import {finish} from './materials'
import osm from './osm-map.json'

const ROUTES=[
 {id:18457, speed:10.5, kind:'Sedan',   color:0x29446e, offset:1.9},
 {id:18460, speed:9.5,  kind:'SUV',     color:0xe5e6e1, offset:2.0},
 {id:54489, speed:10.0, kind:'Sedan',   color:0x8e2228, offset:1.9},
 {id:24623, speed:9.2,  kind:'Sedan',   color:0x4a5058, offset:2.1},
 {id:50022, speed:10.8, kind:'SUV',     color:0x24342d, offset:1.9},
 {id:24605, speed:9.6,  kind:'E-cart',  color:0xe8891e, offset:1.6},
 {id:52789, speed:10.4, kind:'Sedan',   color:0xc9c4b8, offset:1.9},
 {id:55836, speed:15.5, kind:'Bus',     color:0xe6ad16, offset:2.7},
 {id:55836, speed:16.5, kind:'Sedan',   color:0x1b2636, offset:-2.7, reverse:true},
 {id:70953, speed:13.0, kind:'SUV',     color:0x8c442d, offset:2.1},
]

function buildSegs(pts){
 const segs=[];let total=0
 for(let i=1;i<pts.length;i++){
  const [ax,az]=pts[i-1],[bx,bz]=pts[i],dx=bx-ax,dz=bz-az,len=Math.hypot(dx,dz)
  if(len<1)continue
  segs.push({ax,az,dx:dx/len,dz:dz/len,len,start:total,end:total+len})
  total+=len
 }
 return {segs,total}
}

function sampleRoute(route,dist,offset){
 const s=route.segs.find(q=>dist>=q.start&&dist<=q.end)||route.segs[route.segs.length-1]
 const u=clamp((dist-s.start)/s.len,0,1)
 // Right-hand lane normal relative to direction of travel
 const rx=-s.dz,rz=s.dx
 const x=s.ax+s.dx*(u*s.len)+rx*offset
 const z=s.az+s.dz*(u*s.len)+rz*offset
 const yaw=Math.atan2(-s.dx,-s.dz)
 return {x,z,yaw}
}

export function createTraffic(parent){
 const blackMat=new T.MeshStandardMaterial({color:0x17181c,roughness:.88})
 const glassMat=new T.MeshPhysicalMaterial({color:0x142836,roughness:.04,metalness:.08,clearcoat:1,envMapIntensity:1.7})
 const rimMat=new T.MeshStandardMaterial({color:0xb5bfc4,metalness:.85,roughness:.22})
 const cars=[]

 ROUTES.forEach((cfg,idx)=>{
  const pts=osm.roads[cfg.id]
  if(!pts||pts.length<2)return
  const route=buildSegs(pts)
  if(route.total<30)return

  const root=group(parent),body=group(root)
  const paint=finish(new T.MeshPhysicalMaterial({color:cfg.color,roughness:.28,metalness:.46,clearcoat:1,clearcoatRoughness:.035,envMapIntensity:1.95}),'carpaint',{local:true})
  const lens=new T.MeshBasicMaterial({color:0xfff2d2})
  const tail=new T.MeshBasicMaterial({color:0x9c1610})

  const isBus=cfg.kind==='Bus',isSuv=cfg.kind==='SUV',isCart=cfg.kind==='E-cart'
  const L=isBus?8.6:isCart?3.1:isSuv?4.6:4.45
  const W=isBus?2.35:isCart?1.52:isSuv?2.04:1.90
  const H=isBus?2.35:isCart?1.55:isSuv?1.45:1.18
  const r=isBus?.46:isCart?.25:isSuv?.40:.33
  const base=L*.60,track=W*.86

  shade(root,0,.025,0,W*1.65,L*1.7)
  if(isBus){
   soft(body,blackMat,0,.48,0,W,.24,L)
   soft(body,paint,0,1.58,0,W*.98,1.95,L*.98)
   soft(body,glassMat,0,2.05,0,W*1.01,.78,L*.92)
   soft(body,paint,0,2.62,0,W*.95,.18,L*.94)
  }else if(isCart){
   soft(body,blackMat,0,.28,0,W,.18,L)
   soft(body,paint,0,.52,0,W*.98,.48,L*.95)
   soft(body,paint,0,1.76,0,W*1.02,.12,L*.92)
   for(const s of [-1,1])box(body,blackMat,s*(W*.42),1.16,-L*.38,.06,1.18,.06)
  }else{
   soft(body,blackMat,0,.30,0,W,.16,L*.98)
   soft(body,paint,0,r+.26,0,W*.97,H*.48,L*.96)
   soft(body,glassMat,0,r+H*.58,L*.05,W*.85,H*.40,L*.52)
   soft(body,paint,0,r+H*.79,L*.04,W*.80,.12,L*.36)
  }
  const fZ=-L*.49,bZ=L*.49,lY=isBus?.86:isCart?.54:.64
  for(const s of [-1,1]){
   box(body,lens,s*W*.34,lY,fZ,.32,.14,.06)
   box(body,tail,s*W*.36,lY+.05,bZ,.32,.13,.06)
  }
  batch(body)

  const wheels=[]
  for(const i of [-1,1])for(const j of [-1,1]){
   const pivot=group(root,j*track*.5,r,i*base*.5),wheel=group(pivot)
   cyl(wheel,blackMat,0,0,0,r,.24).rotation.z=pi/2
   cyl(wheel,rimMat,j*.04,0,0,r*.56,.25).rotation.z=pi/2
   batch(wheel);wheels.push({pivot,wheel,front:i<0})
  }

  const startDist=route.total*((idx*0.29+0.15)%0.8+0.1)
  const dir=cfg.reverse?-1:1
  const init=sampleRoute(route,startDist,cfg.offset*dir)
  root.position.set(init.x,.055,init.z)
  root.rotation.y=init.yaw+(dir<0?pi:0)

  cars.push({
   root,wheels,lens,tail,route,dist:startDist,dir,
   offset:cfg.offset,cruise:cfg.speed,speed:cfg.speed,hitCd:0,
   x:init.x,z:init.z,yaw:root.rotation.y,r:L*.52,kind:cfg.kind
  })
 })

 const headCol=new T.Color(0xfff1cc),dimHead=new T.Color(0xd2cfc8)
 const tailBrake=new T.Color(0xff2c1a),tailRun=new T.Color(0xc81c14),tailOff=new T.Color(0x641210)

 return {
  cars,
  update(dt,px,pz,camX,camZ,cullDist,lampsOn,indoor,onHit){
   for(let i=0;i<cars.length;i++){
    const c=cars[i]
    if(c.hitCd>0)c.hitCd=Math.max(0,c.hitCd-dt)
    const pdx=px-c.x,pdz=pz-c.z,pDist=Math.hypot(pdx,pdz)
    const fx=-sin(c.yaw),fz=-cos(c.yaw)
    const ahead=(pdx*fx+pdz*fz)
    const side=Math.abs(pdx*fz-pdz*fx)
    const yieldToPlayer=pDist<16&&ahead>-.5&&side<3.4
    const pull=yieldToPlayer?clamp((16-pDist)/16,0,1)*1.75:0

    let wantSpeed=yieldToPlayer?0:c.cruise
    for(let j=0;j<cars.length;j++){
     if(i===j)continue
     const o=cars[j],odx=o.x-c.x,odz=o.z-c.z,od=Math.hypot(odx,odz)
     if(od<12&&(odx*fx+odz*fz)>1)wantSpeed=Math.min(wantSpeed,o.speed*.7)
    }

    const braking=wantSpeed<c.speed-.6
    const rate=wantSpeed<c.speed?9:3.2
    c.speed+=(wantSpeed-c.speed)*Math.min(1,dt*rate)

    c.dist+=c.dir*c.speed*dt
    if(c.dist>=c.route.total-2){c.dist=c.route.total-2;c.dir=-1}
    else if(c.dist<=2){c.dist=2;c.dir=1}

    const p=sampleRoute(c.route,c.dist,(c.offset+pull)*c.dir)
    const targetYaw=p.yaw+(c.dir<0?pi:0)
    const turnDiff=Math.atan2(sin(targetYaw-c.yaw),cos(targetYaw-c.yaw))
    c.yaw+=turnDiff*Math.min(1,dt*6.5)
    c.x+=(p.x-c.x)*Math.min(1,dt*8)
    c.z+=(p.z-c.z)*Math.min(1,dt*8)

    if(pDist<c.r+1.15&&c.hitCd<=0){
     c.hitCd=1.0;c.speed=0;onHit?.(c)
    }

    const vis=!indoor&&Math.hypot(c.x-camX,c.z-camZ)<cullDist
    c.root.visible=vis
    if(!vis)continue
    c.root.position.set(c.x,.055,c.z)
    c.root.rotation.y=c.yaw
    for(let w=0;w<c.wheels.length;w++){
     c.wheels[w].wheel.rotation.x-=c.speed*dt/.36
     if(c.wheels[w].front)c.wheels[w].pivot.rotation.y=clamp(turnDiff*2,-.45,.45)
    }
    c.lens.color.copy(lampsOn?headCol:dimHead)
    if(lampsOn)c.lens.color.multiplyScalar(2.4)
    c.tail.color.copy(braking?tailBrake:(lampsOn?tailRun:tailOff))
    if(braking||lampsOn)c.tail.color.multiplyScalar(braking?3.8:1.8)
   }
  },
 }
}
