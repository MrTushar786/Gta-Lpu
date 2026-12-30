import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {surfaceState} from './materials'
import {HDRLoader} from 'three/addons/loaders/HDRLoader.js'
import {createSkySystem} from './sky'
export {T}
export const $=id=>document.getElementById(id), pi=Math.PI, sin=Math.sin, cos=Math.cos, clamp=T.MathUtils.clamp
export let seed=71234
export function rand(){seed=seed*16807%2147483647;return seed/2147483647}
export const scene=new T.Scene(), camera=new T.PerspectiveCamera(62,1,.055,840)
export let gpuFallback='',gpuName=''
function createRenderer(){
 if(new URLSearchParams(location.search).get('cpu')==='1'){
  gpuFallback='Software 3D mode (?cpu=1) — remove ?cpu=1 from URL for sharp GPU graphics.'
  window.__gpuInfo={name:'',fallback:gpuFallback}
  return null
 }
 const attempts=[
  {alpha:false,antialias:false,powerPreference:'high-performance',failIfMajorPerformanceCaveat:false},
  {alpha:false,antialias:false,failIfMajorPerformanceCaveat:false},
  {},
 ]
 let lastErr=''
 // Probe WebGL2 support on a detached canvas so React's mounted <canvas id="view"> stays intact in Software 3D mode.
 for(const opts of attempts){
  const probe=document.createElement('canvas')
  let ctxErr=''
  const onErr=e=>{if(e?.statusMessage)ctxErr=e.statusMessage}
  probe.addEventListener('webglcontextcreationerror',onErr,{once:true})
  let ok=false
  try{
   const testCtx=probe.getContext('webgl2',opts)
   if(testCtx){
    ok=true
    try{testCtx.getExtension('WEBGL_lose_context')?.loseContext()}catch{}
   }else if(ctxErr)lastErr=ctxErr
  }catch(error){
   lastErr=error?.message||ctxErr||String(error)
  }finally{
   probe.removeEventListener('webglcontextcreationerror',onErr)
  }
  if(!ok)continue
  const canvas=$('view')
  try{
   const context=canvas.getContext('webgl2',opts)
   if(context){
    const gl=new T.WebGLRenderer({canvas,context})
    gl.shadowMap.enabled=true
    gl.shadowMap.type=T.PCFShadowMap
    gl.shadowMap.autoUpdate=false
    gl.shadowMap.needsUpdate=true
    gl.toneMapping=T.ACESFilmicToneMapping
    gl.toneMappingExposure=EXPOSURE
    try{
     const raw=gl.getContext(),dbg=raw.getExtension('WEBGL_debug_renderer_info')
     gpuName=(dbg?raw.getParameter(dbg.UNMASKED_RENDERER_WEBGL):raw.getParameter(raw.RENDERER))||''
    }catch{}
    window.__gpuInfo={name:gpuName,fallback:''}
    return gl
   }
  }catch(error){
   lastErr=error?.message||String(error)
   console.warn('WebGL2 init attempt failed',opts,error)
  }
 }
 const detail=lastErr?` (${lastErr.slice(0,90)})`:''
 gpuFallback='Software 3D active. For GPU graphics, enable graphics acceleration and relaunch the browser.'
 window.__gpuInfo={name:'',fallback:gpuFallback+detail}
 return null
}
// Single ACES Filmic output transform: Light mode tone-maps in WebGL; Full mode tone-maps inside createPost()
export const EXPOSURE=0.95
export const renderer=createRenderer()
const maxAniso=renderer?Math.min(16,renderer.capabilities.getMaxAnisotropy()||8):1
export const sunDir=new T.Vector3(0.6,0.22,0.7).normalize()
export const atmos={
  fogColor:new T.Color(0xdcc2b0),
  sunFog:new T.Color(0xffb56e),
  gold:0.65,
  night:0,
  day:1,
  density:0.0022,
  inside:false,
}
camera.aspect=innerWidth/Math.max(1,innerHeight);camera.updateProjectionMatrix()
const loader=new T.TextureLoader()
const textures={}
let skySys
export async function loadTextures(){
 await Promise.all(Object.entries(ASSETS).filter(([name])=>name!=='evening'&&name!=='sky').map(async ([name,url])=>{
  const t=await loader.loadAsync(url)
  t.colorSpace=T.SRGBColorSpace;t.anisotropy=maxAniso;t.wrapS=t.wrapT=T.RepeatWrapping
  textures[name]=t
 }))
 if(textures.brick_wall_02)surfaceState.brickTex.value=textures.brick_wall_02
 if(textures.grey_tiles)surfaceState.tileTex.value=textures.grey_tiles
 surfaceState.hasPhoto.value=(textures.brick_wall_02&&textures.grey_tiles)?1:0
 if(!renderer)return
 const hdr=await new HDRLoader().loadAsync(ASSETS.evening)
 skySys=createSkySystem(renderer,scene,hdr)
 // light() bakes the environment once the actual time and camera are known.
}
export function painted(w,h,fn){
 const c=document.createElement('canvas');c.width=w;c.height=h
 fn(c.getContext('2d'),w,h)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.anisotropy=maxAniso;t.wrapS=t.wrapT=T.RepeatWrapping;return t
}
const mats=new Map()
export function mat(c,props){
 if(c.isMaterial)return c
 if(!props&&mats.has(c))return mats.get(c)
 const m=new T.MeshStandardMaterial({color:c,roughness:.82,...props})
 if(!props)mats.set(c,m)
 return m
}
// Derive tileable relief and roughness from the same grain and grout as the base colour.
const reliefMaps=new Map()
function relief(id,image){
 if(reliefMaps.has(id))return reliefMaps.get(id)
 const w=image.width,h=image.height,c=document.createElement('canvas')
 c.width=w;c.height=h
 const ctx=c.getContext('2d')
 ctx.drawImage(image,0,0)
 const pixels=ctx.getImageData(0,0,w,h).data
 const grey=new Float32Array(w*h),normal=new Uint8Array(w*h*4),rough=new Uint8Array(w*h*4)
 for(let i=0;i<grey.length;i++)grey[i]=(pixels[i*4]+2*pixels[i*4+1]+pixels[i*4+2])/1020
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,k=i*4
  const dx=grey[y*w+(x+w-1)%w]-grey[y*w+(x+1)%w]
  const dy=grey[((y+1)%h)*w+x]-grey[((y+h-1)%h)*w+x]
  const scale=127/Math.hypot(dx,dy,1)
  normal[k]=128+dx*scale;normal[k+1]=128+dy*scale;normal[k+2]=128+scale
  rough[k+1]=clamp(240-90*grey[i]+80*(Math.abs(dx)+Math.abs(dy)),120,255)
  rough[k+3]=normal[k+3]=255
 }
 const maps=[normal,rough].map(bytes=>{
  const t=new T.DataTexture(bytes,w,h)
  t.flipY=true;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=maxAniso
  t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true
  return t
 })
 reliefMaps.set(id,maps)
 return maps
}
export function tex(id,x=1,y=1,color=0xffffff){
 const key=[id,x,y,color].join(':')
 if(!mats.has(key)){
  const t=textures[id].clone();t.repeat.set(x,y);t.needsUpdate=true
  const m=mat(color,{map:t});if(id==='grey_tiles')m.color.multiplyScalar(1.62)
  if(renderer&&(id==='asphalt_02'||id==='grey_tiles')){
   const [n,r]=relief(id,t.image)
   m.normalMap=n.clone();m.roughnessMap=r.clone()
   for(const map of [m.normalMap,m.roughnessMap]){map.repeat.copy(t.repeat);map.needsUpdate=true}
   m.normalScale.setScalar(id==='grey_tiles'?1.6:1.15)
  }
  mats.set(key,m)
 }
 return mats.get(key)
}
const cube=new T.BoxGeometry(),round=new RoundedBoxGeometry(1,1,1,1,.16),sphere=new T.SphereGeometry(.5,10,8),cylinder=new T.CylinderGeometry(1,1,1,8),sheet=new T.PlaneGeometry()
export function group(parent,x=0,y=0,z=0,rot=0){
 const g=new T.Group();parent.add(g);g.position.set(x,y,z);g.rotation.y=rot;return g
}
export function mesh(p,g,m,x,y,z,w=1,h=1,d=1,shadow=true){
 const o=new T.Mesh(g,mat(m));o.position.set(x,y,z);o.scale.set(w,h,d)
 o.castShadow=shadow;o.receiveShadow=true;p.add(o);return o
}
export const box=(p,c,x,y,z,w,h,d,rot=0)=>{let b=mesh(p,cube,c,x,y,z,w,h,d);b.rotation.y=rot;return b}
export const soft=(p,c,x,y,z,w,h,d)=>mesh(p,round,c,x,y,z,w,h,d)
export const ball=(p,c,x,y,z,w,h=w,d=w)=>mesh(p,sphere,c,x,y,z,w,h,d)
export const cyl=(p,c,x,y,z,r,h)=>mesh(p,cylinder,c,x,y,z,r,h,r)
export const plane=(p,c,x,y,z,w,h,rot=0)=>{const o=mesh(p,sheet,c,x,y,z,w,h,1,false);o.rotation.y=rot;return o}
export const floor=(p,c,x,y,z,w,d)=>{const o=plane(p,c,x,y,z,w,d);o.rotation.x=-pi/2;return o}
const rings=new Map()
export function ring(p,c,x,y,z,r,t){
 let k=Math.round(t/r*1000)
 if(!rings.has(k))rings.set(k,new T.TorusGeometry(1,t/r,5,16))
 return mesh(p,rings.get(k),c,x,y,z,r,r,r)
}
export function rod(p,c,a,b,r){
 const d=new T.Vector3(...b).sub(new T.Vector3(...a)),m=a.map((x,i)=>(x+b[i])/2)
 const o=cyl(p,c,...m,r,d.length());o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),d.normalize());o.castShadow=false;return o
}
const illuminated=[]
export function sign(p,label,x,y,z,w,h,bg='#182734',fg='#fff',rot=0){
 const map=painted(768,Math.max(56,Math.round(768*h/w)),(g,W,H)=>{
  if(bg){g.fillStyle=bg;g.fillRect(0,0,W,H)}
  g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';g.font='bold '+(H*.68)+'px Arial'
  g.fillText(label,W/2,H*.54,W*.94)
 })
 const face=mat(0xffffff,{map,emissive:0xffffff,emissiveMap:map,emissiveIntensity:.35,transparent:!bg,alphaTest:.15})
 face.userData.look='none'
 illuminated.push(face)
 return plane(p,face,x,y,z,w,h,rot)
}
export let contactMat
export function shade(p,x,y,z,w,d){
 if(!contactMat)contactMat=new T.MeshBasicMaterial({transparent:true,opacity:.36,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-24,polygonOffsetUnits:-96,map:painted(128,128,g=>{
  let grad=g.createRadialGradient(64,64,3,64,64,64);grad.addColorStop(0,'#1b120eaf');grad.addColorStop(.55,'#1c141046');grad.addColorStop(1,'#1c141000');g.fillStyle=grad;g.fillRect(0,0,128,128)
 })})
 return floor(p,contactMat,x,y,z,w,d)
}
// Static meshes share vertex data and draw calls. Keep separate campus sectors for culling.
const whiteInstMats=new Map()
function batchMaterial(f,vertexColors=false){
 const m=f.material
 const sig=[vertexColors?'vc':'ic',m.roughness,m.metalness,m.envMapIntensity,m.side,m.userData?.look||'',m.polygonOffset?m.polygonOffsetFactor:0].join(':')
 if(!whiteInstMats.has(sig)){
  const wm=m.clone();wm.color.setHex(0xffffff);wm.vertexColors=vertexColors;wm.userData={...m.userData}
  if(m.onBeforeCompile)wm.onBeforeCompile=m.onBeforeCompile
  if(m.customProgramCacheKey)wm.customProgramCacheKey=m.customProgramCacheKey
  whiteInstMats.set(sig,wm)
 }
 return whiteInstMats.get(sig)
}
// Zero-copy unique BufferGeometry wrapper sharing GPU VBOs so every InstancedMesh keeps its own WebGL2 VAO.
export function ownGeo(src){
 const g=new T.BufferGeometry()
 g.userData={...src.userData,primitive:src.type,radius:src.parameters?.radius}
 g.attributes={...src.attributes}
 g.index=src.index
 g.groups=src.groups
 g.boundingSphere=src.boundingSphere
 g.boundingBox=src.boundingBox
 g.drawRange=src.drawRange
 g.morphAttributes=src.morphAttributes
 g.morphTargetsRelative=src.morphTargetsRelative
 g._srcId=src._srcId??src.id
 return g
}
function addInstancedBin(g,list,inverse){
 const f=list[0],sameMat=list.every(o=>o.material===f.material)
 const useMat=sameMat?f.material:batchMaterial(f,false)
 const m=new T.InstancedMesh(ownGeo(f.geometry),useMat,list.length)
 list.forEach((o,i)=>{
  m.setMatrixAt(i,o.matrixWorld.clone().premultiply(inverse))
  if(!sameMat)m.setColorAt(i,o.material.color)
 })
 m.castShadow=f.castShadow;m.receiveShadow=true
 m.computeBoundingSphere()
 g.add(m)
}
// Merge static opaque campus meshes by (sector, material signature, castShadow) into single
// non-instanced vertex-colored draw calls, slashing D3D11 uniform/vertexAttrib CPU overhead ~5-6x.
export function mergeWorld(g,sector=140){
 g.updateWorldMatrix(true,true)
 const inverse=g.matrixWorld.clone().invert()
 const mergeBins=new Map(),instBins=new Map(),rel=new T.Matrix4(),col=new T.Color()
 g.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh)return
  const m=o.material
  const sx=sector?Math.round(o.matrixWorld.elements[12]/sector):0
  const sz=sector?Math.round(o.matrixWorld.elements[14]/sector):0
  rel.multiplyMatrices(inverse,o.matrixWorld)
  const canMerge=m.type==='MeshStandardMaterial'&&!m.map&&!m.normalMap&&!m.alphaMap&&!m.roughnessMap&&!m.transparent&&!m.vertexColors&&!m.emissive.getHex()&&rel.determinant()>0
  if(canMerge){
   const k=['mw',m.roughness,m.metalness,m.envMapIntensity,m.side,m.userData?.look||'',m.polygonOffset?m.polygonOffsetFactor:0,o.castShadow?1:0,sx,sz].join(':')
   if(!mergeBins.has(k))mergeBins.set(k,[])
   mergeBins.get(k).push(o)
  }else{
   const k=[o.geometry.id,m.id,o.castShadow?1:0,sx,sz].join(',')
   if(!instBins.has(k))instBins.set(k,[])
   instBins.get(k).push(o)
  }
 })
 g.clear()
 for(const list of mergeBins.values()){
  const f=list[0],geos=[]
  for(const o of list){
   const src=o.geometry
   const geo=src.index?src.toNonIndexed():src.clone()
   rel.multiplyMatrices(inverse,o.matrixWorld)
   geo.applyMatrix4(rel)
   if(!geo.attributes.normal)geo.computeVertexNormals()
   const count=geo.attributes.position.count
   if(!geo.attributes.uv)geo.setAttribute('uv',new T.BufferAttribute(new Float32Array(count*2),2))
   for(const name of Object.keys(geo.attributes)){
    if(name!=='position'&&name!=='normal'&&name!=='uv')geo.deleteAttribute(name)
   }
   // Quantized normalized Uint16 vertex colors cut GPU color buffer VRAM & bandwidth by 50% (6 vs 12 bytes/vert)
   col.copy(o.material.color)
   const cr=Math.round(clamp(col.r,0,1)*65535),cg=Math.round(clamp(col.g,0,1)*65535),cb=Math.round(clamp(col.b,0,1)*65535)
   const colors=new Uint16Array(count*3)
   for(let i=0;i<count;i++){const j=i*3;colors[j]=cr;colors[j+1]=cg;colors[j+2]=cb}
   geo.setAttribute('color',new T.BufferAttribute(colors,3,true))
   geos.push(geo)
  }
  const merged=geos.length===1?geos[0]:mergeGeometries(geos,false)
  if(merged){
   if(geos.length>1)for(const geo of geos)geo.dispose()
   merged.computeBoundingSphere()
   const mesh=new T.Mesh(merged,batchMaterial(f,true))
   mesh.castShadow=f.castShadow;mesh.receiveShadow=true
   mesh.boundingSphere=merged.boundingSphere
   g.add(mesh)
  }else{
   for(const geo of geos)geo.dispose()
   addInstancedBin(g,list,inverse)
  }
 }
 for(const list of instBins.values())addInstancedBin(g,list,inverse)
}
export function batch(g,sector=0,mergeColors=false){
 g.updateWorldMatrix(true,true)
 const inverse=g.matrixWorld.clone().invert(),bins=new Map()
 g.traverse(o=>{
  if(!o.isMesh||o.isInstancedMesh)return
  const m=o.material
  const canMergeColor=mergeColors&&m.type==='MeshStandardMaterial'&&!m.map&&!m.normalMap&&!m.alphaMap&&!m.roughnessMap&&!m.transparent&&!m.vertexColors&&!m.emissive.getHex()
  let k=canMergeColor
   ?[o.geometry.id,'mc',m.roughness,m.metalness,m.envMapIntensity,m.side,m.userData?.look||'',m.polygonOffset?m.polygonOffsetFactor:0,o.castShadow?1:0].join(':')
   :(o.geometry.id+','+m.id+','+(o.castShadow?1:0))
  if(sector)k+=','+Math.round(o.matrixWorld.elements[12]/sector)+','+Math.round(o.matrixWorld.elements[14]/sector)
  if(!bins.has(k))bins.set(k,[])
  bins.get(k).push(o)
 })
 g.clear()
 for(const list of bins.values())addInstancedBin(g,list,inverse)
}
const shadowMax=2048
void shadowMax
export const sun=new T.DirectionalLight(0xffcb8d,3.8)
const hemi=new T.HemisphereLight(0x8bb8f7,0x765c44,1.02)
scene.add(hemi,sun,sun.target)
sun.castShadow=true;sun.shadow.mapSize.set(1024,1024)
Object.assign(sun.shadow.camera,{left:-32,right:32,top:32,bottom:-32,near:1,far:240})
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.bias=-.00028;sun.shadow.normalBias=.03;sun.shadow.radius=1.5
// Light-weight baseline fog for Light mode & planar reflections; Full mode layers rich height-based aerial perspective in post
scene.fog=new T.FogExp2(0xd8c4b6,.0016)
export const lamp=new T.MeshBasicMaterial({color:0xfff0c7})
const lampColour=new T.Color(0xffdba0)
// Subtle ground glow decals under street lamps (paired with real PointLights in Full mode)
export const pool=new T.MeshBasicMaterial({transparent:true,opacity:0,depthWrite:false,blending:T.AdditiveBlending,polygonOffset:true,polygonOffsetFactor:-26,polygonOffsetUnits:-104,map:painted(128,128,g=>{
 const fade=g.createRadialGradient(64,64,2,64,64,64);fade.addColorStop(0,'#ffcf86');fade.addColorStop(.45,'#7a5026');fade.addColorStop(1,'#000');g.fillStyle=fade;g.fillRect(0,0,128,128)
})})
// Golden hour peaks shortly before sunset and again just after sunrise
export const golden=time=>clamp(Math.min(time-5.4,19.4-time),0,1)*clamp(1.55-Math.min(Math.abs(time-17.2),Math.abs(time-7.15)*1.3)/1.55,0,1)
const noonHaze=new T.Color(0xc2d5e8),duskHaze=new T.Color(0xf1c699),nightHaze=new T.Color(0x0c1526)
const skyDay=new T.Color(0x9bc4f7),skyGold=new T.Color(0x9bb9df),skyNight=new T.Color(0x859eca)
const earthDay=new T.Color(0x88735b),earthGold=new T.Color(0x785239),earthNight=new T.Color(0x766560)
const amber=new T.Color(0xffb66d),noonSun=new T.Color(0xfff4e0),moonCol=new T.Color(0x8ab0e6)
const fwd=new T.Vector3(),snapLight=new T.Matrix4(),snapInv=new T.Matrix4(),tmpP=new T.Vector3(),upVec=new T.Vector3(0,1,0),lastSunPos=new T.Vector3(1e9,0,0),lastSunTarget=new T.Vector3(1e9,0,0)
export const toSun=new T.Vector3()
let shadowSpan=48,shadowTick=0

