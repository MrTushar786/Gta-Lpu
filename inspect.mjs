import {chromium} from 'playwright-core'
import {build} from 'esbuild'
import fs from 'node:fs'
import sharp from 'sharp'
const images={}
for(let f of fs.readdirSync('assets').filter(f=>fs.statSync('assets/'+f).isFile()))images[f.split('.')[0]]=f.endsWith('.hdr')?'data:application/octet-stream;base64,'+fs.readFileSync('assets/'+f).toString('base64'):'data:image/jpeg;base64,'+(await sharp('assets/'+f).resize(f==='sky.jpg'?2048:1024).jpeg().toBuffer()).toString('base64')
const src=`
import {T,scene,camera,renderer,loadTextures,light} from './engine'
import {makeCampus,local,angle,places,campus} from './world'
import * as rooms from './rooms'
async function init(){
 await loadTextures();makeCampus()
 window.show=(spec)=>{
 const [name,x,y,z,yaw,pitch,fov,time]=spec
 if(rooms.room.visible)rooms.leaveRoom()
 campus.visible=!name.startsWith("in-")
 if(!campus.visible)rooms.enterRoom(places.find(p=>p.type===name.slice(3)))
 camera.position.set(x,y,z);light(x,z,time||12,!campus.visible);camera.rotation.set(pitch,yaw,0,'YXZ');camera.fov=fov;camera.updateProjectionMatrix()
 renderer.render(scene,camera)
 return renderer.domElement.toDataURL('image/jpeg',.94)
 }
}
init().catch(e=>console.error(e))
`
const js=await build({stdin:{contents:src,resolveDir:process.cwd()+'/src'},bundle:true,write:false,define:{ASSETS:JSON.stringify(images)}})
const b=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 const page=await b.newPage({viewport:{width:960,height:600}})
 page.on('pageerror',console.error);page.on('console',m=>console.log(m.text().slice(0,100)))
 await page.setContent('<canvas id="view"></canvas><script>'+js.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>')
 await page.waitForFunction(()=>window.show)
 const views=JSON.parse(fs.readFileSync('views.json','utf8').replace(/^\uFEFF/,''))
 for(let view of views)if(process.argv.length===2||process.argv.includes(view[0])){
 const data=await page.evaluate(v=>window.show(v),view)
 fs.writeFileSync('review/'+view[0]+'.jpg',Buffer.from(data.split(',')[1],'base64'))
 console.log(view[0])
 }
}finally{await b.close()}
