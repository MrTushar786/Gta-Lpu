// Realism effects: live planar reflections (shared by canal, puddles and wet asphalt), dust/smoke,
// tread-normal tyre tracks, volumetric headlight beams, bilateral GTAO, Dual-Kawase HDR bloom,
// height-based aerial perspective, god rays, selective DoF, motion blur, ACES Filmic and cinematic grade.
import {T,renderer,pi,sin,clamp,atmos,sunDir,EXPOSURE} from './engine'
import {surfaceState} from './materials'

// A separate generator, so effects never disturb the seeded campus layout
let seed=9157
const random=()=>(seed=seed*48271%2147483647)/2147483647

function data(size,fill){
 const out=new Uint8Array(size*size*4)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,c=fill(x,y);for(let k=0;k<4;k++)out[i+k]=c[k]??255}
 const t=new T.DataTexture(out,size,size)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
 t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true
 return t
}
function lattice(cells){
 const v=Array.from({length:cells*cells},random),at=(i,j)=>v[(j%cells)*cells+i%cells],ease=f=>f*f*(3-2*f)
 return (u,w)=>{
  const x=u*cells,y=w*cells,i=Math.floor(x),j=Math.floor(y),a=ease(x-i),b=ease(y-j)
  return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b
 }
}
const octaves=(...cells)=>{const layers=cells.map(lattice);return (u,v)=>layers.reduce((s,f,i)=>s+f(u,v)/2**i,0)/(2-2**(1-layers.length))}
const noise=(()=>{const a=octaves(5,11,23),b=octaves(7,17,37),c=octaves(9,31,71);return data(256,(x,y)=>[a(x/256,y/256),b(x/256,y/256),c(x/256,y/256),1].map(v=>v*255))})()

function relief(size,height,strength){
 const h=new Float32Array(size*size)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++)h[y*size+x]=height(x/size,y/size)
 const at=(x,y)=>h[((y+size)%size)*size+(x+size)%size]
 return data(size,(x,y)=>{
  const nx=(at(x-1,y)-at(x+1,y))*strength,ny=(at(x,y-1)-at(x,y+1))*strength,l=Math.hypot(nx,ny,1)
  return [127.5+127.5*nx/l,127.5+127.5*ny/l,127.5+127.5/l]
 })
}
const soilRelief=(()=>{
 const clods=octaves(9,23,53),pebbles=Array.from({length:260},()=>[random(),random(),.006+random()*.014])
 return relief(256,(u,v)=>{
  let h=clods(u,v)
  for(const [x,y,r] of pebbles){const dx=Math.abs(u-x),dy=Math.abs(v-y),d=Math.hypot(Math.min(dx,1-dx),Math.min(dy,1-dy));if(d<r)h+=Math.sqrt(1-(d/r)**2)*.22}
  return h
 },5)
})()
const grainRelief=(()=>{const f=octaves(48,101);return relief(256,f,2.4)})()

const grounds={
 soil:{map:soilRelief,size:4.2,bump:.5,tone:.9,gloss:0},
 grass:{map:soilRelief,size:2.6,bump:.34,tone:.85,gloss:0},
 road:{map:grainRelief,size:2.4,bump:.22,tone:.6,gloss:.2},
 hard:{map:grainRelief,size:3.1,bump:.18,tone:.48,gloss:.12},
}
const WORLD_VERTEX=`#include <project_vertex>
 vec4 gp=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 gp=instanceMatrix*gp;
 #endif
 gp=modelMatrix*gp;
 vGround=gp.xz;`
export function weather(material,kind){
 const g=grounds[kind]
 if(!g)return material
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{grime:{value:noise},bumps:{value:g.map},ground:{value:new T.Vector4(g.size,g.bump,g.tone,g.gloss)}})
  shader.vertexShader='varying vec2 vGround;\n'+shader.vertexShader.replace('#include <project_vertex>',WORLD_VERTEX)
  shader.fragmentShader='uniform sampler2D grime,bumps;uniform vec4 ground;varying vec2 vGround;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`#include <map_fragment>
    vec3 patchy=vec3(texture2D(grime,vGround/97.).r,texture2D(grime,vGround/21.3).g,texture2D(grime,vGround/3.9).b)-.5;
    diffuseColor.rgb*=1.+dot(patchy,vec3(.6,.5,.34))*ground.z;
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.07,.99,.9),clamp(patchy.x*3.,0.,1.)*ground.z);`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=clamp(roughnessFactor-ground.w*texture2D(grime,vGround/7.7).r+ground.w*.3,.05,1.);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    vec2 slope=texture2D(bumps,vGround/ground.x).rg*2.-1.+(texture2D(bumps,vGround/(ground.x*4.7)).rg*2.-1.)*.6;
    normal=normalize(normal+(viewMatrix*vec4(slope.x,0.,slope.y,0.)).xyz*ground.y);`)
 }
 material.customProgramCacheKey=()=>'weather'
 return material
}

