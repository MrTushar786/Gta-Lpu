// Optional real GLB/GLTF 3D model + skeletal AnimationMixer loader.
// Drop real CC0/Mixamo/Sketchfab .glb files into assets/models/ (copied to public/models/ on build)
// and they automatically replace procedural primitives when served over http(s).
// Falls back cleanly with zero console errors when running offline (file://) or when files are absent.
import {T} from './engine'

const hasGlb=typeof HAS_GLB_MODELS!=='undefined'&&HAS_GLB_MODELS
let gltfLoader,cloneSkel
const cache=new Map()
const canFetch=location.protocol==='http:'||location.protocol==='https:'

export const MODEL_FILES={
 'Sports Car':'./models/sports_car.glb',
 'SUV':'./models/suv.glb',
 'Sedan':'./models/sedan.glb',
 'Ambulance':'./models/ambulance.glb',
 'Campus Bus':'./models/bus.glb',
 'E-cart':'./models/ecart.glb',
 'Bicycle':'./models/bicycle.glb',
 'ashok':'./models/ashok.glb',
 'rashmi':'./models/rashmi.glb',
 'student':'./models/student.glb',
}

async function fetchModel(key){
 if(!hasGlb)return null
 const url=MODEL_FILES[key]
 if(!canFetch||!url)return null
 if(cache.has(key))return cache.get(key)
 const promise=(async()=>{
  try{
   const head=await fetch(url,{method:'HEAD'})
   if(!head.ok)return null
   if(!gltfLoader){
    const [{GLTFLoader},{clone}]=await Promise.all([
     import('three/addons/loaders/GLTFLoader.js'),
     import('three/addons/utils/SkeletonUtils.js'),
    ])
    gltfLoader=new GLTFLoader();cloneSkel=clone
   }
   return await gltfLoader.loadAsync(url)
  }catch{return null}
 })()
 cache.set(key,promise)
 return promise
}

function normalizeModel(obj,targetHeight,targetLength){
 const box=new T.Box3().setFromObject(obj)
 const size=box.getSize(new T.Vector3())
 let s=1
 if(targetLength&&size.z>.01)s=targetLength/Math.max(size.z,size.x)
 else if(targetHeight&&size.y>.01)s=targetHeight/size.y
 obj.scale.multiplyScalar(s)
 box.setFromObject(obj)
 const center=box.getCenter(new T.Vector3())
 obj.position.x-=center.x
 obj.position.z-=center.z
 obj.position.y-=box.min.y
 obj.traverse(n=>{
  if(!n.isMesh)return
  n.castShadow=true;n.receiveShadow=true
  if(n.material){
   n.material.envMapIntensity=Math.max(n.material.envMapIntensity||1,1.35)
   n.material.needsUpdate=true
  }
 })
 return obj
}

// Replaces procedural vehicle body if ./models/<vehicle>.glb exists
export async function tryEnhanceVehicle(vehicleObj){
 const gltf=await fetchModel(vehicleObj.name)
 if(!gltf)return false
 const root=gltf.scene.clone(true)
 const targetLen=vehicleObj.name==='Campus Bus'?9.5:vehicleObj.s.base*1.7
 normalizeModel(root,null,targetLen)
 vehicleObj.body.clear()
 vehicleObj.body.add(root)
 return true
}

// Replaces procedural character rig with a rigged GLB + Mixamo-style AnimationMixer if present
export async function tryEnhanceCharacter(key,targetHeight=1.84){
 const gltf=await fetchModel(key)
 if(!gltf)return null
 const root=cloneSkel(gltf.scene)
 normalizeModel(root,targetHeight,null)
 const mixer=gltf.animations.length?new T.AnimationMixer(root):null
 const actions={}
 if(mixer){
  for(const clip of gltf.animations){
   const n=clip.name.toLowerCase()
   if(n.includes('idle'))actions.idle=mixer.clipAction(clip)
   else if(n.includes('run')||n.includes('sprint'))actions.run=mixer.clipAction(clip)
   else if(n.includes('walk'))actions.walk=mixer.clipAction(clip)
   else if(n.includes('punch')||n.includes('jab')||n.includes('hook')||n.includes('fight'))actions.punch=mixer.clipAction(clip)
   else if(n.includes('kick'))actions.kick=mixer.clipAction(clip)
   else if(n.includes('hit')||n.includes('react'))actions.hit=mixer.clipAction(clip)
   else if(n.includes('ko')||n.includes('fall')||n.includes('die'))actions.ko=mixer.clipAction(clip)
  }
  const fallback=mixer.clipAction(gltf.animations[0])
  actions.idle||=fallback
  actions.idle.play()
 }
 let cur='idle'
 return {
  root,mixer,
  update(dt,speed,act){
   if(!mixer)return
   const want=act==='ko'?'ko':act==='kick'?'kick':(act==='jab'||act==='cross'||act==='hook')?'punch':act==='hit'?'hit':Math.abs(speed)>4.6?'run':Math.abs(speed)>.4?'walk':'idle'
   const next=actions[want]||actions.idle
   if(next&&want!==cur){
    const prev=actions[cur]
    next.reset().fadeIn(.14).play()
    if(prev&&prev!==next)prev.fadeOut(.14)
    cur=want
   }
   mixer.update(dt)
  }
 }
}
