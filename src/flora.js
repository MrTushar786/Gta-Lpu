// Trees, palms, shrubs and lawn grass: branching trunks with bark and individually drawn leaves that sway,
// cast dappled shade and glow richly with golden-green translucency when the sun is behind them.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {data,octaves} from './materials'
import {ownGeo} from './engine'

let seed=1973
const r=()=>(seed=seed*48271%2147483647)/2147483647
const pi=Math.PI,up=new T.Vector3(0,1,0),v3=(x,y,z)=>new T.Vector3(x,y,z)
export const wind={value:0}

function sprite(size,draw){
 const c=document.createElement('canvas');c.width=c.height=size
 const g=c.getContext('2d');draw(g)
 const px=g.getImageData(0,0,size,size).data,mean=[0,0,0];let n=0
 for(let i=0;i<px.length;i+=4)if(px[i+3]>200){for(let k=0;k<3;k++)mean[k]+=px[i+k];n++}
 return data(size,(x,y)=>{const i=((size-1-y)*size+x)*4;return px[i+3]>10?px.slice(i,i+4):[mean[0]/n,mean[1]/n,mean[2]/n,0]},true)
}
function blade(g,x,y,turn,len,wide,hue,light){
 g.save();g.translate(x,y);g.rotate(turn)
 g.fillStyle='hsl('+hue+','+(40+r()*22)+'%,'+light+'%)'
 g.beginPath();g.moveTo(-len/2,0);g.quadraticCurveTo(-len*.05,-wide,len/2,0);g.quadraticCurveTo(-len*.05,wide,-len/2,0);g.fill()
 g.strokeStyle='hsla('+hue+',48%,'+(light+16)+'%,.72)';g.lineWidth=1.1;g.beginPath();g.moveTo(-len/2,0);g.lineTo(len*.42,0);g.stroke()
 g.restore()
}
const broadLeaf=()=>sprite(256,g=>{
 g.strokeStyle='#4b3a25';g.lineWidth=2.5
 for(let k=0;k<9;k++){const a=k*.7+r();g.beginPath();g.moveTo(128,128);g.quadraticCurveTo(128+Math.cos(a+.4)*50,128+Math.sin(a+.4)*50,128+Math.cos(a)*96,128+Math.sin(a)*96);g.stroke()}
 for(let i=0;i<84;i++){
  const a=r()*pi*2,d=Math.sqrt(r())*104
  blade(g,128+Math.cos(a)*d,128+Math.sin(a)*d,a+(r()-.5)*1.7,30+r()*18,11+r()*7,78+r()*32,19+r()*24)
 }
})
const fineLeaf=()=>sprite(256,g=>{
 for(let k=0;k<18;k++){
  const a=r()*pi*2,x=128+(r()-.5)*90,y=128+(r()-.5)*90,len=44+r()*52,dx=Math.cos(a),dy=Math.sin(a)
  g.strokeStyle='#59502c';g.lineWidth=1.6;g.beginPath();g.moveTo(x,y);g.lineTo(x+dx*len,y+dy*len);g.stroke()
  const hue=74+r()*28,light=22+r()*22
  for(let i=1;i<10;i++)for(const s of [-1,1])blade(g,x+dx*len*i/10-dy*s*6,y+dy*len*i/10+dx*s*6,a+s*.9,17,4.6,hue,light+r()*7)
 }
})
// Lush feathered tropical/subtropical palm frond with curved taper
const frond=()=>sprite(256,g=>{
 g.strokeStyle='#7a7836';g.lineWidth=3.6;g.beginPath();g.moveTo(4,128);g.quadraticCurveTo(128,124,250,128);g.stroke()
 for(let x=10;x<248;x+=3.8)for(const s of [-1,1]){
  const u=x/248,taper=Math.sin(Math.pow(u,0.72)*pi)
  const len=(18+104*taper)*(.84+r()*.24),a=s*(1.18-u*.58)
  blade(g,x+Math.cos(a)*len/2,128+Math.sin(a)*len/2,a,len,3.2+taper*1.6,76+r()*26,22+r()*19+u*6)
 }
})
function barkTextures(){
 const ridge=octaves(22,47),long=octaves(5,11),fleck=octaves(31,67)
 const height=(u,v)=>{const w=(long(u,v)-.5)*.16;return ridge((u+w+1)%1,v*.22%1)*.8+fleck(u,v)*.3}
 const map=data(256,(x,y)=>{
  const h=height(x/256,y/256),k=Math.max(0,Math.min(1,(h-.35)*2.1))
  return [52+82*k,39+62*k,28+46*k,255]
 },true)
 const at=(x,y)=>height(((x+256)%256)/256,((y+256)%256)/256),pack=v=>Math.max(0,Math.min(255,127.5+127.5*v))
 const normal=data(256,(x,y)=>[pack((at(x-1,y)-at(x+1,y))*4.5),pack((at(x,y-1)-at(x,y+1))*2.2),212,255])
 return {map,normalMap:normal}
}

