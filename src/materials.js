// Physically based surface detail for every material: layered noise, wear, dirt, brickwork,
// dielectric parallax window glass, automotive lacquer, skin/fabric sheen, and live wet-road planar reflections.
import * as T from 'three'

let seed=4242
const random=()=>(seed=seed*48271%2147483647)/2147483647
const byte=v=>v<0?0:v>255?255:v

export function data(size,fill,srgb=false){
 const out=new Uint8Array(size*size*4)
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){const i=(y*size+x)*4,c=fill(x,y);for(let k=0;k<4;k++)out[i+k]=c[k]??255}
 const t=new T.DataTexture(out,size,size)
 t.wrapS=t.wrapT=T.RepeatWrapping;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter
 t.generateMipmaps=true;t.anisotropy=8;if(srgb)t.colorSpace=T.SRGBColorSpace;t.needsUpdate=true
 return t
}
// Tileable value noise
function lattice(cells){
 const v=Array.from({length:cells*cells},random),at=(i,j)=>v[(j%cells)*cells+i%cells],ease=f=>f*f*(3-2*f)
 return (u,w)=>{
  const x=u*cells,y=w*cells,i=Math.floor(x),j=Math.floor(y),a=ease(x-i),b=ease(y-j)
  return (at(i,j)*(1-a)+at(i+1,j)*a)*(1-b)+(at(i,j+1)*(1-a)+at(i+1,j+1)*a)*b
 }
}
export const octaves=(...cells)=>{const layers=cells.map(lattice);return (u,v)=>layers.reduce((s,f,i)=>s+f(u,v)/2**i,0)/(2-2**(1-layers.length))}
// Tileable Voronoi: distances to the two nearest points
function voronoi(n){
 const p=Array.from({length:n*n},()=>[random(),random()])
 return (u,v)=>{
  const x=u*n,y=v*n,i=Math.floor(x),j=Math.floor(y);let a=9,b=9
  for(let q=-1;q<=1;q++)for(let r=-1;r<=1;r++){
   const s=p[((j+r+n)%n)*n+(i+q+n)%n],d=Math.hypot(i+q+s[0]-x,j+r+s[1]-y)
   if(d<a){b=a;a=d}else if(d<b)b=d
  }
  return [a,b]
 }
}
// R broad patches, G mid patches, B grit, A distance to the nearest Voronoi edge (cracks)
export const field=(()=>{
 const broad=octaves(4,9,19,41),mid=octaves(6,13,29,61),grit=octaves(67,139),cell=voronoi(11),bend=octaves(9,19)
 return data(512,(x,y)=>{
  const u=x/512,v=y/512,w=(bend(u,v)-.5)*.07,[a,b]=cell((u+w+1)%1,(v-w+1)%1)
  return [broad(u,v)*255,mid(u,v)*255,grit(u,v)*255,byte((b-a)*255)]
 })
})()
// Surface slopes of two height fields: RG fine grit, BA broad lumps
const slopes=(()=>{
 const size=512
 const heights=f=>{const h=new Float32Array(size*size);for(let y=0;y<size;y++)for(let x=0;x<size;x++)h[y*size+x]=f(x/size,y/size);return (x,y)=>h[((y+size)%size)*size+(x+size)%size]}
 const a=heights(octaves(96,197)),b=heights(octaves(11,23,47)),pack=v=>byte(127.5+127.5*v)
 return data(size,(x,y)=>[pack((a(x-1,y)-a(x+1,y))*3.2),pack((a(x,y-1)-a(x,y+1))*3.2),pack((b(x-1,y)-b(x+1,y))*9.5),pack((b(x,y-1)-b(x,y+1))*9.5)])
})()

// Placeholder 1x1 black texture so wet-road shaders always have a valid sampler before reflect() runs
const emptyTex=data(1,()=>[0,0,0,255])

// Shared switches: detail on/off, darkness level, and live planar reflection map shared with wet asphalt
export const surfaceState={
 on:{value:1},
 night:{value:0},
 reflectMap:{value:emptyTex},
 reflectMatrix:{value:new T.Matrix4()},
 mirrorOn:{value:0},
 brickTex:{value:emptyTex},
 tileTex:{value:emptyTex},
 hasPhoto:{value:0},
}