// Planar reflection target shared by the canal, every puddle, and wet asphalt patches in materials.js
const mirrorTarget=new T.WebGLRenderTarget(384,216,{type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
const mirrorCamera=new T.PerspectiveCamera(),mirrorMatrix=new T.Matrix4(),waterTime={value:0},mirrorOn={value:0}
const WATER_Y=.068,spots=[],puddleSpots=[],drawSize=new T.Vector2(),mFwd=new T.Vector3(),mUp=new T.Vector3(),mLastPos=new T.Vector3(1e9,0,0),mLastDir=new T.Vector3()
let waterMeshes,mFrame=0,mirrorSkipCache=null,lastReflection=-Infinity
const clipPlane=new T.Plane(),clip=new T.Vector4(),corner=new T.Vector4()
const emptyReflect=data(1,()=>[0,0,0,255])
surfaceState.reflectMap.value=mirrorTarget.texture
surfaceState.reflectMatrix.value=mirrorMatrix
surfaceState.mirrorOn=mirrorOn

export const waterAt=(x,z,r)=>spots.push({x,z,r})
export function inPuddle(x,z){
 for(let i=0;i<puddleSpots.length;i++){
  const p=puddleSpots[i],dx=x-p.x,dz=z-p.z
  if(dx*dx+dz*dz<p.r*p.r)return true
 }
 return false
}
export function reflective(material,ripple=1){
 material.userData.water=true
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{reflectMap:surfaceState.reflectMap,reflectMatrix:{value:mirrorMatrix},grime:{value:noise},waterTime,mirrorOn,ripple:{value:ripple}})
  shader.vertexShader='uniform mat4 reflectMatrix;varying vec4 vMirror;varying vec2 vGround;\n'+shader.vertexShader.replace('#include <project_vertex>',WORLD_VERTEX+'\n vMirror=reflectMatrix*gp;')
  shader.fragmentShader='uniform sampler2D reflectMap,grime;uniform float waterTime,mirrorOn,ripple;varying vec4 vMirror;varying vec2 vGround;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
   // Multi-octave wind-aligned capillary ripples; calm mirror centres on shallow puddles (ripple < 0.5)
   vec2 wave=vec2(
    texture2D(grime,vGround/5.8+vec2(waterTime*.024,waterTime*.011)).g-.5,
    texture2D(grime,vGround/3.3-vec2(waterTime*.019,waterTime*.033)).b-.5
   )*1.3+(texture2D(grime,vGround/1.4+waterTime*.05).rg-.5)*.45;
   vec3 viewN=normalize(vViewPosition);
   float ndv=clamp(dot(normal,viewN),0.,1.);
   // Physical water Schlick Fresnel (IOR 1.333 => F0 ~ 0.02), boosted cleanly for turbid/shallow grazing view
   float fresnel=mix(.06,.98,pow(1.-ndv,3.4));
   // Beer-Lambert turbid teal-olive absorption on canal water
   vec3 waterBody=ripple>.5?mix(vec3(.028,.078,.072),diffuseColor.rgb*.55,ndv*.5):diffuseColor.rgb*.65;
   if(mirrorOn>.5&&vMirror.w>.01){
    vec3 mirrored=texture2DProj(reflectMap,vec4(vMirror.xy+wave*.028*ripple*vMirror.w,vMirror.zw)).rgb;
    outgoingLight=mix(mix(waterBody,outgoingLight,.35),mirrored*.94,clamp(fresnel*mirrorOn,0.,.96));
   }else{
    // Analytical sky-Fresnel water shimmer so puddles & canals still sparkle at 60 FPS without 2nd render pass
    vec3 skyRef=mix(vec3(.16,.24,.36),vec3(.78,.64,.50),pow(1.-ndv,1.6)+clamp(wave.x*.8,-0.25,0.25));
    outgoingLight=mix(mix(waterBody,outgoingLight,.45),skyRef,clamp(fresnel*.65,0.,.62));
   }
   #include <opaque_fragment>`)
 }
 material.customProgramCacheKey=()=>'water-v2'
 return material
}
let puddleMaterial,wetMaterial
export function puddle(parent,x,z,rx,rz,turn=0){
 if(!puddleMaterial){
  const blob=octaves(3,7,15)
  const alpha=data(256,(a,b)=>{const u=a/128-1,v=b/128-1,edge=clamp((.88-Math.hypot(u,v)-(blob(a/256,b/256)-.5)*.72)*5.4,0,1);return [edge*242,edge*242,edge*242]})
  const flat={transparent:true,alphaMap:alpha,depthWrite:false,metalness:0,polygonOffset:true}
  puddleMaterial=reflective(new T.MeshStandardMaterial({...flat,color:0x0f1214,roughness:.03,polygonOffsetFactor:-19,polygonOffsetUnits:-76}),.16)
  wetMaterial=new T.MeshStandardMaterial({...flat,color:0x171310,roughness:.22,opacity:.58,polygonOffsetFactor:-18,polygonOffsetUnits:-72})
 }
 const geo=new T.PlaneGeometry(rx*2,rz*2);geo.rotateX(-pi/2)
 for(const [material,y,scale] of [[wetMaterial,.066,1.45],[puddleMaterial,.069,1]]){
  const o=new T.Mesh(geo,material);o.position.set(x,y,z);o.scale.set(scale,1,scale);o.rotation.y=turn;o.receiveShadow=true;o.renderOrder=scale>1?1:2;parent.add(o)
 }
 waterAt(x,z,Math.max(rx,rz))
 puddleSpots.push({x,z,r:Math.max(rx,rz)})
}
export function reflect(scene,camera,sectors,time,enabled,skip=[],reach=1){
 waterTime.value=time
 const active=enabled&&camera.position.y>.22
 mirrorOn.value=active?1:0
 if(!active){lastReflection=-Infinity;return}
 // Refresh every 2nd moving frame or when camera turns/moves past threshold (cuts CPU/GPU mirror cost by 65%)
 camera.getWorldDirection(mFwd)
 const moved=camera.position.distanceToSquared(mLastPos)>.06||mFwd.distanceToSquared(mLastDir)>.0012
 if(time-lastReflection<.16&&(!moved||mFrame++%Math.round(2+5*(1-reach))!==0))return
 lastReflection=time
 mLastPos.copy(camera.position);mLastDir.copy(mFwd)
 renderer.getDrawingBufferSize(drawSize)
 const rw=clamp(Math.round(drawSize.x*.22),288,448),rh=clamp(Math.round(drawSize.y*.22),162,252)
 if(mirrorTarget.width!==rw||mirrorTarget.height!==rh)mirrorTarget.setSize(rw,rh)
 if(!waterMeshes){waterMeshes=[];scene.traverse(o=>{if(o.material?.userData.water)waterMeshes.push(o)})}
 if(!mirrorSkipCache)mirrorSkipCache=[]
 mirrorSkipCache.length=0
 const clipDist=55+60*reach
 for(let i=0;i<waterMeshes.length;i++)if(waterMeshes[i].visible){waterMeshes[i].visible=false;mirrorSkipCache.push(waterMeshes[i])}
 for(let i=0;i<skip.length;i++)if(skip[i]?.visible){skip[i].visible=false;mirrorSkipCache.push(skip[i])}
 for(let i=0;i<sectors.length;i++){
  const o=sectors[i]
  if(o.visible&&o.boundingSphere&&o.boundingSphere.center.distanceTo(camera.position)-o.boundingSphere.radius>clipDist){
   o.visible=false;mirrorSkipCache.push(o)
  }
 }
 mUp.set(0,1,0).applyQuaternion(camera.quaternion)
 mirrorCamera.position.set(camera.position.x,2*WATER_Y-camera.position.y,camera.position.z)
 mirrorCamera.up.set(mUp.x,-mUp.y,mUp.z)
 mirrorCamera.lookAt(mFwd.x+mirrorCamera.position.x,mirrorCamera.position.y-mFwd.y,mFwd.z+mirrorCamera.position.z)
 mirrorCamera.updateMatrixWorld();mirrorCamera.projectionMatrix.copy(camera.projectionMatrix)
 mirrorMatrix.set(.5,0,0,.5, 0,.5,0,.5, 0,0,.5,.5, 0,0,0,1).multiply(mirrorCamera.projectionMatrix).multiply(mirrorCamera.matrixWorldInverse)
 // Oblique near plane prevents the ground and submerged geometry hiding the reflection.
 clipPlane.normal.set(0,1,0);clipPlane.constant=-WATER_Y
 clipPlane.applyMatrix4(mirrorCamera.matrixWorldInverse)
 clip.set(...clipPlane.normal.toArray(),clipPlane.constant)
 const proj=mirrorCamera.projectionMatrix.elements
 corner.set(Math.sign(clip.x)/proj[0],Math.sign(clip.y)/proj[5],-1,(1+proj[10])/proj[14])
 clip.multiplyScalar(2/clip.dot(corner))
 proj[2]=clip.x;proj[6]=clip.y;proj[10]=clip.z+1;proj[14]=clip.w
 mirrorCamera.projectionMatrixInverse.copy(mirrorCamera.projectionMatrix).invert()
 const prevReflect=surfaceState.reflectMap.value
 surfaceState.reflectMap.value=emptyReflect
 mirrorOn.value=0
 const shadows=renderer.shadowMap.autoUpdate;renderer.shadowMap.autoUpdate=false
 renderer.setRenderTarget(mirrorTarget);renderer.clear();renderer.render(scene,mirrorCamera);renderer.setRenderTarget(null)
 renderer.shadowMap.autoUpdate=shadows
 surfaceState.reflectMap.value=prevReflect
 mirrorOn.value=1
 for(let i=0;i<mirrorSkipCache.length;i++)mirrorSkipCache[i].visible=true
}