export function light(x,z,time,inside,elapsed=0,fullFx=true,shadowSpanLimit=48,shadowOn=true){
 const day=clamp(Math.min(time-5.5,19.4-time),0,1),gold=golden(time),night=clamp(1-day*1.22,0,1)
 const dusk=clamp(Math.max((time-17.35)/1.35,(6.95-time)/1.1),0,1)
 surfaceState.night.value=inside?0:dusk
 for(const face of illuminated)face.emissiveIntensity=inside?.4:.32+dusk*2.45
 // HDR emissive lamps trigger clean optical bloom after dusk without blowing out daylight
 lamp.color.copy(lampColour).multiplyScalar(1.1+dusk*4.8)
 pool.opacity=inside?0:dusk*(fullFx?.16:.40)
 if(contactMat)contactMat.opacity=fullFx?.53:(shadowOn?.56:.72)
 // Sun rises in the east, peaks at noon, sets low in the west-south-west
 const noon=Math.max(0,sin(pi*(time-5.8)/13.6))
 const el=day<.35?(16+20*night)*pi/180:(9+60*noon*noon)*pi/180
 const az=(32+118*clamp((time-6.8)/10.6,0,1))*pi/180
 toSun.set(cos(el)*cos(az),sin(el),cos(el)*sin(az)).normalize()
 sunDir.copy(toSun)
 if(skySys){
  skySys.dome.position.copy(camera.position)
  skySys.dome.visible=!inside
  skySys.update({sunDir:toSun,day,gold,night,time,inside,elapsed})
 }
 scene.environmentIntensity=inside?.92:(.38+day*.45+gold*.25+night*.2)
 atmos.fogColor.copy(nightHaze).lerp(noonHaze,day).lerp(duskHaze,gold*.78)
 atmos.sunFog.set(0xf5a65d).lerp(amber,gold*.65)
 atmos.gold=gold;atmos.night=night;atmos.day=day;atmos.inside=!!inside
 atmos.density=inside?.0004:(.0016+gold*.00115+night*.00055)
 scene.fog.color.copy(atmos.fogColor)
 scene.fog.density=inside?.0003:(fullFx?.0011:.0024)*(1+gold*.35)
 // Open sky fills shade with cool cerulean while low grazing sun stays warm amber-gold
 hemi.color.copy(skyNight).lerp(skyDay,day).lerp(skyGold,gold*.85)
 hemi.groundColor.copy(earthNight).lerp(earthDay,day).lerp(earthGold,gold*.7)
 hemi.intensity=inside?1.2:(.34+day*.54-gold*.10+night*.65)
 sun.intensity=inside?1.35:(.46+day*3.9+gold*.76)
 sun.color.copy(moonCol).lerp(noonSun,clamp(day*1.6,0,1)).lerp(amber,gold*.8)
 sun.shadow.normalBias=inside?.015:.024
 if(!shadowOn||shadowSpanLimit<=0)return
 const wantSpan=inside?22:(camera.position.y>24?Math.max(shadowSpanLimit,85):shadowSpanLimit)
 const curRes=sun.shadow.mapSize.x||1024
 if(Math.abs(wantSpan-shadowSpan)>1){
  shadowSpan=wantSpan
  Object.assign(sun.shadow.camera,{left:-shadowSpan,right:shadowSpan,top:shadowSpan,bottom:-shadowSpan})
  sun.shadow.camera.updateProjectionMatrix()
  renderer.shadowMap.needsUpdate=true
 }
 if(inside){
  sun.position.set(x-16,58,z-44);sun.target.position.set(x,0,z)
  if(sun.target.position.distanceToSquared(lastSunTarget)>.04||shadowTick++%4===0){
   lastSunTarget.copy(sun.target.position);renderer.shadowMap.needsUpdate=true
  }
  return
 }
 // Forward-offset shadow frustum along camera view so crisp texels cover what the player sees
 camera.getWorldDirection(fwd);fwd.y=0;if(fwd.lengthSq()>1e-4)fwd.normalize()
 const lead=camera.position.y>24?8:shadowSpan*.42
 const cx=x+fwd.x*lead,cz=z+fwd.z*lead
 // Light-space texel snapping eliminates crawling shadow edges while moving
 const texel=(shadowSpan*2)/curRes
 snapLight.lookAt(toSun,tmpP.set(0,0,0),upVec)
 snapInv.copy(snapLight).invert()
 tmpP.set(cx,0,cz).applyMatrix4(snapInv)
 tmpP.x=Math.round(tmpP.x/texel)*texel
 tmpP.y=Math.round(tmpP.y/texel)*texel
 tmpP.applyMatrix4(snapLight)
 sun.target.position.copy(tmpP)
 sun.position.copy(tmpP).addScaledVector(toSun,135)
 // Re-render shadow map only when light/view shifted noticeably or every 8th tick while moving
 if(sun.target.position.distanceToSquared(lastSunTarget)>.35||sun.position.distanceToSquared(lastSunPos)>1.0||(shadowTick++%8===0&&sun.target.position.distanceToSquared(lastSunTarget)>.008)){
  lastSunTarget.copy(sun.target.position);lastSunPos.copy(sun.position)
  renderer.shadowMap.needsUpdate=true
 }
}
// Share draws across animated students. Keep each bone in the original hierarchy
// for poses and combat, and copy visible part transforms into compact GPU buffers.
export function instanceCrowd(parent,people){
 const groups=new Map(),actors=[],matrix=new T.Matrix4(),local=new T.Matrix4()
 const tint=new T.Color(),frustum=new T.Frustum(),sphere=new T.Sphere()
 let nextId=1
 for(const {root} of people){
  const parts=[]
  root.traverse(o=>{
   if(!o.isInstancedMesh||o.material.map||o.material.transparent)return
   const m=batchMaterial(o,false)
   const key=(o.geometry._srcId??o.geometry.id)+':'+m.id+':'+o.castShadow
   let group=groups.get(key)
   if(!group){
    group={source:o,material:m,total:0,colorDirty:false,lastIds:null}
    groups.set(key,group)
   }
   if(!o.geometry.boundingSphere)o.geometry.computeBoundingSphere()
   for(let i=0;i<o.count;i++){
    o.getMatrixAt(i,local)
    tint.copy(o.material.color)
    if(o.instanceColor)o.getColorAt(i,tint)
    parts.push({id:nextId++,o,group,local:local.clone(),color:tint.clone(),radius:o.geometry.boundingSphere.radius*local.getMaxScaleOnAxis()})
   }
   group.total+=o.count
   o.visible=false
  })
  actors.push({root,parts})
 }
 for(const group of groups.values()){
  const {source,material,total}=group
  const mesh=new T.InstancedMesh(ownGeo(source.geometry),material,total)
  mesh.frustumCulled=false
  mesh.castShadow=source.castShadow;mesh.receiveShadow=true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.setColorAt(0,tint);mesh.instanceColor.setUsage(T.DynamicDrawUsage)
  group.lastIds=new Int32Array(total)
  group.mesh=mesh;parent.add(mesh)
 }
 return (camera,height)=>{
  camera.updateMatrixWorld()
  frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
  const focal=height*.5*camera.projectionMatrix.elements[5]
  for(const group of groups.values()){group.mesh.count=0;group.colorDirty=false}
  for(const {root,parts} of actors){
   if(!root.visible)continue
   sphere.center.copy(root.position);sphere.center.y+=1;sphere.radius=1.6
   if(!frustum.intersectsSphere(sphere))continue
   const threshold=camera.position.distanceTo(sphere.center)*1.1/focal
   root.updateMatrixWorld()
   for(const part of parts){
    if(part.radius<threshold)continue
    const group=part.group,mesh=group.mesh,idx=mesh.count++
    matrix.multiplyMatrices(part.o.matrixWorld,part.local)
    mesh.setMatrixAt(idx,matrix)
    if(group.lastIds[idx]!==part.id){
     group.lastIds[idx]=part.id
     mesh.setColorAt(idx,part.color)
     group.colorDirty=true
    }
   }
  }
  for(const group of groups.values()){
   const mesh=group.mesh
   mesh.visible=mesh.count>0
   if(!mesh.visible)continue
   mesh.instanceMatrix.clearUpdateRanges()
   mesh.instanceMatrix.addUpdateRange(0,mesh.count*mesh.instanceMatrix.itemSize)
   mesh.instanceMatrix.needsUpdate=true
   if(group.colorDirty){
    mesh.instanceColor.clearUpdateRanges()
    mesh.instanceColor.addUpdateRange(0,mesh.count*mesh.instanceColor.itemSize)
    mesh.instanceColor.needsUpdate=true
   }
  }
 }
}