// scale: metres per grain; vary: tone variation; ramp/mix: colour drift; bump: normal strength; rough: roughness variation
// streak: rain marks below ledges; base: splashed dirt near the ground; brick: [width,height,half joint] in metres
// photo: 1=brick_wall_02, 2=grey_tiles; photoMix: blend weight preserving architectural palette hue
const kinds={
 plaster:{scale:1,vary:.22,ramp:0xffdfba,mix:.48,bump:.24,rough:.18,streak:.68,base:.82,photo:2,photoMix:.18},
 brick:{scale:1,vary:.18,ramp:0xffcfa6,mix:.38,bump:.28,rough:.20,streak:.62,base:.76,brick:[.25,.078,.006],joint:.14,wet:.08,photo:1,photoMix:.70},
 panel:{scale:1.2,vary:.17,ramp:0xeee0cc,mix:.36,bump:.24,rough:.22,streak:.82,base:.68,brick:[1.9,.52,.008],joint:.10,wet:.08,photo:2,photoMix:.48},
 tile:{scale:.7,vary:.12,ramp:0xf4e8d8,mix:.28,bump:.22,rough:.22,brick:[.65,.65,.005],joint:.07,wet:.16,photo:2,photoMix:.56},
 solar:{scale:1,vary:.08,ramp:0x2b4b8a,mix:.25,bump:.08,rough:.08,wet:.12,solar:1},
 metal:{scale:.5,vary:.18,ramp:0xd9c4a8,mix:.38,bump:.06,rough:.24,streak:.3,base:.42,rust:.65},
 wood:{scale:.45,vary:.16,ramp:0xffc688,mix:.62,bump:.06,rough:.2,grain:1},
 fabric:{scale:.16,vary:.15,ramp:0xf4e8dc,mix:.3,bump:.02,rough:.08,sheen:.42,glow:0xfff4e8},
 skin:{scale:.08,vary:.08,ramp:0xffb89e,mix:.42,bump:0,rough:.1,sheen:.68,glow:0xff7e50},
 hair:{scale:.05,vary:.48,ramp:0xc9a58a,mix:.32,bump:.03,rough:.16,sheen:.46,glow:0xb98d6a},
 carpaint:{scale:.45,vary:.04,ramp:0xf6ebdc,mix:.2,bump:.026,rough:.09,base:.65},
 leafy:{scale:.25,vary:.68,ramp:0xd8ff9a,mix:.62,bump:.32,rough:.12,sheen:.34,glow:0xb6ff66},
 soil:{scale:1.25,vary:.44,ramp:0xffcf9d,mix:.75,bump:.58,rough:.12,cracks:.52},
 grass:{scale:.8,vary:.56,ramp:0xffe486,mix:.72,bump:.42,rough:.1},
 road:{scale:.82,vary:.24,ramp:0xdcd4c6,mix:.56,bump:.21,rough:.18,tar:.72,cracks:.66,wet:.52},
 hard:{scale:1,vary:.26,ramp:0xe8d9c7,mix:.56,bump:.24,rough:.2,tar:.3,cracks:.58,wet:.48},
}

const vertex=local=>`#include <project_vertex>
 vec4 sp=vec4(transformed,1.);vec3 sn=objectNormal;
 #ifdef USE_INSTANCING
 sp=instanceMatrix*sp;sn=mat3(instanceMatrix)*sn;
 #endif
 vec4 surfWorld=modelMatrix*sp;
 vSurfH=surfWorld.y;
 vSurfMirror=reflectMatrix*surfWorld;
 ${local?`vSurfP=sp.xyz*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));vSurfN=sn;
  vec3 lgn=normalize(sn);float llv=step(.65,abs(lgn.y));
  vec2 ls=normalize(vec2(lgn.z,-lgn.x)+vec2(1e-5,0.));
  vec3 lt1=llv>.5?vec3(1.,0.,0.):vec3(ls.x,0.,ls.y),lt2=llv>.5?vec3(0.,0.,1.):vec3(0.,1.,0.);
  vSurfT1=(modelViewMatrix*vec4(lt1,0.)).xyz;vSurfT2=(modelViewMatrix*vec4(lt2,0.)).xyz;`
 :'vSurfP=surfWorld.xyz;vSurfN=mat3(modelMatrix)*sn;'}`
const VARYING=local=>`varying vec3 vSurfP,vSurfN${local?',vSurfT1,vSurfT2':''};varying float vSurfH;varying vec4 vSurfMirror;\n`
const AXES=`vec3 gn=normalize(vSurfN);float level=step(.65,abs(gn.y));
 vec2 side=normalize(vec2(gn.z,-gn.x)+vec2(1e-5,0.));
 vec2 uvS=level>.5?vSurfP.xz:vec2(dot(vSurfP.xz,side),vSurfP.y);`