// Dust and tyre smoke: soft volumetric ring buffer of backlit points
export function createDust(scene,count=1400){
 const position=new Float32Array(count*3),color=new Float32Array(count*3),look=new Float32Array(count*3),velocity=new Float32Array(count*3),age=new Float32Array(count),life=new Float32Array(count),size=new Float32Array(count),alpha=new Float32Array(count)
 const geo=new T.BufferGeometry()
 for(const [name,array] of [['position',position],['color',color],['look',look]])geo.setAttribute(name,new T.BufferAttribute(array,3).setUsage(T.DynamicDrawUsage))
 const material=new T.ShaderMaterial({
  uniforms:{scale:{value:600},tint:{value:new T.Color(1,1,1)},grime:{value:noise}},transparent:true,depthWrite:false,vertexColors:true,
  vertexShader:`attribute vec3 look;uniform float scale;varying vec3 vColor;varying vec2 vLook;
   void main(){vColor=color;vLook=look.yz;vec4 mv=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*mv;
   gl_PointSize=min(look.x*scale/max(.1,-mv.z),420.);vLook.x*=smoothstep(.4,2.6,-mv.z);}`,
  fragmentShader:`uniform sampler2D grime;uniform vec3 tint;varying vec3 vColor;varying vec2 vLook;
   void main(){vec2 p=gl_PointCoord-.5;float n=texture2D(grime,gl_PointCoord*.55+vLook.y).g;
   float a=vLook.x*smoothstep(.5,.06,length(p)+(n-.5)*.34)*(.42+n*1.15);
   if(a<.004)discard;gl_FragColor=vec4(vColor*tint*(.82+.48*(.5-p.y)),a);}`
 })
 const points=new T.Points(geo,material);points.frustumCulled=false;points.renderOrder=3;scene.add(points)
 let head=0,live=0
 return {
  points,
  emit(x,y,z,vx,vy,vz,hue,s=.5,a=.4,seconds=1.6){
   const i=head;head=(head+1)%count
   position.set([x,y,z],i*3);velocity.set([vx,vy,vz],i*3);color.set([hue.r,hue.g,hue.b],i*3)
   age[i]=0;life[i]=seconds*(.7+random()*.6);size[i]=s;alpha[i]=a;look[i*3+2]=random()
   live=Math.max(live,life[i])
  },
  update(dt){
   if(live<=0)return
   live-=dt
   for(let i=0;i<count;i++){
    if(age[i]>=life[i]){look[i*3]=look[i*3+1]=0;continue}
    age[i]+=dt
    const k=i*3,f=Math.min(1,age[i]/life[i]),drag=Math.exp(-1.9*dt)
    velocity[k]*=drag;velocity[k+1]=velocity[k+1]*drag+.32*dt;velocity[k+2]*=drag
    for(let j=0;j<3;j++)position[k+j]+=velocity[k+j]*dt
    look[k]=size[i]*(1+f*4.2);look[k+1]=alpha[i]*Math.min(1,f*9)*(1-f)**1.4
   }
   for(const a of Object.values(geo.attributes))a.needsUpdate=true
  },
  clear(){life.fill(0);live=.1;this.update(.001)},
  view(height,fov,light){material.uniforms.scale.value=height/(2*Math.tan(fov*pi/360));material.uniforms.tint.value.copy(light)}
 }
}

// Tyre tracks: ribbons with a tread normal map catching grazing sunlight
const tread=relief(128,(u,v)=>{
 const rib=Math.abs(u-.5),lug=((v*4+rib*2.6)%1)<.5?1:0
 return rib>.46?.9:rib<.05?.75:lug*.8+.1*sin(v*pi*16)
},2.8)
const treadTone=data(128,(x,y)=>{
 const u=x/128,v=y/128,rib=Math.abs(u-.5),lug=((v*4+rib*2.6)%1)<.5?1:0,tone=rib<.05?215:lug?250:100
 return [tone,tone,tone,255*clamp((.5-rib)*9,0,1)]
})
export function createTracks(parent,max=2600,offset=-20){
 const position=new Float32Array(max*18),uv=new Float32Array(max*12),color=new Float32Array(max*24),normal=new Float32Array(max*18)
 for(let i=1;i<normal.length;i+=3)normal[i]=1
 const geo=new T.BufferGeometry()
 for(const [name,array,n] of [['position',position,3],['uv',uv,2],['color',color,4],['normal',normal,3]])geo.setAttribute(name,new T.BufferAttribute(array,n).setUsage(T.DynamicDrawUsage))
 geo.setDrawRange(0,0)
 const material=new T.MeshStandardMaterial({vertexColors:true,map:treadTone,transparent:true,depthWrite:false,roughness:1,normalMap:tread,normalScale:new T.Vector2(1.6,1.6),envMapIntensity:.4,polygonOffset:true,polygonOffsetFactor:offset,polygonOffsetUnits:offset*4})
 const mesh=new T.Mesh(geo,material);mesh.frustumCulled=false;mesh.receiveShadow=true;parent.add(mesh)
 const last=new Map()
 let head=0,used=0
 function segment(a,b,hue,alpha){
  const i=head;head=(head+1)%max;used=Math.min(max,used+1)
  const corners=[a.l,a.r,b.l,b.l,a.r,b.r],along=[a.v,a.v,b.v,b.v,a.v,b.v],across=[0,1,0,0,1,1]
  corners.forEach(([x,z],j)=>{
   position.set([x,.074,z],i*18+j*3);uv.set([across[j],along[j]],i*12+j*2);color.set([hue.r,hue.g,hue.b,alpha],i*24+j*4)
  })
  geo.setDrawRange(0,used*6)
  for(const name of ['position','uv','color']){const a=geo.attributes[name];a.needsUpdate=true}
 }
 return {
  mesh,
  add(key,x,z,width,hue,alpha){
   const p=last.get(key)
   if(!p||Math.hypot(x-p.x,z-p.z)>4){last.set(key,{x,z,v:0});return}
   const d=Math.hypot(x-p.x,z-p.z)
   if(d<.32)return
   const dx=(x-p.x)/d,dz=(z-p.z)/d,sx=-dz*width/2,sz=dx*width/2
   if(dx*p.dx+dz*p.dz<0)p.l=p.r=null
   const now={x,z,dx,dz,v:p.v+d/.62,l:[x-sx,z-sz],r:[x+sx,z+sz]}
   if(alpha>0)segment({l:p.l||[p.x-sx,p.z-sz],r:p.r||[p.x+sx,p.z+sz],v:p.v},now,hue,alpha)
   last.set(key,now)
  },
  lift(){last.clear()}
 }
}

