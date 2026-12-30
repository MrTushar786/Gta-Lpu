// Dynamic Resolution Scaling (DRS) + Low-End 60 FPS Quality Tier Manager.
// Targets locked 16.67 ms (60 FPS) by smoothly adapting internal WebGL render scale
// (0.50x-1.0x, native 4K HTML/CSS UI stays razor-sharp) with hysteresis to avoid pumping.
import {clamp} from './engine'

export const PRESETS={
 low:{
  label:'Ultra-Low (iGPU)',
  note:'No shadow map · blob shadows · zero post-FX · DRS 0.45–0.75×',
  minScale:.45,maxScale:.75,startScale:.55,
  shadows:false,shadowSize:512,shadowSpan:0,
  mirror:false,post:false,grass:false,detail:false,
  cullDist:195,floraDist:170,contactOpacity:.72,poolOpacity:.42,
 },
 perf:{
  label:'Performance (60 FPS)',
  note:'Forward PBR + baked sky IBL · 1024 shadow · DRS 0.55–1.0×',
  minScale:.55,maxScale:1.0,startScale:.75,
  shadows:true,shadowSize:1024,shadowSpan:32,
  mirror:false,post:false,grass:true,detail:true,
  cullDist:245,floraDist:220,contactOpacity:.58,poolOpacity:.36,
 },
 balanced:{
  label:'Balanced (Reflections)',
  note:'Live wet-road reflections · 1024 shadow · DRS 0.55–0.95×',
  minScale:.55,maxScale:.95,startScale:.75,
  shadows:true,shadowSize:1024,shadowSpan:42,
  mirror:true,post:false,grass:true,detail:true,
  cullDist:265,floraDist:240,contactOpacity:.44,poolOpacity:.24,
 },
 ultra:{
  label:'Ultra (Cinematic)',
  note:'GTAO + HDR Bloom + God Rays + Reflections · 2048 shadow',
  minScale:.60,maxScale:1.0,startScale:.85,
  shadows:true,shadowSize:2048,shadowSpan:48,
  mirror:true,post:true,grass:true,detail:true,
  cullDist:275,floraDist:260,contactOpacity:.32,poolOpacity:.14,
 },
}

export const PRESET_ORDER=['low','perf','balanced','ultra']

export function createPerfManager(renderer,camera,sun,{initial='perf',targetFps=60}={}){
 let tier=PRESETS[initial]?initial:'perf'
 let cfg=PRESETS[tier]
 let scale=cfg.startScale
 let windowTime=0,windowSum=0,windowFrames=0,cooldown=0
 let avgMs=1000/targetFps,fps=targetFps
 const targetMs=1000/targetFps

 function applyScale(s){
  scale=clamp(s,cfg.minScale,cfg.maxScale)
  const capW=tier==='ultra'?2560:1920
  const maxRatio=Math.min(devicePixelRatio||1,1.5,capW/Math.max(1,innerWidth))
  const effectiveRatio=clamp(maxRatio*scale,0.45,maxRatio)
  const w=Math.max(320,Math.round(innerWidth*effectiveRatio))
  const h=Math.max(180,Math.round(innerHeight*effectiveRatio))
  renderer.setPixelRatio(1)
  renderer.setSize(w,h,false)
  camera.aspect=innerWidth/Math.max(1,innerHeight)
  camera.updateProjectionMatrix()
 }

 function applyPreset(name){
  tier=PRESETS[name]?name:'perf'
  cfg=PRESETS[tier]
  scale=cfg.startScale
  renderer.shadowMap.enabled=cfg.shadows
  sun.castShadow=cfg.shadows
  if(cfg.shadows){
   if(sun.shadow.mapSize.x!==cfg.shadowSize||sun.shadow.mapSize.y!==cfg.shadowSize){
    sun.shadow.mapSize.set(cfg.shadowSize,cfg.shadowSize)
    if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
   }
   renderer.shadowMap.needsUpdate=true
  }
  windowTime=windowSum=windowFrames=0
  cooldown=0.8
  applyScale(scale)
  return cfg
 }

 // Apply initial tier immediately
 applyPreset(tier)

 return {
  get tier(){return tier},
  get cfg(){return cfg},
  get scale(){return scale},
  get avgMs(){return avgMs},
  get fps(){return fps},
  setTier(name){return applyPreset(name)},
  onResize(){applyScale(scale)},
  // Call once per rendered frame with real wall-clock dt (seconds)
  tick(dt){
   if(dt<=0||dt>.25)return
   if(cooldown>0)cooldown-=dt
   const ms=dt*1000
   windowTime+=dt;windowSum+=ms;windowFrames++
   if(windowTime<.40||windowFrames<4)return
   avgMs=windowSum/windowFrames
   fps=avgMs>.1?1000/avgMs:60
   windowTime=windowSum=windowFrames=0
   if(cooldown>0)return
   let next=scale
   if(avgMs>targetMs*1.06)next=Math.max(cfg.minScale,scale-0.05)
   else if(avgMs<targetMs*0.78)next=Math.min(cfg.maxScale,scale+0.025)
   next=Math.round(next/0.025)*0.025
   if(Math.abs(next-scale)>0.01){
    applyScale(next)
    cooldown=0.65
   }
  },
  stats(){
   const cw=renderer.domElement.width,ch=renderer.domElement.height
   return Math.round(fps)+' FPS · '+avgMs.toFixed(1)+' ms · '+cw+'×'+ch+' ('+scale.toFixed(2)+'×)'
  },
 }
}
