// Dynamic Resolution Scaling (DRS) + 4K/60 FPS Low-End Quality Tier Manager.
// Keeps swapchain & UI locked at up to 4K UHD (3840x2160) while adapting internal 3D
// render target + FSR/RCAS spatial sharpening to hold locked 16.67 ms (60 FPS).
import {T,clamp} from './engine'

const MAX_W=3840,MAX_H=2160

export const PRESETS={
 low:{
  label:'Low',
  note:'Zero shadow map · baked sky IBL · FSR/RCAS · iGPU 60 FPS',
  startPx:1280*720,minScale:.42,maxScale:.90,
  shadows:false,shadowSoft:false,shadowSize:512,shadowSpan:0,
  mirror:false,post:false,grass:false,detail:true,vsr4k:false,
  cullDist:185,floraDist:155,crowdDist:42,sharp:.16,contactOpacity:.70,poolOpacity:.42,
 },
 perf:{
  label:'Performance',
  note:'1080p→4K FSR/RCAS · PCF shadows · Sky IBL wet sheen',
  startPx:1600*900,minScale:.40,maxScale:1.0,
  shadows:true,shadowSoft:false,shadowSize:1024,shadowSpan:34,
  mirror:false,post:false,grass:true,detail:true,vsr4k:true,
  cullDist:225,floraDist:195,crowdDist:54,sharp:.15,contactOpacity:.56,poolOpacity:.36,
 },
 balanced:{
  label:'High Quality',
  note:'1080p/1440p→4K FSR/RCAS · Soft shadows · Glossy asphalt',
  startPx:1920*1080,minScale:.45,maxScale:1.0,
  shadows:true,shadowSoft:true,shadowSize:1536,shadowSpan:42,
  mirror:true,post:true,grass:true,detail:true,vsr4k:true,
  cullDist:255,floraDist:230,crowdDist:64,sharp:.13,contactOpacity:.44,poolOpacity:.24,
 },
 ultra:{
  label:'4K Ultra (Cinematic)',
  note:'4K FSR/RCAS · Live planar mirror · GTAO · HDR Bloom · God rays',
  startPx:2560*1440,minScale:.50,maxScale:1.0,
  shadows:true,shadowSoft:true,shadowSize:2048,shadowSpan:48,
  mirror:true,post:true,grass:true,detail:true,vsr4k:true,
  cullDist:275,floraDist:260,crowdDist:76,sharp:.11,contactOpacity:.32,poolOpacity:.14,
 },
}

export const PRESET_ORDER=['low','perf','balanced','ultra']

export function graphicsClass(renderer){
 try{
  const gl=renderer.getContext()
  const dbg=gl.getExtension('WEBGL_debug_renderer_info')
  const name=(dbg?gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER))||''
  if(/swiftshader|llvmpipe|software|mesa offscreen/i.test(name))return 'software'
  if(/Intel.*(UHD|HD Graphics|Iris)/i.test(name))return 'integrated'
 }catch{}
 return 'standard'
}

export function createPerfManager(renderer,camera,sun,{initial='balanced',targetFps=60,force4k=true,mirrorOverride=null}={}){
 let tier=PRESETS[initial]?initial:'balanced'
 let cfg=PRESETS[tier]
 let vsr4k=force4k
 let liveMirror=mirrorOverride
 let scale=.55
 let outW=1920,outH=1080,inW=1920,inH=1080
 let windowTime=0,windowSum=0,windowFrames=0,cooldown=0,lowHeadroomHits=0
 let avgMs=1000/targetFps,fps=targetFps
 const targetMs=1000/targetFps
 const swGL=graphicsClass(renderer)==='software'

 function computeOutput(){
  const vw=Math.max(320,innerWidth),vh=Math.max(180,innerHeight)
  const want4k=!swGL&&vw>750&&(vsr4k&&cfg.vsr4k)
  if(want4k){
   const k=Math.min(MAX_W/vw,MAX_H/vh)
   outW=Math.max(vw,Math.round(vw*k))
   outH=Math.max(vh,Math.round(vh*k))
  }else{
   const limit=swGL?960: tier==='low'?1280:tier==='perf'?1600:MAX_W
   const cap=Math.min(Math.max(devicePixelRatio||1,1),limit/vw,(limit*9/16)/vh)
   outW=Math.max(320,Math.round(vw*cap))
   outH=Math.max(180,Math.round(vh*cap))
  }
  renderer.setPixelRatio(1)
  renderer.setSize(outW,outH,false)
  camera.aspect=vw/vh
  camera.updateProjectionMatrix()
 }

 function applyScale(s){
  scale=clamp(s,cfg.minScale,cfg.maxScale)
  inW=clamp(Math.round(outW*scale),480,MAX_W)
  inH=clamp(Math.round(outH*scale),270,MAX_H)
 }

 function applyPreset(name){
  tier=PRESETS[name]?name:'balanced'
  cfg=PRESETS[tier]
  lowHeadroomHits=0
  computeOutput()
  const ideal=Math.sqrt(cfg.startPx/Math.max(1,outW*outH))
  scale=clamp(ideal,cfg.minScale,cfg.maxScale)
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
  windowTime=windowSum=windowFrames=0
  cooldown=0.6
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
  get avgMs(){return avgMs},
  get fps(){return fps},
  setTier(name){return applyPreset(name)},
  set4k(on){vsr4k=!!on;applyPreset(tier)},
  setMirror(v){liveMirror=v},
  onResize(){computeOutput();applyScale(scale)},
  // Call once per rendered frame with real wall-clock dt (seconds)
  tick(dt){
   if(dt<=0||document.hidden)return
   dt=Math.min(dt,.25)
   if(cooldown>0)cooldown-=dt
   const ms=dt*1000
   windowTime+=dt;windowSum+=ms;windowFrames++
   if(windowTime<.35||windowFrames<4)return
   avgMs=windowSum/windowFrames
   fps=avgMs>.1?1000/avgMs:60
   windowTime=windowSum=windowFrames=0
   if(cooldown>0)return
   let next=scale
   if(avgMs>targetMs*1.25){
    next=Math.max(cfg.minScale,scale-0.08)
    if(scale<=cfg.minScale+.02&&vsr4k&&!swGL&&++lowHeadroomHits>=3){
     // Automatic scanout fallback so even integrated iGPUs never feel lag
     vsr4k=false;computeOutput();lowHeadroomHits=0
    }
   }else if(avgMs>targetMs*1.06){
    next=Math.max(cfg.minScale,scale-0.04)
   }else if(avgMs<targetMs*0.76){
    lowHeadroomHits=0
    next=Math.min(cfg.maxScale,scale+0.025)
   }else lowHeadroomHits=0
   next=Math.round(next/0.025)*0.025
   if(Math.abs(next-scale)>0.01){
    applyScale(next)
    cooldown=0.50
   }
  },
  stats(){
   const is4k=outW>=3200
   const tag=inW>=outW-4?(is4k?'Native 4K':'Native'):(is4k?'FSR 4K':'FSR')
   return Math.round(fps)+' FPS · '+avgMs.toFixed(1)+' ms · '+inW+'×'+inH+' → '+outW+'×'+outH+' ('+tag+')'
  },
 }
}