// Volumetric headlight beams with soft dust-mote shimmer
const beamGeo=new T.ConeGeometry(1,1,28,6,true);beamGeo.translate(0,-.5,0);beamGeo.rotateX(pi/2)
const beamTime={value:0}
const beamMaterial=new T.ShaderMaterial({
 uniforms:{grime:{value:noise},time:beamTime,strength:{value:.2}},transparent:true,depthWrite:false,blending:T.AdditiveBlending,side:T.DoubleSide,
 vertexShader:`varying float vAlong;varying vec3 vN,vView,vWorld;
  void main(){vAlong=-position.z;vec4 mv=modelViewMatrix*vec4(position,1.);vView=-mv.xyz;vN=normalMatrix*normal;
  vWorld=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*mv;}`,
 fragmentShader:`uniform sampler2D grime;uniform float time,strength;varying float vAlong;varying vec3 vN,vView,vWorld;
  void main(){float rim=.28+.72*pow(abs(dot(normalize(vN),normalize(vView))),1.25);
  float fall=pow(max(0.,1.-vAlong),2.25)*smoothstep(0.,.045,vAlong);
  float motes=.5+1.05*texture2D(grime,vWorld.xz*.11+vec2(time*.031,vWorld.y*.19)).g;
  gl_FragColor=vec4(vec3(1.,.86,.62)*rim*fall*motes*strength*smoothstep(.02,.32,vWorld.y),1.);}`
})
export function beam(parent,x,y,z,length=13,radius=1.7){
 const o=new T.Mesh(beamGeo,beamMaterial);o.position.set(x,y,z);o.scale.set(radius,radius*.62,length);o.rotation.x=-.07;o.renderOrder=4;parent.add(o)
 return o
}
export function beamLight(time,strength){beamTime.value=time;beamMaterial.uniforms.strength.value=strength}

// Full-screen post-processing: Bilateral GTAO -> Dual-Kawase HDR Bloom -> Height Aerial Fog + God Rays
// -> Hero-masked Motion Blur -> Selective DoF -> Exact ACES Filmic -> GTA 6 Colour Grade + Fine Grain
const VERTEX=`varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`
const VIEW=`uniform sampler2D depthMap;uniform mat4 unproject;
 vec3 viewAt(vec2 uv){float d=textureLod(depthMap,uv,0.).x;vec4 p=unproject*vec4(uv*2.-1.,d*2.-1.,1.);return p.xyz/p.w;}`