function leafMaterial(map){
 const m=new T.MeshStandardMaterial({map,alphaTest:.38,side:T.DoubleSide,roughness:.62,vertexColors:true,envMapIntensity:.75})
 m.onBeforeCompile=shader=>{
  shader.uniforms.windTime=wind
  shader.vertexShader='uniform float windTime;\nvarying float vLeafH;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vLeafH=clamp(transformed.y/10.,0.,1.);
   #ifdef USE_INSTANCING
   vec3 root=instanceMatrix[3].xyz;
   #else
   vec3 root=vec3(0.);
   #endif
   float give=smoothstep(.2,7.,transformed.y),phase=windTime*1.45+root.x*.23+root.z*.19;
   transformed.x+=(sin(phase+transformed.y*.58)*.10+sin(windTime*4.4+transformed.z*3.+transformed.y*2.)*.025)*give;
   transformed.z+=cos(phase*.82+transformed.x*.52)*.072*give;`)
  shader.fragmentShader='varying float vLeafH;\n'+shader.fragmentShader
   .replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
    normal*=faceDirection;`)
   .replace('#include <opaque_fragment>',`
    // Luminous backlit golden-green subsurface scatter through thin leaves & sunlit crown tips
    #if NUM_DIR_LIGHTS>0
     vec3 sunV=normalize(directionalLights[0].direction);
     float through=pow(max(0.,dot(-normalize(vViewPosition),sunV)),2.5);
     float wrap=clamp(dot(normal,sunV)*.45+.55,0.,1.);
     outgoingLight+=diffuseColor.rgb*vec3(1.12,1.08,.48)*directionalLights[0].color*(through*.48+wrap*.06+.03)*(.65+.5*vLeafH);
    #endif
    #include <opaque_fragment>`)
 }
 m.customProgramCacheKey=()=>'leaves-v2'
 return m
}

