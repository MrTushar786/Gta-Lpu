// Dynamic Resolution Scaling (DRS) + 4K UHD Bicubic FSR/RCAS Super-Resolution Manager.
// Decouples internal 3D pixel budgets from the 4K output canvas so 4K runs at the SAME FPS
// as 1080p/1440p with crisp edge-reconstructed geometry, brickwork, and UI.
import {T,clamp} from './engine'

const MAX_W=3840,MAX_H=2160

export const PRESETS={
 low:{
  label:'Low-End 4K (Max FPS)',
  note:'Zero shadows · baked IBL · 720p→4K Bicubic FSR · fastest',
  startPx:1280*720,minPx:960*540,maxPx:1600*900,minScale:.50,maxScale:1.0,
  shadows:false,shadowSoft:false,shadowSize:512,shadowSpan:0,
  mirror:false,post:false,direct:true,grass:false,detail:false,
  cullDist:165,floraDist:130,crowdDist:38,sharp:.18,contactOpacity:.70,poolOpacity:.42,
 },
 perf:{
  label:'Performance 4K',
  note:'1024 PCF shadows · Sky IBL sheen · 900p→4K Bicubic FSR',
  startPx:1600*900,minPx:1280*720,maxPx:1920*1080,minScale:.55,maxScale:1.0,
  shadows:true,shadowSoft:false,shadowSize:1024,shadowSpan:34,
  mirror:false,post:false,direct:false,grass:true,detail:true,
  cullDist:205,floraDist:170,crowdDist:48,sharp:.16,contactOpacity:.56,poolOpacity:.36,
 },
 balanced:{
  label:'High Quality 4K',
  note:'Photo PBR + 1024 PCF shadows · 1080p→4K Bicubic FSR · crisp',
  startPx:1920*1080,minPx:1536*864,maxPx:2560*1440,minScale:.60,maxScale:1.0,
  shadows:true,shadowSoft:false,shadowSize:1024,shadowSpan:36,
  mirror:false,post:false,direct:false,grass:true,detail:true,
  cullDist:235,floraDist:205,crowdDist:56,sharp:.15,contactOpacity:.44,poolOpacity:.24,
 },
 ultra:{
  label:'Ultra 4K (Cinematic)',
  note:'2048 soft shadows · Live mirror · GTAO · HDR Bloom → 4K',
  startPx:2560*1440,minPx:1600*900,maxPx:3840*2160,minScale:.65,maxScale:1.0,
  shadows:true,shadowSoft:true,shadowSize:2048,shadowSpan:44,
  mirror:true,post:true,direct:false,grass:true,detail:true,
  cullDist:265,floraDist:245,crowdDist:70,sharp:.12,contactOpacity:.32,poolOpacity:.14,
 },
}

export const RESOLUTIONS={
 '4k':{label:'4K UHD (3840×2160)',short:'4K UHD',maxW:3840,maxH:2160,note:'Crispest output · Bicubic FSR 4K (default)'},
 '1440p':{label:'2K QHD (2560×1440)',short:'2K QHD',maxW:2560,maxH:1440,note:'Sharp big-screen balance'},
 '1080p':{label:'Full HD (1920×1080)',short:'1080p',maxW:1920,maxH:1080,note:'Crisp & smooth on most laptops'},
 '720p':{label:'HD (1280×720)',short:'720p',maxW:1280,maxH:720,note:'Lightest · maximum FPS'},
 'auto':{label:'Auto (Native Screen)',short:'Native',maxW:3840,maxH:2160,note:'Matches your monitor resolution'},
}
export const RES_ORDER=['4k','1440p','1080p','720p','auto']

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

