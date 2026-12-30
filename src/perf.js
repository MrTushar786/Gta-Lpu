import {T,clamp} from './engine'

// GPU output is always UHD at 16:9. Keep the viewport aspect on other screens.
// Software rendering uses the physical viewport to avoid copying invisible pixels.
export function createPerfManager(renderer,camera,sun){
 const canvas=document.getElementById('view'),gl=renderer?.getContext()
 const limit=gl?Math.min(3840,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),gl.getParameter(gl.MAX_TEXTURE_SIZE)):3840
 let outW,outH,inW,inH,scale,minScale
 let elapsed=0,frames=0,fps=0,stable=0,cooldown=1,skip=true
 let fastest=Infinity,slowest=0,budget=1000/120
 function resizeScene(next){
  scale=clamp(next,minScale,1)
  inW=Math.max(1,Math.round(outW*scale))
  inH=Math.max(1,Math.round(outH*scale))
 }
 function reset(){skip=true;elapsed=frames=stable=slowest=0;fastest=Infinity}
 function onResize(){
  const w=Math.max(1,innerWidth),h=Math.max(1,innerHeight)
  const factor=Math.min(limit/w,Math.min(2160,limit)/h,renderer?Infinity:devicePixelRatio||1)
  outW=Math.max(1,Math.round(w*factor));outH=Math.max(1,Math.round(h*factor))
  camera.aspect=w/h;camera.updateProjectionMatrix()
  if(renderer){
   renderer.setDrawingBufferSize(outW,outH,1)
   outW=gl.drawingBufferWidth;outH=gl.drawingBufferHeight
  }else{canvas.width=outW;canvas.height=outH}
  const pixels=outW*outH
  minScale=Math.min(1,Math.sqrt((renderer?1280*720:832*468)/pixels))
  resizeScene(scale??Math.sqrt((renderer?2560*1440:1152*648)/pixels))
  reset()
 }
 if(renderer){
  renderer.shadowMap.type=T.PCFShadowMap
  sun.shadow.mapSize.setScalar(Math.min(1536,limit))
  renderer.shadowMap.needsUpdate=true
 }
 onResize()
 return {
  onResize,reset,
  get scale(){return scale},
  get inW(){return inW},
  get inH(){return inH},
  get reach(){return clamp(scale*1.55,.45,1)},
  tick(dt){
   if(skip||dt<=0||document.hidden){skip=false;return}
   frames++;elapsed+=dt;cooldown-=dt
   fastest=Math.min(fastest,dt);slowest=Math.max(slowest,dt)
   if(elapsed<.5||frames<3)return
   const ms=1000*elapsed/frames
   fps=1000/ms
   // Don't keep reducing detail on displays pacing the game at 60/75/90 Hz.
   if(slowest-fastest<.0015&&ms>9&&ms<17.5)budget=ms
   if(ms<budget*.9)budget=1000/120
   elapsed=frames=slowest=0;fastest=Infinity
   if(cooldown>0)return
   if(ms>budget*1.09){
    resizeScene(scale*clamp(Math.sqrt(budget/ms),.76,.94))
    stable=0;cooldown=.6
   }else if(ms<budget*1.035){
    if(++stable>=4){resizeScene(scale+.05);stable=0;cooldown=.5}
   }else stable=0
  },
  stats(){
   const rate=fps?Math.round(fps)+' FPS':'Measuring FPS'
   return (renderer?'':'Software 3D \u00b7 ')+rate+' \u00b7 '+(inW===outW?'':inW+'\u00d7'+inH+' \u2192 ')+outW+'\u00d7'+outH
  }
 }
}