function limb(a,b,r0,r1,sides){
 const d=b.clone().sub(a),len=d.length(),g=new T.CylinderGeometry(r1,r0,len,sides,1,true),uv=g.attributes.uv
 const around=Math.max(1,Math.round((r0+r1)*pi/.55))
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*around,uv.getY(i)*len/1.6)
 g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up,d.normalize()))
 return g.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2)
}
function crown(){
 const position=[],normal=[],uv=[],color=[],index=[]
 const vertex=(p,n,u,v,shade)=>{position.push(p.x,p.y,p.z);normal.push(n.x,n.y,n.z);uv.push(u,v);color.push(shade,shade,shade)}
 return {
  card(at,size,centre,shade){
   const q=new T.Quaternion().setFromEuler(new T.Euler(r()*pi-pi/2,r()*pi*2,(r()-.5)*1.4)),base=position.length/3
   for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]){
    const p=v3((u-.5)*size,(v-.5)*size,0).applyQuaternion(q).add(at)
    vertex(p,p.clone().sub(centre).normalize().addScaledVector(up,.38).normalize(),u,v,shade)
   }
   index.push(base,base+1,base+2,base+2,base+1,base+3)
  },
  // Gracefully arching feathered frond with rounded canopy normals so golden light wraps across the crown
  arch(from,turn,rise,length,width,droop){
   const dir=v3(Math.sin(turn),0,Math.cos(turn)),side=v3(Math.cos(turn),0,-Math.sin(turn)),base=position.length/3,n=7
   for(let i=0;i<=n;i++){
    const t=i/n
    const reach=length*(t*0.92+0.08*Math.sin(t*pi))*Math.cos(rise*0.48)
    const archY=length*(Math.sin(rise)*t-droop*Math.pow(t,1.85))
    const p=from.clone().addScaledVector(dir,reach).addScaledVector(up,archY)
    const outN=dir.clone().multiplyScalar(0.35+0.4*t).addScaledVector(up,0.92-0.45*t).normalize()
    for(const s of [-1,1]){
     const vFold=-width*(0.14+0.12*t)
     const edge=p.clone().addScaledVector(side,s*width/2*(1-t*.18)).addScaledVector(up,vFold)
     const eN=outN.clone().addScaledVector(side,s*0.28).normalize()
     vertex(edge,eN,t,s<0?0:1,.66+.38*t)
    }
    if(i<n){const k=base+i*2;index.push(k,k+2,k+1,k+1,k+2,k+3)}
   }
  },
  build(){
   const g=new T.BufferGeometry()
   for(const [name,array,size] of [['position',position,3],['normal',normal,3],['uv',uv,2],['color',color,3]])g.setAttribute(name,new T.Float32BufferAttribute(array,size))
   g.setIndex(index);return g
  }
 }
}
function clump(leaves,lumps,count,size,centre){
 const total=lumps.reduce((s,l)=>s+l[3]**2,0)
 for(const [x,y,z,radius] of lumps)for(let i=Math.round(count*radius*radius/total);i>0;i--){
  const a=r()*pi*2,c=r()*2-1,s=Math.sqrt(1-c*c),d=radius*Math.pow(r(),.34)
  const at=v3(x+s*Math.cos(a)*d,y+c*d*.82,z+s*Math.sin(a)*d)
  const depth=Math.min(1,at.distanceTo(centre)/3.1)
  leaves.card(at,size*(.75+r()*.5),centre,(.44+.56*depth)*(c<-.2?.74:1)*(.88+r()*.24))
 }
}
function broad(spread,height){
 const lean=v3((r()-.5)*.5,0,(r()-.5)*.5),fork=v3(lean.x,2.7,lean.z),top=v3(lean.x*1.6,height*.55,lean.z*1.6)
 const lumps=[[top.x,height-1.6,top.z,1.75]]
 for(let k=0;k<6;k++){const a=k*pi/3+r()*.8,d=spread*(.75+r()*.35);lumps.push([Math.sin(a)*d,height*.55+r()*height*.19,Math.cos(a)*d,1.2+r()*.45])}
 const wood=[limb(v3(0,0,0),v3(lean.x*.4,1.3,lean.z*.4),.3,.21,9),limb(v3(lean.x*.4,1.3,lean.z*.4),fork,.21,.18,9),limb(fork,top,.18,.09,8)]
 for(const [x,y,z] of lumps.slice(1)){
  const from=fork.clone().lerp(top,r()*.7),mid=from.clone().lerp(v3(x,y,z),.5).add(v3(0,.45,0))
  wood.push(limb(from,mid,.1,.06,6),limb(mid,v3(x,y,z),.06,.02,5))
 }
 const centre=v3(0,height*.62,0),near=crown(),far=crown()
 clump(near,lumps,200,1.32,centre);clump(far,lumps,40,2.5,centre)
 return {wood:mergeGeometries(wood),farWood:wood[2].clone(),leaves:near.build(),farLeaves:far.build()}
}
function column(){
 const near=crown(),far=crown()
 for(const [leaves,count,size] of [[near,128,.95],[far,22,1.9]])for(let i=0;i<count;i++){
  const t=(i+r())/count,y=2.1+t*6.3,radius=1.15*Math.sin(pi*Math.min(.98,.13+t*.85)),a=i*2.4
  const at=v3(Math.sin(a)*radius*(.55+r()*.5),y,Math.cos(a)*radius*(.55+r()*.5))
  leaves.card(at,size*(.8+r()*.4),v3(0,y-.3,0),.58+.42*t)
 }
 const trunk=limb(v3(0,0,0),v3(0,7.4,0),.14,.04,7)
 return {wood:trunk,farWood:limb(v3(0,0,0),v3(0,4,0),.13,.09,4),leaves:near.build(),farLeaves:far.build()}
}
function palm(){
 const wood=[],head=v3(.28,8.0,0);let from=v3(0,0,0)
 for(let i=1;i<=10;i++){
  const t=i/10,to=v3(head.x*t*t,head.y*t,0),wide=.29-i*.012
  wood.push(limb(from,to,wide+.032,wide-.012,10));from=to
 }
 wood.push(limb(head,head.clone().add(v3(0,.85,0)),.2,.1,9))
 const near=crown(),far=crown()
 // Tiered lush palm crown: tall upright inner fronds + sweeping mid + gracefully drooping lower fronds (optimized count)
 for(let i=0;i<16;i++){
  const tier=i%3
  const rise=tier===0?1.18:tier===1?.78:.44
  const len=tier===0?3.4+r()*.5:tier===1?4.2+r()*.7:4.5+r()*.6
  const droop=tier===0?.62:tier===1?.72:.86
  near.arch(head.clone().add(v3(0,.45+tier*.14,0)),i*2.39996+(r()-.5)*.2,rise,len,1.65,droop)
 }
 for(let i=0;i<10;i++)far.arch(head.clone().add(v3(0,.52,0)),i*2.39996,.85-(i%3)*.22,4.3,2.0,.76)
 return {wood:mergeGeometries(wood),farWood:limb(v3(0,0,0),head,.28,.19,5),leaves:near.build(),farLeaves:far.build()}
}
function shrub(){
 const near=crown(),far=crown(),centre=v3(0,.3,0)
 clump(near,[[0,.46,0,.48],[.22,.34,.12,.32],[-.22,.36,-.12,.32]],54,.44,centre)
 clump(far,[[0,.45,0,.45]],10,.8,centre)
 return {wood:null,farWood:null,leaves:near.build(),farLeaves:far.build()}
}