export function finish(material,kind,{local=false}={}){
 const k=kinds[kind]
 if(!k)return material
 material.userData.finished=true
 material.userData.look=kind
 material.onBeforeCompile=shader=>{
  const vec=(...v)=>({value:new T.Vector4(...v)})
  Object.assign(shader.uniforms,{
   surfNoise:{value:field},surfSlope:{value:slopes},surfOn:surfaceState.on,sNight:surfaceState.night,
   surfBrickTex:surfaceState.brickTex,surfTileTex:surfaceState.tileTex,surfHasPhoto:surfaceState.hasPhoto,
   reflectMap:surfaceState.reflectMap,reflectMatrix:surfaceState.reflectMatrix,mirrorOn:surfaceState.mirrorOn,
   sA:vec(k.scale,k.vary,k.mix,k.bump),sB:vec(k.rough,k.streak||0,k.base||0,k.wet||0),sC:vec(k.tar||0,k.cracks||0,k.rust||0,k.sheen||0),
   sBrick:vec(...(k.brick||[0,0,0]),k.joint||0),sPhoto:vec(k.photo||0,k.photoMix||0,k.solar||0,0),sGrain:{value:k.grain||0},
   sRamp:{value:new T.Color(k.ramp)},sGlow:{value:new T.Color(k.glow||0)},sDust:{value:new T.Color(0x886443)},
  })
  shader.vertexShader='uniform mat4 reflectMatrix;\n'+VARYING(local)+shader.vertexShader.replace('#include <project_vertex>',vertex(local))
  shader.fragmentShader=VARYING(local)+'uniform sampler2D surfNoise,surfSlope,reflectMap,surfBrickTex,surfTileTex;uniform float mirrorOn,sNight,surfHasPhoto;uniform vec4 sA,sB,sC,sBrick,sPhoto;uniform vec3 sRamp,sGlow,sDust;uniform float surfOn,sGrain;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`#include <map_fragment>
    float sRough=0.,sMetal=0.,sWet=0.;vec2 sSlope=vec2(0.);
    ${AXES}
    if(surfOn>.5){
     vec2 q=uvS;
     if(sGrain>0.)q=vec2(q.x*.16,q.y+texture2D(surfNoise,q/3.1).r*.35);
     vec4 broad=texture2D(surfNoise,q/(sA.x*23.)),mid=texture2D(surfNoise,q/(sA.x*5.3)+.37),grit=texture2D(surfNoise,q/(sA.x*1.3)+.71);
     diffuseColor.rgb*=1.+((broad.r-.5)*1.15+(mid.g-.5)*.9+(grit.b-.5)*.85)*sA.y;
     diffuseColor.rgb*=mix(vec3(1.),sRamp,smoothstep(.44,.68,broad.g)*sA.z);
     if(sGrain>0.)diffuseColor.rgb*=.78+.42*smoothstep(.3,.72,texture2D(surfNoise,vec2(q.x/1.7,q.y/.23)).g);
     float vDistSq=dot(vViewPosition,vViewPosition);
     #ifndef USE_MAP
     // World-space Poly Haven CC0 photographic textures on buildings (zero UV stretching, zero extra draw calls!)
     if(sPhoto.x>.5&&surfHasPhoto>.5){
      bool isBrick=sPhoto.x<1.5;
      vec2 pUv=isBrick?(uvS/vec2(2.6,2.2)):(uvS/(sBrick.x>1.?6.2:4.6));
      vec3 pCol=isBrick?texture2D(surfBrickTex,pUv).rgb:texture2D(surfTileTex,pUv).rgb;
      float pLum=dot(pCol,vec3(.2126,.7152,.0722));
      float pNorm=isBrick?clamp(pLum/0.289,0.38,1.58):clamp(pLum/0.123,0.48,1.52);
      vec3 pTint=isBrick?mix(vec3(1.),clamp(pCol/max(pLum,0.03),0.72,1.28),0.34):vec3(1.);
      diffuseColor.rgb*=mix(vec3(1.),pNorm*pTint,sPhoto.y);
      sRough+=(1.-pNorm)*(isBrick?.26:.18);
      // Single-fetch photographic bump using GPU quad derivatives (3x fewer 1024x1024 fetches!)
      if(vDistSq<2704.){
       float pFade=1.-smoothstep(24.,52.,sqrt(vDistSq));
       sSlope+=clamp(vec2(-dFdx(pNorm),-dFdy(pNorm))*5.,-1.2,1.2)*pFade;
      }
     }
     if(sPhoto.z>.5){
      // Rooftop photovoltaic silicon cells with crisp silver busbars & specular sky sheen
      vec2 sc=fract(uvS/vec2(.28,.34));
      vec2 pxS=fwidth(uvS/vec2(.28,.34))+1e-4;
      float grid=max(1.-smoothstep(.025,.025+pxS.x,min(sc.x,1.-sc.x)),1.-smoothstep(.025,.025+pxS.y,min(sc.y,1.-sc.y)));
      float bus=1.-smoothstep(.008,.008+pxS.x,abs(sc.x-.5));
      diffuseColor.rgb=mix(diffuseColor.rgb*(.82+.32*mid.g),vec3(.68,.74,.82),max(grid*.75,bus*.42));
      sRough=-.72+grid*.25;sMetal=.58;
     }
     #endif
     if(sBrick.x>0.&&(sPhoto.x<.5||sPhoto.x>1.5||surfHasPhoto<.5)){
      vec2 bc=uvS/sBrick.xy;float row=floor(bc.y);bc.x+=mod(row,2.)*.5;
      vec2 f=fract(bc),px=fwidth(bc)+1e-4,half_=sBrick.z/sBrick.xy;
      vec2 gap=1.-smoothstep(half_-px*.5,half_+px*.5,min(f,1.-f));
      float mortar=max(gap.x,gap.y),near=1.-smoothstep(.22,.75,max(px.x,px.y));
      float h=fract(sin(dot(vec2(floor(bc.x),row),vec2(41.3,289.1)))*43758.5453);
      diffuseColor.rgb*=1.+(h-.5)*.44*near;
      diffuseColor.rgb*=mix(vec3(1.),vec3(.74,.69,.72),step(.89,h)*near);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*.45+vec3(.24,.21,.18),mortar*near*sBrick.w*6.2);
      vec2 lip=half_*3.2;
      sSlope+=(step(1.-lip,f)-step(f,lip))*near*.95;
      sRough+=mortar*.14;
     }
     float streak=0.;
     if(level<.5){
      if(sB.y>0.){
       streak=smoothstep(.52,.76,texture2D(surfNoise,vec2(uvS.x/2.2,uvS.y/30.)).r);
       diffuseColor.rgb*=1.-streak*sB.y*.47*(.35+mid.g);
      }
      if(sB.z>0.){
       float maxH=${local?'.52':'1.25'};
       float low=(1.-smoothstep(.02,maxH,vSurfH+(mid.r-.5)*${local?'.35':'1.6'}))*sB.z;
       diffuseColor.rgb=mix(diffuseColor.rgb,sDust,low*${local?'.48':'.58'});
       // Contact shade at the foot of masonry, with a broken rain line.
       if(sPhoto.x>.5){
        float rise=max(0.,vSurfH);
        float damp=1.-smoothstep(.05,.34+.48*mid.b+.15*grit.r,rise);
        diffuseColor.rgb*=1.-.25*damp-.24*exp(-rise*6.);
        sRough+=.11*damp;
       }
       sRough+=low*${local?'.38':'.16'};
      }
     }else{
      if(sC.x>0.){
       float tar=smoothstep(.61,.665,broad.g+(grit.r-.5)*.14)*sC.x;
       diffuseColor.rgb*=1.-tar*.44;sRough-=tar*.34;
      }
      if(sC.y>0.){
       float crack=(1.-smoothstep(.014,.072,texture2D(surfNoise,q/4.7+.5).a))*smoothstep(.52,.68,broad.r)*sC.y;
       diffuseColor.rgb*=1.-crack*.58;sRough+=crack*.12;
      }
      if(sB.w>0.){
       // Expressive post-rain damp & wet streaks reusing broad+mid octaves (zero extra texture fetch)
       sWet=smoothstep(.56,.70,broad.r*.58+mid.b*.42+(grit.b-.5)*.08)*sB.w;
       diffuseColor.rgb*=1.-sWet*.46;
      }
     }
     sRough+=((mid.g+grit.r)*.5-.5)*sB.x*2.2;
     if(sC.z>0.){
      float rust=smoothstep(.63,.74,mid.r+(grit.b-.5)*.55)*sC.z;
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.21,.075,.025)*(.6+grit.g),rust);sRough+=rust*.42;sMetal=rust*.82;
     }
     // Skip redundant surfSlope fetches when photo texture slopes already drive relief
     if(sA.w>0.&&vDistSq<${local?'784.':'1600.'}&&(sPhoto.x<.5||surfHasPhoto<.5)){
      float sFade=1.-smoothstep(${local?'12.,28.':'20.,40.'},sqrt(vDistSq));
      sSlope+=((texture2D(surfSlope,q/(sA.x*${local?'.22':'1.85'})).rg*2.-1.)+(texture2D(surfSlope,q/(sA.x*7.6)).ba*2.-1.)*${local?'.25':'.85'})*sFade;
     }
    }`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(clamp(roughnessFactor+sRough,.05,1.),.06,sWet);`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    metalnessFactor=sPhoto.z>.5?sMetal:clamp(metalnessFactor*(1.-sMetal),0.,1.);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    if(surfOn>.5&&sA.w>0.){
     ${local
      ?'normal=normalize(normal+(vSurfT1*sSlope.x+vSurfT2*sSlope.y)*sA.w*(1.-sWet*.88));'
      :`vec3 T1=level>.5?vec3(1.,0.,0.):vec3(side.x,0.,side.y),T2=level>.5?vec3(0.,0.,1.):vec3(0.,1.,0.);
        normal=normalize(normal+(viewMatrix*vec4(T1*sSlope.x+T2*sSlope.y,0.)).xyz*sA.w*(1.-sWet*.88));`}
    }`)
   .replace('#include <opaque_fragment>',`
    if(surfOn>.5){
     vec3 vDirN=normalize(vViewPosition);
     float ndv=clamp(abs(dot(normal,vDirN)),0.,1.);
     // Live planar reflection OR zero-cost sky-Fresnel water sheen on wet asphalt!
     if(sWet>.02){
      float fres=.04+.92*pow(1.-ndv,4.2);
      if(mirrorOn>.5&&vSurfMirror.w>.01){
       vec2 mUv=vSurfMirror.xy/vSurfMirror.w;
       if(mUv.x>0.&&mUv.x<1.&&mUv.y>0.&&mUv.y<1.){
        vec2 jit=(texture2D(surfNoise,vSurfP.xz/3.2).rg-.5)*.005*(1.-sWet*.55);
        vec3 mir=texture2D(reflectMap,clamp(mUv+jit,0.002,0.998)).rgb;
        outgoingLight=mix(outgoingLight,mir*.94,clamp(fres*sWet*.92,0.,.78));
       }
      }else{
       vec3 skySheen=mix(vec3(.22,.28,.38),vec3(.68,.56,.46),1.-ndv)*(1.-sNight*.65)+vec3(.08,.12,.22)*sNight;
       outgoingLight=mix(outgoingLight,skySheen,clamp(fres*sWet*.58,0.,.46));
      }
     }
     if(sC.w>0.){
      // Soft dual-lobe rim/subsurface bleed through skin, cloth, hair and leaves
      float rim=pow(1.-ndv,2.2);
      outgoingLight+=diffuseColor.rgb*sGlow*(reflectedLight.indirectDiffuse.g+reflectedLight.directDiffuse.g*.42+.05)*rim*sC.w*1.55;
     }
    }
    #include <opaque_fragment>`)
 }
 material.customProgramCacheKey=()=>local?'finish-local-v10':'finish-v10'
 return material
}