export function createPerfManager(renderer,camera,sun,{initial='balanced',resolution='4k',targetFps=120,force4k=true,mirrorOverride=null}={}){
 let tier=PRESETS[initial]?initial:'balanced'
 let cfg=PRESETS[tier]
 let resKey=RESOLUTIONS[resolution]?resolution:(force4k?'4k':'auto')
 let vsr4k=resKey==='4k'
 let liveMirror=mirrorOverride
 let scale=.85
 let outW=1280,outH=720,inW=1280,inH=720
 let windowTime=0,windowSum=0,windowFrames=0,windowMin=1e9,windowMax=0
 let cooldown=0.7,skip=true
 let avgMs=1000/targetFps,fps=targetFps
 let effectiveFps=targetFps,effectiveTargetMs=1000/targetFps,vsyncHits=0
 const swGL=isSoftwareGL(renderer)

 let minS=.35,maxS=1.0
 const useDirect=()=>!!cfg.direct&&!vsr4k

 function computeOutput(){
  const vw=Math.max(320,innerWidth),vh=Math.max(180,innerHeight)
  const spec=RESOLUTIONS[resKey]||RESOLUTIONS['4k']
  const wantScaled=renderer&&!swGL&&vw>750&&resKey!=='auto'
  if(wantScaled){
   const k=Math.min(spec.maxW/vw,spec.maxH/vh)
   outW=Math.max(320,Math.round(vw*k))
   outH=Math.max(180,Math.round(vh*k))
  }else{
   const dpr=renderer?Math.min(Math.max(devicePixelRatio||1,1),2):1
   const cap=Math.min(dpr,MAX_W/vw,MAX_H/vh)
   outW=Math.max(320,Math.round(vw*cap))
   outH=Math.max(180,Math.round(vh*cap))
  }
  const outPx=Math.max(1,outW*outH)
  // Keep 3D render budget constant in 4K VSR so FPS stays locked while output stays crisp 4K;
  // cap Software 3D (!renderer) to a CPU-friendly internal resolution so fallback stays playable.
  if(!renderer){
   minS=.40
   maxS=.60
  }else if(wantScaled&&outW>=2200){
   minS=clamp(Math.sqrt(cfg.minPx/outPx),.28,1.0)
   maxS=clamp(Math.sqrt(cfg.maxPx/outPx),minS,1.0)
  }else{
   minS=cfg.minScale
   maxS=cfg.maxScale
  }
  camera.aspect=vw/vh
  camera.updateProjectionMatrix()
  if(renderer){
   renderer.setPixelRatio(1)
   const rw=useDirect()?inW:outW,rh=useDirect()?inH:outH
   renderer.setSize(rw,rh,false)
  }else{
   const c=document.getElementById('view')
   if(c){c.width=outW;c.height=outH}
  }
 }

 function applyScale(s){
  scale=clamp(s,minS,maxS)
  inW=clamp(Math.round(outW*scale),renderer?512:480,MAX_W)
  inH=clamp(Math.round(outH*scale),renderer?288:270,MAX_H)
  if(renderer&&useDirect()&&(renderer.domElement.width!==inW||renderer.domElement.height!==inH)){
   renderer.setSize(inW,inH,false)
  }
 }

 function applyPreset(name){
  tier=PRESETS[name]?name:'balanced'
  cfg=PRESETS[tier]
  computeOutput()
  const ideal=Math.sqrt((renderer?cfg.startPx:768*432)/Math.max(1,outW*outH))
  scale=clamp(ideal,minS,maxS)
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
  windowTime=windowSum=windowFrames=0;windowMin=1e9;windowMax=0
  cooldown=0.7;skip=true
  applyScale(scale)
  if(renderer&&!useDirect()&&(renderer.domElement.width!==outW||renderer.domElement.height!==outH)){
   renderer.setSize(outW,outH,false)
  }
  return cfg
 }

 applyPreset(tier)

 return {
  get tier(){return tier},
  get cfg(){return cfg},
  get mirror(){return liveMirror!==null?liveMirror:cfg.mirror},
  get vsr4k(){return vsr4k},
  get resolution(){return resKey},
  get resLabel(){return (RESOLUTIONS[resKey]||RESOLUTIONS['4k']).label},
  get scale(){return scale},
  get outW(){return outW},
  get outH(){return outH},
  get inW(){return inW},
  get inH(){return inH},
  get direct(){return useDirect()},
  get reach(){return clamp(scale*(vsr4k?1.9:1.35),.62,1)},
  get avgMs(){return avgMs},
  get fps(){return fps},
  get targetFps(){return effectiveFps},
  setTier(name){return applyPreset(name)},
  setResolution(key){resKey=RESOLUTIONS[key]?key:'4k';vsr4k=resKey==='4k';return applyPreset(tier)},
  set4k(on){resKey=on?'4k':'auto';vsr4k=!!on;applyPreset(tier)},
  setMirror(v){liveMirror=v},
  onResize(){computeOutput();applyScale(scale)},
  reset(){skip=true;windowTime=windowSum=windowFrames=0;windowMin=1e9;windowMax=0},
  // Call once per rendered frame with real wall-clock dt (seconds)
  tick(dt){
   if(skip||dt<=0||dt>.25||document.hidden){skip=false;return}
   if(cooldown>0)cooldown-=dt
   const ms=dt*1000
   windowTime+=dt;windowSum+=ms;windowFrames++
   if(ms<windowMin)windowMin=ms
   if(ms>windowMax)windowMax=ms
   if(windowTime<.38||windowFrames<4)return
   avgMs=windowSum/windowFrames
   fps=avgMs>.1?1000/avgMs:effectiveFps
   // Detect a 60 Hz display vsync lock so we stay razor sharp instead of shrinking for 120 Hz
   if(effectiveFps>65&&renderer&&!swGL){
    if(avgMs>=15.7&&avgMs<=17.6&&windowMin>=14.8&&windowMax<=19.2){
     if(++vsyncHits>=3){effectiveFps=60;effectiveTargetMs=16.67}
    }else if(avgMs<14.2){vsyncHits=0}
   }
   windowTime=windowSum=windowFrames=0;windowMin=1e9;windowMax=0
   if(cooldown>0)return
   let next=scale
   if(avgMs>effectiveTargetMs*1.30){
    next=Math.max(minS,scale-0.06)
   }else if(avgMs>effectiveTargetMs*1.10){
    next=Math.max(minS,scale-0.03)
   }else if(avgMs<effectiveTargetMs*0.78){
    next=Math.min(maxS,scale+0.025)
   }
   next=Math.round(next/0.02)*0.02
   if(Math.abs(next-scale)>0.01){
    applyScale(next)
    cooldown=0.50
   }
  },
  stats(){
   const is4k=outW>=3200,is2k=!is4k&&outW>=2200
   const resTag=is4k?' 4K':(is2k?' 2K':'')
   const tag=useDirect()?'Direct':(inW>=outW-4?('Native'+resTag):('FSR'+resTag))
   return (renderer?'':'Software 3D · ')+Math.round(fps)+' FPS · '+avgMs.toFixed(1)+' ms · '+inW+'×'+inH+' → '+outW+'×'+outH+' ('+tag+')'
  },
 }
}