const SECTOR=94
export function createFlora(parent){
 const planted=[],sectors=[],allMeshes=[],lookup=new Map()
 let prototypes
 function make(){
  const bark=barkTextures(),wide=leafMaterial(broadLeaf()),small=leafMaterial(fineLeaf()),fronds=leafMaterial(frond())
  const skin=color=>new T.MeshStandardMaterial({...bark,color,roughness:.92})
  const brown=skin(0xffffff),pale=skin(0xc9bda6),grey=skin(0xdad1bc)
  return {
   broad0:{...broad(2.1,8.8),bark:brown,leaf:wide,tint:0xf8ffe8},
   broad1:{...broad(2.5,8.1),bark:brown,leaf:small,tint:0xeaffd0},
   broad2:{...broad(1.8,9.6),bark:pale,leaf:small,tint:0xd2e8bc},
   column:{...column(),bark:pale,leaf:wide,tint:0xb6daaa},
   palm:{...palm(),bark:grey,leaf:fronds,tint:0xebf8d0},
   shrub:{...shrub(),bark:brown,leaf:wide,tint:0xe2f4c2},
  }
 }
 return {
  add(kind,x,z,scale=1,y=0,flat=1){planted.push({kind,x,z,y,scale,flat})},
  build(){
   prototypes=make()
   const bins=new Map()
   for(const p of planted){
    const key=Math.round(p.x/SECTOR)+','+Math.round(p.z/SECTOR)
    if(!bins.has(key))bins.set(key,new Map())
    const kinds=bins.get(key)
    if(!kinds.has(p.kind))kinds.set(p.kind,[])
    kinds.get(p.kind).push(p)
   }
   const matrix=new T.Matrix4(),turn=new T.Quaternion(),tint=new T.Color(),shade=new T.Color()
   for(const [key,kinds] of bins){
    const [i,j]=key.split(',').map(Number),sector={x:i*SECTOR,z:j*SECTOR,near:[],far:[]}
    sectors.push(sector)
    for(const [kind,list] of kinds){
     const p=prototypes[kind]
     for(const [geometry,material,into,leafy] of [[p.wood,p.bark,sector.near],[p.leaves,p.leaf,sector.near,true],[p.farWood,p.bark,sector.far],[p.farLeaves,p.leaf,sector.far,true]]){
      if(!geometry)continue
      const mesh=new T.InstancedMesh(ownGeo(geometry),material,list.length)
      list.forEach((t,n)=>{
       const h=Math.abs(Math.sin(t.x*12.9898+t.z*78.233)*43758.5453)%1
       matrix.compose(v3(t.x,t.y,t.z),turn.setFromAxisAngle(up,h*pi*2),v3(t.scale,t.scale*t.flat*(.92+h*.16),t.scale))
       mesh.setMatrixAt(n,matrix)
       if(leafy)mesh.setColorAt(n,tint.set(p.tint).multiply(shade.setRGB(.78+h*.36,.84+(h*7%1)*.24,.74+(h*3%1)*.22)))
       if(kind!=='shrub'){
        const k=Math.round(t.x*10)+','+Math.round(t.z*10)
        let arr=lookup.get(k);if(!arr)lookup.set(k,arr=[])
        arr.push([mesh,n])
       }
      })
      mesh.castShadow=into===sector.near&&kind!=='shrub';mesh.receiveShadow=true;mesh.computeBoundingSphere();mesh.visible=false
      into.push(mesh);allMeshes.push(mesh);parent.add(mesh)
     }
    }
   }
  },
  update(position,range,time,nearRange=54){
   wind.value=time
   for(const s of sectors){
    const d=Math.hypot(s.x-position.x,s.z-position.z)-SECTOR*.72,close=d<nearRange,shown=d<range
    for(const m of s.near)m.visible=close&&shown
    for(const m of s.far)m.visible=!close&&shown
   }
  },
  hideAt(x,z){
   const key=Math.round(x*10)+','+Math.round(z*10),list=lookup.get(key)
   if(!list)return false
   const zero=new T.Matrix4().makeScale(0,0,0)
   for(const [m,n] of list){m.setMatrixAt(n,zero);m.instanceMatrix.needsUpdate=true}
   lookup.delete(key)
   return true
  },
  // Return an identical textured-bark + individual-leaf falling copy of a standing tree
  cloneTree(kind,scale=1){
   const p=prototypes?.[kind]||prototypes?.broad0
   if(!p)return null
   const g=new T.Group()
   const gW=p.farWood||p.wood,gL=p.farLeaves||p.leaves
   if(gW){const m=new T.Mesh(gW,p.bark);m.castShadow=false;g.add(m)}
   if(gL){const m=new T.Mesh(gL,p.leaf);m.castShadow=false;g.add(m)}
   g.scale.setScalar(scale)
   return g
  },
  get meshes(){return allMeshes},
  get count(){return planted.length}
 }
}