// Dielectric Fresnel glass with pseudo-interior parallax rooms, blinds/curtains, per-pane warp & HDR night lighting
export function windows(material){
 material.userData.finished=true
 material.onBeforeCompile=shader=>{
  Object.assign(shader.uniforms,{surfOn:surfaceState.on,sNight:surfaceState.night})
  shader.vertexShader='uniform mat4 reflectMatrix;\n'+VARYING(false)+shader.vertexShader.replace('#include <project_vertex>',vertex(false))
  shader.fragmentShader=VARYING(false)+'uniform float surfOn,sNight;\n'+shader.fragmentShader
   .replace('#include <map_fragment>',`#include <map_fragment>
    ${AXES}
    float row=floor((vSurfP.y-.25)/3.42),rise=vSurfP.y-1.95-3.42*row,bay=uvS.x/1.18;
    vec2 cell=vec2(floor(bay),row);
    vec2 cellUv=vec2(fract(bay),clamp((rise+1.05)/2.1,0.,1.));
    float h=fract(sin(dot(cell,vec2(12.9898,78.233)))*43758.5453),h2=fract(h*91.7),h3=fract(h*57.31),h4=fract(h*23.17);
    vec2 px=fwidth(vec2(bay,vSurfP.y));
    float mullion=1.-smoothstep(.032,.032+px.x,min(cellUv.x,1.-cellUv.x));
    float transom=1.-smoothstep(.024,.024+px.y,abs(rise-.44));
    float frame=max(mullion,transom)*(1.-smoothstep(.18,.6,px.x))*(1.-level);
    // Parallax interior room cuboid (recessed floor, ceiling, back wall + blinds)
    vec3 rayW=normalize(vSurfP-cameraPosition);
    vec2 rayLocal=vec2(dot(rayW.xz,side),rayW.y)/(abs(dot(rayW,gn))+.25);
    vec2 roomHit=cellUv+rayLocal*.22;
    float backWall=smoothstep(.1,.85,1.-max(abs(roomHit.x-.5)*1.4,abs(roomHit.y-.5)*1.35));
    float blinds=step(h4,.34)*smoothstep(.35,.72,cellUv.y)*(.55+.45*sin(cellUv.y*58.)*(1.-smoothstep(.04,.19,px.y)));
    float curtain=step(h2,.28)*smoothstep(.28,.5,abs(cellUv.x-.5))*surfOn;
    vec3 interior=mix(vec3(.025,.038,.05),vec3(.07,.065,.06),backWall*.7);
    interior=mix(interior,vec3(.24,.20,.16)*(.5+h),max(curtain*.85,blinds*.55));
    // Sill dust & subtle streak near bottom of pane
    float sillDirt=(1.-smoothstep(0.,.18,cellUv.y))*.28;
    // Recessed reveals, a dark lintel and sunlit blinds inside existing bays.
    float reveal=min(min(roomHit.x,1.-roomHit.x),min(roomHit.y,1.-roomHit.y));
    float lit=smoothstep(.0,.15,reveal)*(1.-smoothstep(.73,1.,cellUv.y));
    interior*=.56+lit*.61;
    interior+=vec3(.14,.086,.046)*blinds*lit*(1.-sNight);
    interior=mix(interior,vec3(.021,.034,.045),.45*smoothstep(.6,1.,cellUv.y));
    diffuseColor.rgb=mix(interior*(.72+.6*h),vec3(.035,.04,.045),frame*surfOn);
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.10,.08),sillDirt*(1.-frame));`)
   .replace('#include <roughnessmap_fragment>',`#include <roughnessmap_fragment>
    roughnessFactor=mix(.03+.09*h3+curtain*.14,.52,frame);`)
   .replace('#include <metalnessmap_fragment>',`#include <metalnessmap_fragment>
    // Dielectric glass (not metal) so real environment Fresnel shines cleanly
    metalnessFactor=mix(.06,.38,frame);`)
   .replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
    // Subtle per-pane normal warp breaks up reflected skylines across adjacent panes
    normal=normalize(normal+(viewMatrix*vec4(vec3(side.x,0.,side.y)*(h-.5)+vec3(0.,h3-.5,0.),0.)).xyz*.085*surfOn);`)
   .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
    float roomOn=step(1.-sNight*.56,h3)*sNight*(1.-frame)*(1.-curtain*.55);
    vec3 warmRoom=vec3(1.15,.68,.28),coolRoom=vec3(.78,.94,1.22);
    float ceilingBand=.65+.85*smoothstep(.15,.9,roomHit.y);
    float blindMask=1.-blinds*.45;
    totalEmissiveRadiance+=mix(warmRoom,coolRoom,step(.68,h))*roomOn*ceilingBand*blindMask*(.42+1.08*h2);`)
 }
 material.customProgramCacheKey=()=>'window-v2'
 return material
}

// Gives every plain standard material under a node its surface detail. Shared materials are copied first,
// so the campus, the rooms, vehicles and people keep their own versions.
export function dresser(pick,options){
 const made=new Map()
 return root=>root.traverse(o=>{
  if(!o.isMesh)return
  const m=o.material
  if(!m.isMeshStandardMaterial||m.transparent||m.userData.finished||m.userData.water)return
  if(!made.has(m)){
   const kind=m.userData.look||pick?.(m)||(m.metalness>.45?'metal':'plaster')
   let result=m
   if(kind!=='none'){
    result=m.clone();result.userData={...m.userData}
    if(kind==='window')windows(result);else finish(result,kind,options)
   }
   made.set(m,result)
  }
  o.material=made.get(m)
 })
}
