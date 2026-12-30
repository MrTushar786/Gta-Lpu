import * as T from 'three'
import {atmos,sunDir} from './engine'
import {surfaceState} from './materials'

// Software rasterizer for browsers without WebGL2. The scene, instancing,
// perspective camera and animations are shared with the hardware renderer.
const model=new T.Matrix4(),view=new T.Matrix4(),frustum=new T.Frustum()
const instance=new T.Matrix4(),bounds=new T.Sphere(),color=new T.Color(),light=new T.Vector3()
const lowSphere=new T.SphereGeometry(.5,6,4),box=new T.BoxGeometry()
const lowTube=new T.TorusGeometry(1,.055,4,12)
const lastView=new T.Matrix4()
let background,staticDepth,lightKey
const textures=new WeakMap()
const buffer=document.createElement('canvas')
const output=buffer.getContext('2d',{alpha:false})
let W,H,focal,frame,pixels,depth,ctx
let verts=new Float32Array(4096)
let red,green,blue,texture,unlit,side
const near=.09
function sampleMap(map){
 const image=map.image
 if(!image?.width||image.data)return null
 if(!textures.has(image)){
  const c=document.createElement('canvas')
  c.width=Math.min(image.width,512);c.height=Math.min(image.height,512)
  const g=c.getContext('2d')
  g.drawImage(image,0,0,c.width,c.height)
  textures.set(image,g.getImageData(0,0,c.width,c.height))
 }
 return textures.get(image)
}
function rgb(r,g,b){
 return 0xff000000|Math.min(r,255)|(Math.min(g,255)<<8)|(Math.min(b,255)<<16)
}
// Vertex layout: camera x,y, positive depth, u,v. Clip edges before dividing.
function cut(out,i,j){
 const p=verts,f=(near-p[i+2])/(p[j+2]-p[i+2])
 for(let k=0;k<5;k++)p[out+k]=p[i+k]+f*(p[j+k]-p[i+k])
 p[out+2]=near
}
function face(i,j,k){
 const p=verts
 if(p[i+2]<near||p[j+2]<near||p[k+2]<near){
  if(p[i+2]<near&&p[j+2]<near&&p[k+2]<near)return
  // Rotate so the first point is behind and the last is in front.
  while(p[i+2]>=near||p[k+2]<near){const a=i;i=j;j=k;k=a}
  cut(0,i,k)
  if(p[j+2]<near){cut(5,j,k);triangle(0,5,k)}
  else{cut(5,i,j);triangle(0,5,j);triangle(0,j,k)}
 }else triangle(i,j,k)
}
function triangle(i,j,k){
 const p=verts,az=1/p[i+2],bz=1/p[j+2],cz=1/p[k+2]
 const ax=W*.5+p[i]*az*focal,ay=H*.5-p[i+1]*az*focal
 const bx=W*.5+p[j]*bz*focal,by=H*.5-p[j+1]*bz*focal
 const cx=W*.5+p[k]*cz*focal,cy=H*.5-p[k+1]*cz*focal
 const top=Math.max(0,Math.ceil(Math.min(ay,by,cy))),end=Math.min(H,Math.ceil(Math.max(ay,by,cy)))
 if(top>=end||Math.min(ax,bx,cx)>=W||Math.max(ax,bx,cx)<0)return
 const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,area=dx*ey-dy*ex
 if(Math.abs(area)<.14||(side===T.FrontSide&&area>0)||(side===T.BackSide&&area<0))return
 const x=p[j]-p[i],y=p[j+1]-p[i+1],z=p[i+2]-p[j+2]
 const u=p[k]-p[i],v=p[k+1]-p[i+1],w=p[i+2]-p[k+2]
 const nx=y*w-z*v,ny=z*u-x*w,nz=x*v-y*u
 const diffuse=Math.max(0,(nx*light.x+ny*light.y+nz*light.z)*(area<0?1:-1)/Math.sqrt(nx*nx+ny*ny+nz*nz+1e-15))
 const shade=unlit?1.12:(.70+.51*diffuse)*(1-atmos.night*.56)
 const fog=Math.min(.76,(p[i+2]+p[j+2]+p[k+2])*.0012)*(1-atmos.night*.8)
 const gold=unlit?0:atmos.gold*diffuse
 const r=red*shade*(1-fog)*(1+.07*gold)+fog*222,g=green*shade*(1-fog)+fog*200,b=blue*shade*(1-fog)*(1-.13*gold)+fog*181
 const solid=rgb(r,g,b),tex=texture
 const db=ey/area,dc=-dy/area,dz=(bz-az)*db+(cz-az)*dc
 const au=p[i+3]*az,av=p[i+4]*az,bu=p[j+3]*bz-au,bv=p[j+4]*bz-av,cu=p[k+3]*cz-au,cv=p[k+4]*cz-av
 const du=bu*db+cu*dc,dv=bv*db+cv*dc
 for(let row=top;row<end;row++){
  const one=(ay>row)!==(by>row)?ax+dx*(row-ay)/dy:cx+(bx-cx)*(row-cy)/(by-cy)
  const two=(ay>row)!==(cy>row)?ax+ex*(row-ay)/ey:cx+(bx-cx)*(row-cy)/(by-cy)
  const start=Math.max(0,Math.ceil(Math.min(one,two))),stop=Math.min(W,Math.ceil(Math.max(one,two)))
  const b1=((start-ax)*ey-(row-ay)*ex)/area,c1=((row-ay)*dx-(start-ax)*dy)/area
  let d=az+b1*(bz-az)+c1*(cz-az),s=au+b1*bu+c1*cu,t=av+b1*bv+c1*cv
  for(let at=row*W+start,last=row*W+stop;at<last;at++,d+=dz,s+=du,t+=dv){
   if(d<=depth[at])continue
   if(tex){
    const a=s/d,h=-t/d
    const n=4*(((h-Math.floor(h))*tex.height|0)*tex.width+((a-Math.floor(a))*tex.width|0))
    if(tex.data[n+3]<95)continue
    pixels[at]=rgb(r*tex.data[n]/255,g*tex.data[n+1]/255,b*tex.data[n+2]/255)
   }else pixels[at]=solid
   depth[at]=d
  }
 }
}
function draw(o,camera,range){
 const m=o.material,geo=o.geometry
 if(!o.isMesh||!m.color||m.opacity<.5||!m.visible||o.frustumCulled&&!frustum.intersectsObject(o))return
 if(!geo.boundingSphere)geo.computeBoundingSphere()
 side=m.side
 const count=o.isInstancedMesh?o.count:1
 for(let n=0;n<count;n++){
  if(o.isInstancedMesh){o.getMatrixAt(n,instance);model.multiplyMatrices(o.matrixWorld,instance)}
  else model.copy(o.matrixWorld)
  bounds.copy(geo.boundingSphere).applyMatrix4(model)
  if(!frustum.intersectsSphere(bounds))continue
  const dist=bounds.center.distanceTo(camera.position)
  if(dist>range+bounds.radius||bounds.radius*focal<dist*1.4)continue
  let shape=geo
  const type=geo.userData.primitive||geo.type
  if(type==='RoundedBoxGeometry'&&dist>6)shape=box
  if(type==='SphereGeometry'&&(geo.userData.radius??geo.parameters?.radius)===.5&&dist>4)shape=lowSphere
  if(type==='TorusGeometry'&&dist>25&&geo.userData.radius===1)shape=lowTube
  const pos=shape.attributes.position,uv=shape.attributes.uv,idx=shape.index?.array
  if(pos.count*5+10>verts.length)verts=new Float32Array(pos.count*5+10)
  view.multiplyMatrices(camera.matrixWorldInverse,model)
  const e=view.elements,p=verts
  if(o.instanceColor){o.getColorAt(n,color);color.multiply(m.color)}else color.copy(m.color)
  unlit=m.isMeshBasicMaterial||m.emissiveIntensity>0&&m.emissive?.getHex()>0
  color.convertLinearToSRGB()
  red=color.r*255;green=color.g*255;blue=color.b*255
  const brick=m.userData.look==='brick'&&!m.map&&dist-bounds.radius<65
  texture=brick?sampleMap(surfaceState.brickTex.value):m.map&&uv?sampleMap(m.map):null
  if(brick){red=232;green=168;blue=154}
  const world=model.elements
  const rx=m.map?.repeat.x||1,ry=m.map?.repeat.y||1
  for(let l=0,q=10;l<pos.count;l++,q+=5){
   const x=pos.getX(l),y=pos.getY(l),z=pos.getZ(l)
   p[q]=x*e[0]+y*e[4]+z*e[8]+e[12]
   p[q+1]=x*e[1]+y*e[5]+z*e[9]+e[13]
   p[q+2]=-(x*e[2]+y*e[6]+z*e[10]+e[14])
   if(brick){
    const wx=x*world[0]+y*world[4]+z*world[8]+world[12]
    const wy=x*world[1]+y*world[5]+z*world[9]+world[13]
    const wz=x*world[2]+y*world[6]+z*world[10]+world[14]
    const normal=shape.attributes.normal
    const nx=normal.getX(l),ny=normal.getY(l),nz=normal.getZ(l)
    const dx=world[0]*nx+world[4]*ny+world[8]*nz
    const dz=world[2]*nx+world[6]*ny+world[10]*nz
    const axis=Math.sqrt(dx*dx+dz*dz)
    p[q+3]=axis>.0001?(wx*dz-wz*dx)/(axis*5):wx/5
    p[q+4]=(axis>.0001?wy:wz)/4
   }else if(texture){p[q+3]=uv.getX(l)*rx;p[q+4]=uv.getY(l)*ry}
  }
  const end=Math.min(idx?.length??pos.count,shape.drawRange.start+shape.drawRange.count)
  for(let l=shape.drawRange.start;l+2<end;l+=3){
   if(idx)face(10+idx[l]*5,10+idx[l+1]*5,10+idx[l+2]*5)
   else face(10+l*5,15+l*5,20+l*5)
  }
 }
}
export function software3D(canvas,scene,camera,range,width,height,fixed){
 if(W!==width||H!==height){
  W=buffer.width=width;H=buffer.height=height
  ctx=canvas.getContext('2d',{alpha:false})
  frame=ctx.createImageData(W,H);pixels=new Uint32Array(frame.data.buffer)
  depth=new Float32Array(W*H)
  background=new Uint32Array(W*H);staticDepth=new Float32Array(W*H)
  lightKey=null
 }
 scene.updateMatrixWorld();camera.updateMatrixWorld()
 focal=H*.5*camera.projectionMatrix.elements[5]
 frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))
 light.copy(sunDir).transformDirection(camera.matrixWorldInverse)
 const night=atmos.night,gold=atmos.gold
 // Reuse static colour and depth only when the projected scene is unchanged.
 // Animated meshes still depth-test against the cached buildings each frame.
 const key=Math.round(night*32)+':'+Math.round(gold*32)+':'+Math.round(sunDir.x*64)
 const outdoor=fixed.parent.visible
 if(outdoor&&lightKey===key&&lastView.equals(view)){
  pixels.set(background);depth.set(staticDepth)
 }else{
  depth.fill(0)
  for(let y=0;y<H;y++){
   const h=Math.min(1,y/H*2)
   pixels.fill(rgb((95+135*h)*(1-night*.92),(158+59*h-gold*h*32)*(1-night*.87),(218-gold*h*68)*(1-night*.76)),y*W,(y+1)*W)
  }
  if(outdoor){
   lastView.copy(view);lightKey=key
   fixed.traverseVisible(o=>{if(o.isMesh)draw(o,camera,range)})
   background.set(pixels);staticDepth.set(depth)
  }else lightKey=null
 }
 scene.traverseVisible(o=>{if(o.isMesh&&o.parent!==fixed)draw(o,camera,range)})
 output.putImageData(frame,0,0)
 ctx.drawImage(buffer,0,0,canvas.width,canvas.height)
}