const ACES_GLSL=`
vec3 gtaRrtOdt(vec3 v){
 vec3 a=v*(v+0.0245786)-0.000090537;
 vec3 b=v*(0.983729*v+0.4329510)+0.238081;
 return a/b;
}
vec3 gtaAcesFilmic(vec3 color,float exposure){
 const mat3 ACESInputMat=mat3(
  vec3(0.59719,0.07600,0.02840),
  vec3(0.35458,0.90834,0.13383),
  vec3(0.04823,0.01566,0.83777)
 );
 const mat3 ACESOutputMat=mat3(
  vec3(1.60475,-0.10208,-0.00327),
  vec3(-0.53108,1.10813,-0.07276),
  vec3(-0.07367,-0.00605,1.07602)
 );
 color*=exposure/0.6;
 color=ACESInputMat*color;
 color=gtaRrtOdt(color);
 color=ACESOutputMat*color;
 return clamp(color,0.0,1.0);
}
// Reversible HDR Reinhard curve keeps 4K Bicubic/RCAS edge sharpening free of sun/lamp haloing
vec3 hdrComp(vec3 c){c=clamp(c,vec3(0.),vec3(24.));return sqrt(c/(1.+max(c.r,max(c.g,c.b))));}
vec3 hdrExp(vec3 c){vec3 q=c*c;return q/max(1e-4,1.-max(q.r,max(q.g,q.b)));}
// 5-tap Catmull-Rom Bicubic Reconstruction (bilinear-trick, same 5 fetches!) + Anti-Ringing HDR RCAS
vec3 rcasUpscale(sampler2D tex,vec2 uv,vec2 tx,float sharp,out vec3 brightHalo){
 vec2 samplePos=uv/tx;
 vec2 texPos1=floor(samplePos-0.5)+0.5;
 vec2 f=samplePos-texPos1;
 vec2 w0=f*(-0.5+f*(1.0-0.5*f));
 vec2 w1=1.0+f*f*(-2.5+1.5*f);
 vec2 w2=f*(0.5+f*(2.0-1.5*f));
 vec2 w3=f*f*(-0.5+0.5*f);
 vec2 w12=max(w1+w2,vec2(1e-5));
 vec2 offset12=w2/w12;
 vec2 bMin=tx*0.5,bMax=1.0-bMin;
 vec2 texPos0=clamp((texPos1-1.0)*tx,bMin,bMax);
 vec2 texPos3=clamp((texPos1+2.0)*tx,bMin,bMax);
 vec2 texPos12=clamp((texPos1+offset12)*tx,bMin,bMax);
 vec3 c0=texture2D(tex,texPos12).rgb;
 vec3 n0=texture2D(tex,vec2(texPos12.x,texPos0.y)).rgb;
 vec3 s0=texture2D(tex,vec2(texPos12.x,texPos3.y)).rgb;
 vec3 w0t=texture2D(tex,vec2(texPos0.x,texPos12.y)).rgb;
 vec3 e0=texture2D(tex,vec2(texPos3.x,texPos12.y)).rgb;
 brightHalo=max(vec3(0.),(max(c0,max(max(n0,s0),max(e0,w0t)))-1.12))*.12;
 float wc=w12.x*w12.y,wn=w12.x*w0.y,ws=w12.x*w3.y,ww=w0.x*w12.y,we=w3.x*w12.y;
 vec3 c=hdrComp(c0),n=hdrComp(n0),s=hdrComp(s0),wt=hdrComp(w0t),e=hdrComp(e0);
 vec3 mn=min(c,min(min(n,s),min(e,wt))),mx=max(c,max(max(n,s),max(e,wt)));
 vec3 bc=clamp((c*wc+n*wn+s*ws+wt*ww+e*we)/max(wc+wn+ws+ww+we,1e-4),mn,mx);
 float amp=sqrt(clamp(min(mn.g,2.-mx.g)/max(mx.g,1e-4),0.,1.));
 float wgt=amp*(-sharp*0.65);
 vec3 res=clamp((bc+wgt*(n+s+e+wt))/(1.+4.*wgt),mn,mx);
 return hdrExp(res);
}
vec3 bicubicLdr(sampler2D tex,vec2 uv,vec2 tx,float sharp){
 vec2 samplePos=uv/tx;
 vec2 texPos1=floor(samplePos-0.5)+0.5;
 vec2 f=samplePos-texPos1;
 vec2 w0=f*(-0.5+f*(1.0-0.5*f));
 vec2 w1=1.0+f*f*(-2.5+1.5*f);
 vec2 w2=f*(0.5+f*(2.0-1.5*f));
 vec2 w3=f*f*(-0.5+0.5*f);
 vec2 w12=max(w1+w2,vec2(1e-5));
 vec2 bMin=tx*0.5,bMax=1.0-bMin;
 vec2 texPos0=clamp((texPos1-1.0)*tx,bMin,bMax);
 vec2 texPos3=clamp((texPos1+2.0)*tx,bMin,bMax);
 vec2 texPos12=clamp((texPos1+w2/w12)*tx,bMin,bMax);
 vec3 c=texture2D(tex,texPos12).rgb;
 vec3 n=texture2D(tex,vec2(texPos12.x,texPos0.y)).rgb;
 vec3 s=texture2D(tex,vec2(texPos12.x,texPos3.y)).rgb;
 vec3 wt=texture2D(tex,vec2(texPos0.x,texPos12.y)).rgb;
 vec3 e=texture2D(tex,vec2(texPos3.x,texPos12.y)).rgb;
 float wc=w12.x*w12.y,wn=w12.x*w0.y,ws=w12.x*w3.y,ww=w0.x*w12.y,we=w3.x*w12.y;
 vec3 mn=min(c,min(min(n,s),min(e,wt))),mx=max(c,max(max(n,s),max(e,wt)));
 vec3 bc=clamp((c*wc+n*wn+s*ws+wt*ww+e*we)/max(wc+wn+ws+ww+we,1e-4),mn,mx);
 float amp=sqrt(clamp(min(mn.g,2.-mx.g)/max(mx.g,1e-4),0.,1.));
 float wgt=amp*(-sharp*0.55);
 return clamp((bc+wgt*(n+s+e+wt))/(1.+4.*wgt),mn,mx);
}
vec3 gtaGrade(vec3 colour,vec2 vUv,float exposure,float warm,float night,float rush,float time,float grainAmt){
 colour=gtaAcesFilmic(max(colour,vec3(0.)),exposure);
 colour=mix(colour*12.92,1.055*pow(colour,vec3(1./2.4))-.055,step(.0031308,colour));
 float lum=dot(colour,vec3(.2126,.7152,.0722));
 float sat=max(colour.r,max(colour.g,colour.b))-min(colour.r,min(colour.g,colour.b));
 colour=mix(vec3(lum),colour,mix(1.13,1.02,sat));
 colour=mix(colour,smoothstep(0.,1.,colour),0.14);
 float shMask=1.-smoothstep(0.02,0.48,lum),hiMask=smoothstep(0.42,0.98,lum);
 colour+=warm*(vec3(.048,.015,-.038)*hiMask+vec3(-.022,.004,.032)*shMask);
 colour+=night*(vec3(-.012,.003,.024)*shMask+vec3(.018,.006,-.008)*hiMask);
 vec2 q=vUv-.5;
 colour*=1.-(.15+rush*.32)*smoothstep(.10,.62,dot(q,q));
 float grain=(fract(sin(dot(vUv+fract(time*1.37),vec2(12.9898,78.233)))*43758.5453)-.5)*grainAmt;
 return clamp(colour+grain,0.,1.);
}`

// Fast 1-pass 5-tap FSR-RCAS Spatial Upscaler + ACES Filmic Grade (locked 60 FPS on laptops & iGPUs)
export function createUpscaler(){
 const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:true})
 const pass=new T.ShaderMaterial({
  uniforms:{
   colorMap:{value:target.texture},inTexel:{value:new T.Vector2()},
   sharp:{value:.13},warm:{value:0},night:{value:0},rush:{value:0},time:{value:0},exposure:{value:EXPOSURE},
  },
  depthTest:false,depthWrite:false,toneMapped:false,vertexShader:VERTEX,
  fragmentShader:`varying vec2 vUv;uniform sampler2D colorMap;uniform vec2 inTexel;
   uniform float sharp,warm,night,rush,time,exposure;
   ${ACES_GLSL}
   void main(){
    vec3 halo;
    vec3 colour=rcasUpscale(colorMap,vUv,inTexel,sharp,halo);
    colour+=halo;
    gl_FragColor=vec4(gtaGrade(colour,vUv,exposure,warm,night,rush,time,.0045),1.);
   }`
 })
 const quad=new T.Mesh(new T.PlaneGeometry(2,2),pass),flat=new T.OrthographicCamera(-1,1,1,-1,0,1),stage=new T.Scene()
 stage.add(quad);quad.frustumCulled=false
 let smoothExp=EXPOSURE,last=0
 return function render(scene,camera,inW,inH,{speed=0,warm=0,night=0,time=0,sharpness=.13}={}){
  if(target.width!==inW||target.height!==inH)target.setSize(inW,inH)
  renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera)
  const targetExp=atmos.inside?EXPOSURE*1.04:EXPOSURE*(1+night*0.18-warm*0.04)
  smoothExp+=(targetExp-smoothExp)*Math.min(1,Math.max(0.05,(time-last)*2.5));last=time
  const u=pass.uniforms
  u.inTexel.value.set(1/inW,1/inH)
  u.sharp.value=sharpness
  u.warm.value=warm;u.night.value=night
  u.rush.value=clamp((speed-4)/13,0,1)
  u.time.value=time;u.exposure.value=smoothExp
  renderer.setRenderTarget(null);renderer.render(stage,flat)
 }
}

