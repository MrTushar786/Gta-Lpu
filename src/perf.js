// Dynamic Resolution Scaling (DRS) + 60 FPS Low-End / 4K Quality Tier Manager.
// Matches native display pixels up to 4K UHD (3840x2160) by default (no wasted 4K blit
// on 1080p/768p laptops), and scales internal 3D scene resolution smoothly to lock 60 FPS.
import {T,clamp} from './engine'

const MAX_W=3840,MAX_H=2160

export const PRESETS={
 low:{
  label:'Low-End (60 FPS)',
  note:'Zero shadows · baked sky IBL · FSR sharp · iGPU max FPS',
  startPx:960*540,minScale:.45,maxScale:.90,
  shadows:false,shadowSoft:false,shadowSize:512,shadowSpan:0,
  mirror:false,post:false,grass:false,detail:false,
  cullDist:170,floraDist:140,crowdDist:38,sharp:.16,contactOpacity:.70,poolOpacity:.42,
 },
 perf:{
  label:'Performance (60 FPS)',
  note:'1024 PCF shadows · Sky IBL wet sheen · FSR sharp · fast',
  startPx:1280*720,minScale:.45,maxScale:1.0,
  shadows:true,shadowSoft:false,shadowSize:1024,shadowSpan:34,
  mirror:false,post:false,grass:true,detail:true,
  cullDist:210,floraDist:175,crowdDist:48,sharp:.15,contactOpacity:.56,poolOpacity:.36,
 },
 balanced:{
  label:'High Quality (60 FPS)',
  note:'Photo PBR + 1024 PCF shadows + FSR/ACES · smooth 60 FPS',
  startPx:1600*900,minScale:.45,maxScale:1.0,
  shadows:true,shadowSoft:false,shadowSize:1024,shadowSpan:40,
  mirror:false,post:false,grass:true,detail:true,
  cullDist:235,floraDist:205,crowdDist:56,sharp:.13,contactOpacity:.44,poolOpacity:.24,
 },
 ultra:{
  label:'Ultra (Cinematic)',
  note:'2048 soft shadows · Live planar mirror · GTAO · HDR Bloom',
  startPx:1920*1080,minScale:.50,maxScale:1.0,
  shadows:true,shadowSoft:true,shadowSize:2048,shadowSpan:48,
  mirror:true,post:true,grass:true,detail:true,
  cullDist:265,floraDist:245,crowdDist:70,sharp:.11,contactOpacity:.32,poolOpacity:.14,
 },
}

export const PRESET_ORDER=['low','perf','balanced','ultra']

function isSoftwareGL(renderer){
 if(!renderer)return true
 try{
  const gl=renderer.getContext()
  const dbg=gl.getExtension('WEBGL_debug_renderer_info')
  const name=(dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER))||''
  return /swiftshader|llvmpipe|software|mesa offscreen/i.test(name)
 }catch{return false}
}