// Richer taller grass tufts along lawns and verges
export function createGrass(parent,surfaceAt){
 const reach=18,step=.65,max=Math.ceil(pi*(reach/step)**2)+90
 const position=[],normal=[],color=[]
 for(let b=0;b<9;b++){
  const a=r()*pi*2,d=r()*.26,x=Math.cos(a)*d,z=Math.sin(a)*d,h=.11+r()*.16,w=.013+r()*.007,lean=(r()-.5)*.16,c=Math.cos(a*3)*w,s=Math.sin(a*3)*w
  for(const [px,py,pz,k] of [[x-c,0,z-s,.48],[x+c,0,z+s,.48],[x+lean,h,z+lean*.6,1.32]]){position.push(px,py,pz);normal.push(0,1,0);color.push(k,k*1.04,k*.72)}
 }
 const geo=new T.BufferGeometry()
 for(const [name,array] of [['position',position],['normal',normal],['color',color]])geo.setAttribute(name,new T.Float32BufferAttribute(array,3))
 const material=new T.MeshStandardMaterial({color:0x7c9236,side:T.DoubleSide,vertexColors:true,roughness:.82,envMapIntensity:.55})
 material.onBeforeCompile=shader=>{
  shader.uniforms.windTime=wind
  shader.vertexShader='uniform float windTime;\n'+shader.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vec3 root=instanceMatrix[3].xyz;
   float wave=sin(windTime*2.1+root.x*.8+root.z*.6)*.6+sin(windTime*.7+root.x*.17)*.4;
   transformed.xz+=vec2(.06,.035)*wave*transformed.y*4.2;
   transformed.y*=1.-smoothstep(13.,18.,distance(root.xz,cameraPosition.xz));`)
  shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',`#include <normal_fragment_begin>
   normal*=faceDirection;`)
 }
 material.customProgramCacheKey=()=>'grass-v2'
 const mesh=new T.InstancedMesh(geo,material,max)
 mesh.frustumCulled=false;mesh.receiveShadow=true;mesh.count=0;parent.add(mesh)
 const known=new Map(),matrix=new T.Matrix4(),turn=new T.Quaternion(),tint=new T.Color()
 let cx=1e9,cz=1e9
 return {
  mesh,
  update(position){
   if(Math.hypot(position.x-cx,position.z-cz)<1.5)return
   cx=position.x;cz=position.z
   let n=0
   const i0=Math.round(cx/step),j0=Math.round(cz/step),span=Math.ceil(reach/step)
   for(let i=i0-span;i<=i0+span;i++)for(let j=j0-span;j<=j0+span;j++){
    if(n>=max||(i-i0)**2+(j-j0)**2>span*span)continue
    const key=i*100003+j
    let t=known.get(key)
    if(t===undefined){
     const h=Math.abs(Math.sin(i*127.1+j*311.7)*43758.5453)%1,x=(i+(h*7%1)-.5)*step,z=(j+(h*13%1)-.5)*step
     t=surfaceAt(x,z)==='grass'?{x,z,h}:null
     known.set(key,t)
    }
    if(!t)continue
    matrix.compose(v3(t.x,.02,t.z),turn.setFromAxisAngle(up,t.h*pi*2),v3(1,.72+(t.h*5%1)*.85,1))
    mesh.setMatrixAt(n,matrix);mesh.setColorAt(n,tint.setRGB(.78+(t.h*3%1)*.48,.84+(t.h*11%1)*.26,.65+(t.h*17%1)*.3));n++
   }
   mesh.count=n
   mesh.instanceMatrix.needsUpdate=true;if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true
  }
 }
}