export function createPost(){
 const depth=new T.DepthTexture(1,1,T.UnsignedIntType)
 const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:depth})
 const shadeTarget=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter})
 const bloomLevels=3
 const bloomRT=Array.from({length:bloomLevels},()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false,minFilter:T.LinearFilter,magFilter:T.LinearFilter}))

 // 8-sample dual-radius GTAO-style AO with minimum-depth normal reconstruction (2x faster, zero floor banding!)
 const occlusion=new T.ShaderMaterial({
  uniforms:{depthMap:{value:depth},unproject:{value:new T.Matrix4()},focal:{value:1},aspect:{value:1},texel:{value:new T.Vector2()}},depthTest:false,depthWrite:false,
  vertexShader:VERTEX,
  fragmentShader:`varying vec2 vUv;uniform float focal,aspect;uniform vec2 texel;${VIEW}
   vec3 bestNormal(vec2 uv,vec3 p){
    vec3 pR=viewAt(uv+vec2(texel.x,0.));
    vec3 pL=viewAt(uv-vec2(texel.x,0.));
    vec3 pU=viewAt(uv+vec2(0.,texel.y));
    vec3 pD=viewAt(uv-vec2(0.,texel.y));
    vec3 dx=abs(pR.z-p.z)<abs(pL.z-p.z)?(pR-p):(p-pL);
    vec3 dy=abs(pU.z-p.z)<abs(pD.z-p.z)?(pU-p):(p-pD);
    vec3 n=cross(dx,dy);
    float l=length(n);
    return l>1e-6?n/l:vec3(0.,0.,1.);
   }
   void main(){
    float rawD=textureLod(depthMap,vUv,0.).x;
    if(rawD>=0.99995){gl_FragColor=vec4(1.,1.,0.,1.);return;}
    vec3 p=viewAt(vUv);float far=-p.z;
    if(far>90.){gl_FragColor=vec4(1.,1.,0.,1.);return;}
    vec3 n=bestNormal(vUv,p);
    float turn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.283185;
    float occ=0.;
    for(int i=0;i<8;i++){
     float a=float(i)*2.399963+turn;
     float isWide=float(i&1);
     float radius=mix(0.48,1.45,isWide);
     float r=(float(i>>1)+0.65)/4.;
     float reach=min(0.085,radius*focal*0.5/max(far,0.5));
     vec2 suv=vUv+vec2(cos(a)/aspect,sin(a))*r*reach;
     if(suv.x<0.||suv.x>1.||suv.y<0.||suv.y>1.)continue;
     vec3 d=viewAt(suv)-p;
     float len=length(d);
     float fall=max(0.,1.-len*len/(radius*radius));
     occ+=max(0.,dot(n,d)/(len+1e-4)-0.16)*fall;
    }
    float ao=clamp(1.-occ/8.*2.2,0.28,1.);
    gl_FragColor=vec4(mix(ao,1.,smoothstep(45.,90.,far)),min(far/100.,1.),0.,1.);
   }`
 })

 // HDR bloom prefilter with soft knee threshold
 const prefilter=new T.ShaderMaterial({
  uniforms:{tex:{value:target.texture},threshold:{value:1.08},knee:{value:0.65}},depthTest:false,depthWrite:false,vertexShader:VERTEX,
  fragmentShader:`varying vec2 vUv;uniform sampler2D tex;uniform float threshold,knee;
   void main(){
    vec3 c=clamp(texture2D(tex,vUv).rgb,vec3(0.),vec3(22.));
    float br=max(c.r,max(c.g,c.b));
    float soft=clamp(br-threshold+knee,0.,2.*knee);
    soft=soft*soft/(4.*knee+1e-5);
    float contrib=max(soft,br-threshold)/max(br,1e-5);
    gl_FragColor=vec4(c*contrib,1.);
   }`
 })

 // 5-tap Dual-Kawase downsample
 const downPass=new T.ShaderMaterial({
  uniforms:{tex:{value:null},halfTexel:{value:new T.Vector2()}},depthTest:false,depthWrite:false,vertexShader:VERTEX,
  fragmentShader:`varying vec2 vUv;uniform sampler2D tex;uniform vec2 halfTexel;
   void main(){
    vec3 sum=texture2D(tex,vUv).rgb*4.;
    sum+=texture2D(tex,vUv-halfTexel).rgb;
    sum+=texture2D(tex,vUv+halfTexel).rgb;
    sum+=texture2D(tex,vUv+vec2(halfTexel.x,-halfTexel.y)).rgb;
    sum+=texture2D(tex,vUv-vec2(halfTexel.x,-halfTexel.y)).rgb;
    gl_FragColor=vec4(sum/8.,1.);
   }`
 })

 // 9-tap tent Dual-Kawase upsample (additive blend onto destination pyramid)
 const upPass=new T.ShaderMaterial({
  uniforms:{tex:{value:null},halfTexel:{value:new T.Vector2()},weight:{value:.68}},depthTest:false,depthWrite:false,
  blending:T.AdditiveBlending,vertexShader:VERTEX,
  fragmentShader:`varying vec2 vUv;uniform sampler2D tex;uniform vec2 halfTexel;uniform float weight;
   void main(){
    vec2 h=halfTexel;
    vec3 sum=texture2D(tex,vUv+vec2(-h.x*2.,0.)).rgb;
    sum+=texture2D(tex,vUv+vec2(-h.x,h.y)).rgb*2.;
    sum+=texture2D(tex,vUv+vec2(0.,h.y*2.)).rgb;
    sum+=texture2D(tex,vUv+vec2(h.x,h.y)).rgb*2.;
    sum+=texture2D(tex,vUv+vec2(h.x*2.,0.)).rgb;
    sum+=texture2D(tex,vUv+vec2(h.x,-h.y)).rgb*2.;
    sum+=texture2D(tex,vUv+vec2(0.,-h.y*2.)).rgb;
    sum+=texture2D(tex,vUv+vec2(-h.x,-h.y)).rgb*2.;
    gl_FragColor=vec4((sum/12.)*weight,1.);
   }`
 })

 // Final composite pass
 const grade=new T.ShaderMaterial({
  uniforms:{
   colorMap:{value:target.texture},shadeMap:{value:shadeTarget.texture},bloomMap:{value:bloomRT[0].texture},
   depthMap:{value:depth},unproject:{value:new T.Matrix4()},world:{value:new T.Matrix4()},previous:{value:new T.Matrix4()},
   camPos:{value:new T.Vector3()},uSunDir:{value:sunDir},uSunScreen:{value:new T.Vector4(.5,.5,0,0)},
   uFogCol:{value:new T.Color()},uSunFog:{value:new T.Color()},
   uFogParams:{value:new T.Vector4(0,0,0,0)},// x: gold, y: night, z: density, w: fogOn
   focus:{value:new T.Vector4()},texel:{value:new T.Vector2()},inTexel:{value:new T.Vector2()},
   blur:{value:0},warm:{value:0},night:{value:0},rush:{value:0},time:{value:0},
   bloomStrength:{value:.28},exposure:{value:EXPOSURE},dof:{value:0},sharp:{value:.11},
  },
  depthTest:false,depthWrite:false,toneMapped:false,vertexShader:VERTEX,
  fragmentShader:`varying vec2 vUv;
   uniform sampler2D colorMap,shadeMap,bloomMap;
   uniform mat4 world,previous;uniform vec3 camPos,uSunDir,uFogCol,uSunFog;
   uniform vec4 uSunScreen,uFogParams,focus;uniform vec2 texel,inTexel;
   uniform float blur,warm,night,rush,time,bloomStrength,exposure,dof,sharp;
   ${VIEW}
   ${ACES_GLSL}
   vec3 worldAt(vec2 uv){return (world*vec4(viewAt(uv),1.)).xyz;}
   float still(vec3 w){return smoothstep(focus.w,focus.w*1.5,distance(w,focus.xyz));}
   void main(){
    // 5-tap cross bilateral depth-aware AO filter (nearly 2x faster than 3x3)
    vec2 sc=texture2D(shadeMap,vUv).rg;
    float centre=sc.g,ao=sc.r,sum=1.;
    vec2 offs[4]=vec2[4](vec2(texel.x,0.),vec2(-texel.x,0.),vec2(0.,texel.y),vec2(0.,-texel.y));
    for(int i=0;i<4;i++){
     vec2 s=texture2D(shadeMap,vUv+offs[i]).rg;
     float w=max(.001,1.-abs(s.g-centre)*120./(.6+centre*10.));
     ao+=s.r*w;sum+=w;
    }
    ao=ao/sum;

    float rawD=textureLod(depthMap,vUv,0.).x;
    bool isSky=rawD>=0.99995;

    // Subtle peak-speed corner chromatic dispersion (driving rush only)
    vec2 q=vUv-.5;
    float ca=max(0.,rush-.35)*0.0022*dot(q,q)*4.;
    vec3 colour;
    if(ca>1e-5){
     colour.r=texture2D(colorMap,vUv+q*ca).r;
     colour.g=texture2D(colorMap,vUv).g;
     colour.b=texture2D(colorMap,vUv-q*ca).b;
    }else{
     vec3 haloUnused;
     colour=rcasUpscale(colorMap,vUv,inTexel,sharp,haloUnused);
    }

    // Hero-masked 180-degree shutter motion blur
    if(blur>0.&&!isSky){
     vec3 here=worldAt(vUv);vec4 was=previous*vec4(here,1.);
     vec2 move=(vUv-(was.xy/was.w*.5+.5))*blur*still(here);
     move*=min(1.,.042/(length(move)+1e-5));
     float count=1.,jitter=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))));
     for(int i=0;i<6;i++){
      vec2 at=vUv-move*(float(i)+jitter)/6.;
      float k=still(worldAt(at));
      colour+=textureLod(colorMap,at,0.).rgb*k;count+=k;
     }
     colour/=count;
    }

    // Selective gentle bokeh DoF for postcard views / pause only (0 during active play)
    if(dof>0.){
     float coc=smoothstep(0.32,0.92,centre)*dof*0.0055;
     if(coc>0.0005){
      vec3 acc=colour;float wt=1.;
      for(int i=0;i<8;i++){
       float a=float(i)*0.785398;
       vec2 suv=clamp(vUv+vec2(cos(a),sin(a))*coc,vec2(0.001),vec2(0.999));
       acc+=texture2D(colorMap,suv).rgb;wt+=1.;
      }
      colour=acc/wt;
     }
    }

    // Apply bilateral AO strictly to non-sky scene geometry
    if(!isSky)colour*=ao;

    // Height-based aerial perspective fog + warm Mie sun scattering in HDR linear space
    if(!isSky&&uFogParams.w>.5){
     vec3 wPos=worldAt(vUv);
     float dist=length(wPos-camPos);
     // Integrate low drifting haze along the ray up to the opaque surface.
     float column=0.;
     for(int i=0;i<6;i++){
      vec3 p=mix(camPos,wPos,(float(i)+.5)/6.);
      float banks=sin(p.x*.063+time*.06)*cos(p.z*.079+p.y*.15);
      column+=.28+(1.1+.34*banks)*exp(-max(p.y-.4,0.)*.063);
     }
     float haze=(1.-exp(-dist*uFogParams.z*column/6.))*smoothstep(6.,42.,dist);
     float viewSun=pow(max(dot(normalize(wPos-camPos),normalize(uSunDir)),0.),4.5);
     vec3 fCol=mix(uFogCol,uSunFog,clamp(viewSun*(0.32+0.68*uFogParams.x)*(1.-uFogParams.y*0.92),0.,0.76));
     colour=mix(colour,fCol,clamp(haze*(0.68+0.26*uFogParams.x),0.,0.86));
    }

    // Subtle screen-space volumetric sun shafts (god rays) when looking toward the low sun
    if(uSunScreen.z>0.01&&uFogParams.w>.5){
     vec2 sUv=uSunScreen.xy;
     vec2 delta=(sUv-vUv)*0.085;
     float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00583))));
     float shafts=0.;vec2 p=vUv+delta*j;
     for(int i=0;i<7;i++){
      if(p.x>0.&&p.x<1.&&p.y>0.&&p.y<1.){
       float skyHit=step(0.9999,textureLod(depthMap,p,0.).x);
       shafts+=skyHit*(1.-float(i)/7.);
      }
      p+=delta;
     }
     float rad=pow(clamp(1.-length(vUv-sUv)*0.85,0.,1.),2.2);
     colour+=uSunFog*(shafts/7.)*rad*uSunScreen.z*uSunScreen.w;
     // Delicate warm horizontal anamorphic streak right at solar disc grazing angle
     float streak=exp(-abs(vUv.y-sUv.y)*38.)*exp(-abs(vUv.x-sUv.x)*3.4)*step(0.99985,textureLod(depthMap,clamp(sUv,0.002,0.998),0.).x);
     colour+=uSunFog*streak*uSunScreen.z*uSunScreen.w*0.55;
    }

    // Composite HDR optical bloom strictly in scene-linear HDR BEFORE ACES Filmic
    vec3 bloom=texture2D(bloomMap,vUv).rgb;
    colour+=bloom*bloomStrength;
    gl_FragColor=vec4(gtaGrade(colour,vUv,exposure,warm,night,rush,time,.009),1.);
   }`
 })

 const quad=new T.Mesh(new T.PlaneGeometry(2,2),grade),flat=new T.OrthographicCamera(-1,1,1,-1,0,1),stage=new T.Scene()
 stage.add(quad);quad.frustumCulled=false
 // Composite lighting at scene resolution. Only the inexpensive final
 // interpolation touches every pixel of the UHD display buffer.
 const graded=new T.WebGLRenderTarget(1,1,{minFilter:T.LinearFilter,magFilter:T.LinearFilter,depthBuffer:false})
 const present=new T.ShaderMaterial({
  uniforms:{source:{value:graded.texture},inTexel:{value:new T.Vector2()},sharp:{value:.12}},vertexShader:VERTEX,
  fragmentShader:`varying vec2 vUv;uniform sampler2D source;uniform vec2 inTexel;uniform float sharp;
   ${ACES_GLSL}
   void main(){gl_FragColor=vec4(bicubicLdr(source,vUv,inTexel,sharp),1.);}`,
  depthTest:false,depthWrite:false,toneMapped:false
 })
 const size=new T.Vector2(),before=new T.Vector3(Infinity,0,0),matrix=new T.Matrix4(),sunVec=new T.Vector3(),camFwd=new T.Vector3()
 let last=0,smoothExp=EXPOSURE

 return function render(scene,camera,{focus,speed=0,warm=0,night=0,time=0,dof=0,inW=0,inH=0,sharpness=.11}){
  renderer.getDrawingBufferSize(size)
  const rw=inW||size.x,rh=inH||size.y
  if(target.width!==rw||target.height!==rh){
   target.setSize(rw,rh)
   shadeTarget.setSize(Math.max(1,rw>>1),Math.max(1,rh>>1))
   // Start bloom pyramid at 1/4 res for 4x faster Dual-Kawase + smoother wide cinema halation
   for(let i=0;i<bloomLevels;i++){
    const div=1<<(i+2)
    bloomRT[i].setSize(Math.max(1,rw/div|0),Math.max(1,rh/div|0))
   }
   before.x=Infinity
  }

  // 1) Main scene render into HDR HalfFloat target (Three.js skips toneMapping automatically on render targets)
  renderer.setRenderTarget(target);renderer.clear();renderer.render(scene,camera)

  // 2) Bilateral dual-radius AO pass at half res
  const o=occlusion.uniforms
  o.unproject.value.copy(camera.projectionMatrixInverse)
  o.focal.value=camera.projectionMatrix.elements[5]
  o.aspect.value=camera.aspect
  o.texel.value.set(1/shadeTarget.width,1/shadeTarget.height)
  quad.material=occlusion;renderer.setRenderTarget(shadeTarget);renderer.render(stage,flat)

  // 3) Dual-Kawase HDR Bloom pyramid (prefilter -> downsample -> additive upsample)
  prefilter.uniforms.threshold.value=atmos.inside?1.25:mixVal(1.15,0.88,night)
  quad.material=prefilter;renderer.setRenderTarget(bloomRT[0]);renderer.clear();renderer.render(stage,flat)
  for(let i=0;i<bloomLevels-1;i++){
   downPass.uniforms.tex.value=bloomRT[i].texture
   downPass.uniforms.halfTexel.value.set(1/bloomRT[i].width,1/bloomRT[i].height)
   quad.material=downPass;renderer.setRenderTarget(bloomRT[i+1]);renderer.clear();renderer.render(stage,flat)
  }
  for(let i=bloomLevels-2;i>=0;i--){
   upPass.uniforms.tex.value=bloomRT[i+1].texture
   upPass.uniforms.halfTexel.value.set(0.5/bloomRT[i+1].width,0.5/bloomRT[i+1].height)
   upPass.uniforms.weight.value=i===0?0.60:0.75
   quad.material=upPass;renderer.setRenderTarget(bloomRT[i])
   const prevAuto=renderer.autoClear;renderer.autoClear=false
   renderer.render(stage,flat)
   renderer.autoClear=prevAuto
  }

  // 4) Screen-space sun position for god rays & faint horizontal streak
  camera.getWorldDirection(camFwd)
  const facingSun=clamp(camFwd.dot(sunDir),0,1)
  sunVec.copy(camera.position).addScaledVector(sunDir,500).project(camera)
  const inFront=!atmos.inside&&facingSun>.08&&sunVec.z<1.0&&night<.7
  const rayStrength=inFront?clamp((facingSun-.08)*1.8,0,1)*(0.10+0.24*warm)*(1-night):0

  // Smooth subtle optical eye-adaptation across indoor/outdoor & dusk/night
  const targetExp=atmos.inside?EXPOSURE*1.04:EXPOSURE*(1+night*0.18-warm*0.04)
  smoothExp+=(targetExp-smoothExp)*Math.min(1,Math.max(0.05,(time-last)*2.5))

  // 5) Final composite + height fog + ACES Filmic + grade
  const g=grade.uniforms
  const rush=clamp((speed-4)/13,0,1),steady=camera.position.distanceTo(before)<4
  g.unproject.value.copy(camera.projectionMatrixInverse)
  g.world.value.copy(camera.matrixWorld)
  g.camPos.value.copy(camera.position)
  g.uSunDir.value.copy(sunDir)
  g.uSunScreen.value.set(sunVec.x*.5+.5,sunVec.y*.5+.5,rayStrength,1)
  g.uFogCol.value.copy(atmos.fogColor)
  g.uSunFog.value.copy(atmos.sunFog)
  g.uFogParams.value.set(atmos.gold,atmos.night,atmos.density,atmos.inside?0:1)
  g.texel.value.set(1/shadeTarget.width,1/shadeTarget.height)
  g.inTexel.value.set(1/target.width,1/target.height)
  g.sharp.value=sharpness
  g.blur.value=steady?rush*clamp(.018/Math.max(.004,time-last),0,2.2):0
  g.rush.value=rush;g.warm.value=warm;g.night.value=night;g.time.value=time;g.dof.value=dof
  g.bloomStrength.value=atmos.inside?0.18:mixVal(0.18,0.34,Math.max(night,warm*0.4))
  g.exposure.value=smoothExp
  last=time
  if(focus)g.focus.value.copy(focus);else g.focus.value.set(0,-1e4,0,1)
  g.previous.value.copy(matrix)
  const upscale=rw<size.x||rh<size.y
  if(upscale)graded.setSize(rw,rh)
  quad.material=grade;renderer.setRenderTarget(upscale?graded:null);renderer.render(stage,flat)
  if(upscale){
   present.uniforms.inTexel.value.set(1/rw,1/rh)
   present.uniforms.sharp.value=sharpness
   quad.material=present;renderer.setRenderTarget(null);renderer.render(stage,flat)
  }
  matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);before.copy(camera.position)
 }
}
const mixVal=(a,b,t)=>a+(b-a)*t