export function createPerfManager(renderer,camera,sun,{initial='balanced',targetFps=60,force4k=false,mirrorOverride=null}={}){
 let tier=PRESETS[initial]?initial:'balanced'
 let cfg=PRESETS[tier]
 let vsr4k=!!force4k
 let liveMirror=mirrorOverride
 let scale=.75
 let outW=1280,outH=720,inW=1280,inH=720
 let windowTime=0,windowSum=0,windowFrames=0,cooldown=0.8,skip=true
 let avgMs=1000/targetFps,fps=targetFps
 const targetMs=1000/targetFps
 const swGL=isSoftwareGL(renderer)

 function computeOutput(){
  const vw=Math.max(320,innerWidth),vh=Math.max(180,innerHeight)
  const want4k=renderer&&!swGL&&vw>750&&vsr4k
  if(want4k){
   const k=Math.min(MAX_W/vw,MAX_H/vh)
   outW=Math.max(vw,Math.round(vw*k))
   outH=Math.max(vh,Math.round(vh*k))
  }else{
   const dpr=renderer?Math.min(Math.max(devicePixelRatio||1,1),2):1
   const cap=Math.min(dpr,MAX_W/vw,MAX_H/vh)
   outW=Math.max(320,Math.round(vw*cap))
   outH=Math.max(180,Math.round(vh*cap))
  }
  camera.aspect=vw/vh
  camera.updateProjectionMatrix()
  if(renderer){
   renderer.setPixelRatio(1)
   renderer.setSize(outW,outH,false)
  }else{
   const c=document.getElementById('view')
   if(c){c.width=outW;c.height=outH}
  }
 }

 function applyScale(s){
  scale=clamp(s,cfg.minScale,cfg.maxScale)
  inW=clamp(Math.round(outW*scale),renderer?480:384,MAX_W)
  inH=clamp(Math.round(outH*scale),renderer?270:216,MAX_H)
 }

 function applyPreset(name){
  tier=PRESETS[name]?name:'balanced'
  cfg=PRESETS[tier]
  computeOutput()
  const ideal=Math.sqrt(cfg.startPx/Math.max(1,outW*outH))
  scale=clamp(ideal,cfg.minScale,cfg.maxScale)
  if(renderer){
   renderer.shadowMap.enabled=cfg.shadows
   const wantType=cfg.shadowSoft?T.PCFSoftShadowMap:T.PCFShadowMap
   if(renderer.shadowMap.type!==wantType){
    renderer.shadowMap.type=wantType
    renderer.shadowMap.needsUpdate=true
   }
   sun.castShadow=cfg.shadows
   if(cfg.shadows){
    if(sun.shadow.mapSize.x!==cfg.shadowSize||sun.shadow.mapSize.y!==cfg.shadowSize){
     sun.shadow.mapSize.set(cfg.shadowSize,cfg.shadowSize)
     if(sun.shadow.map){sun.shadow.map.dispose();sun.shadow.map=null}
    }
    renderer.shadowMap.needsUpdate=true
   }
  }
  windowTime=windowSum=windowFrames=0
  cooldown=0.8;skip=true
  applyScale(scale)
  return cfg
 }

 applyPreset(tier)

 return {
  get tier(){return tier},
  get cfg(){return cfg},
  get mirror(){return liveMirror!==null?liveMirror:cfg.mirror},
  get vsr4k(){return vsr4k},
  get scale(){return scale},
  get outW(){return outW},
  get outH(){return outH},
  get inW(){return inW},
  get inH(){return inH},
  get reach(){return clamp(scale*1.35,.50,1)},
  get avgMs(){return avgMs},
  get fps(){return fps},
  setTier(name){return applyPreset(name)},
  set4k(on){vsr4k=!!on;applyPreset(tier)},
  setMirror(v){liveMirror=v},
  onResize(){computeOutput();applyScale(scale)},
  reset(){skip=true;windowTime=windowSum=windowFrames=0},
  // Call once per rendered frame with real wall-clock dt (seconds)
  tick(dt){
   if(skip||dt<=0||dt>.25||document.hidden){skip=false;return}
   if(cooldown>0)cooldown-=dt
   const ms=dt*1000
   windowTime+=dt;windowSum+=ms;windowFrames++
   if(windowTime<.40||windowFrames<4)return
   avgMs=windowSum/windowFrames
   fps=avgMs>.1?1000/avgMs:60
   windowTime=windowSum=windowFrames=0
   if(cooldown>0)return
   let next=scale
   if(avgMs>targetMs*1.28){
    next=Math.max(cfg.minScale,scale-0.09)
   }else if(avgMs>targetMs*1.08){
    next=Math.max(cfg.minScale,scale-0.045)
   }else if(avgMs<targetMs*0.76){
    next=Math.min(cfg.maxScale,scale+0.025)
   }
   next=Math.round(next/0.025)*0.025
   if(Math.abs(next-scale)>0.01){
    applyScale(next)
    cooldown=0.55
   }
  },
  stats(){
   const is4k=outW>=3200
   const tag=inW>=outW-4?(is4k?'Native 4K':'Native'):(is4k?'FSR 4K':'FSR')
   return (renderer?'':'Software 3D · ')+Math.round(fps)+' FPS · '+avgMs.toFixed(1)+' ms · '+inW+'×'+inH+' → '+outW+'×'+outH+' ('+tag+')'
  },
 }
}
