import {build} from 'esbuild'
import {chromium} from 'playwright-core'
import fs from 'node:fs'
import sharp from 'sharp'
const assets={}
for(let f of fs.readdirSync('assets')){if(fs.statSync('assets/'+f).isDirectory())continue;assets[f.split('.')[0]]=f.endsWith('.hdr')?'data:application/octet-stream;base64,'+fs.readFileSync('assets/'+f).toString('base64'):'data:image/jpeg;base64,'+(await sharp('assets/'+f).resize(64).jpeg().toBuffer()).toString('base64')}
const checks=`
const assert=(ok,why)=>{if(!ok)throw Error(why+' '+JSON.stringify(P))}
const go=(sec,k)=>{if(k)held[k]=true;for(let i=0;i<sec*90;i++)simulate(1/90);if(k)held[k]=false}
const get=type=>places.find(p=>p.type===type)
for(let p of places){
 travel(p)
 assert(free(P.x,P.z,.33),p.name+' blocked')
 if(p.id===0)continue
 assert(context(),p.name+' prompt')
 action('e')
 if(p.type==='gate'){assert(gates.find(g=>g.p===p).wall.open,'gate closed');continue}
 assert(indoor===p,p.name+' failed entrance')
 assert(rooms.canWalk(P.x,P.z),p.name+' indoor blocked')
 exitRoom()
}
console.log('Doors and gate',places.length)
travel(get('swim'));action('e');action('e');go(11,'w')
assert(data.stamps.includes('Swim 25 m'),'swim')
travel(get('hoops'));action('e');action('e');go(.95);shoot();go(2.25)
assert(data.stamps.includes('Score a basket'),'basketball')
console.log('Swimming and basketball passed')
travel(get('hospital'));action('e');action('e');await new Promise(resolve=>setTimeout(resolve,0));document.querySelector('#panel .option').click()
assert(vehicleNow===rides[2]&&trip.type==='mall','dispatch')
const way=[[960,700],[958,757],[948,793],[935,825],[922,853],[913,866],[907,873],[901,878],[890,881],[870,884],[839,889]]
for(let i=0;i<2;i++){
 let k=i?'s':'w'
 for(let [x,z] of (i?[...way].reverse().slice(1).concat([[960,626]]):way)){
  let j=0
  while(++j<3500&&Math.hypot(P.x-x,P.z-z)>3){
   const d=Math.atan2(P.x-x,P.z-z)+(i?Math.PI:0)-P.yaw
   const steer=Math.atan2(Math.sin(d),Math.cos(d))*(i?-1:1)
   held.a=steer>.06;held.d=steer<-.06
   go(.011,Math.abs(P.v)<6?k:'b')
  }
  held.a=held.d=false
  assert(j<3500,'stuck near '+x+','+z)
 }
 go(2,' ')
 assert(dist(trip)<48,'mission proximity')
 action('e')
}
assert(data.stamps.includes('Ambulance run'),'ambulance mission')
for(let v of rides){
 travel(places[0]);Object.assign(P,{x:960,z:650+rides.indexOf(v)*24,yaw:0});drive(v,true);go(1,'w')
 assert(P.v>1,'acceleration '+v.name)
 go(1,'a');assert(P.yaw>.02,'steer '+v.name)
 go(1,' ');assert(Math.abs(P.v)<.1,'brake '+v.name)
 park()
}
console.log('All three vehicles passed')
// drift, grip recovery, suspension and tyre tracks
const cart=rides[0],ride=(x,z)=>{travel(places[0]);Object.assign(cart,{x,z,angle:Math.PI});drive(cart)}
ride(960,650);go(2.5,'w');held.shift=held.w=true;go(.7,'a');assert(Math.abs(P.lat)>1,'handbrake drift '+P.lat)
held.shift=false;go(.3,'w');held.w=true;go(1.2);assert(Math.abs(P.lat)<.4,'grip returns '+P.lat);held.w=false
park();ride(960,650);go(2.5,'w');go(.3,' ');const dive=cart.phys?cart.phys.getState().pitch:cart.body.rotation.x;assert(Math.abs(dive)>.001,'brake dive '+dive);go(3,' ');const settled=cart.phys?cart.phys.getState().pitch:cart.body.rotation.x;assert(Math.abs(settled)<.02,'springs settle '+settled)
park();ride(1052,1640);const laid=tracks.mesh.geometry.drawRange.count;go(2,'w');assert(tracks.mesh.geometry.drawRange.count>laid+100,'tyre tracks')
park()
console.log('Drift, suspension and tracks passed')
startSprint()
assert(race.index===0&&vehicleNow.name==='Sports Car','sprint start')
go(.3)
assert(!race.started,'timer should wait for acceleration')
for(const {x,z} of course){
 let steps=0
 while(++steps<3000&&Math.hypot(P.x-x,P.z-z)>3){
  const d=Math.atan2(P.x-x,P.z-z)-P.yaw
  const steer=Math.atan2(Math.sin(d),Math.cos(d))
  held.a=steer>.06;held.d=steer<-.06
  go(.011,Math.abs(P.v)<7?'w':'b')
 }
 held.a=held.d=false
 assert(steps<3000,'sprint gate '+x+','+z)
}
assert(!race&&data.best>0&&data.stamps.includes('Campus sprint'),'finish sprint')
console.log('Campus sprint passed',data.best)
park()
travel(places[0]);[P.x,P.z]=local(9.12,-14.02);P.yaw=angle-.425;go(3.35,'w');P.yaw=angle;go(4.4,'w');assert(P.y>7,'theatre stairs')
window.result='pass'
`
const src=fs.readFileSync('src/main.js','utf8').replace('tick(last);hud();',checks+';hud();').replace('console.error(e)','window.result=String(e);console.error(e)')
const js=await build({entryPoints:['src/App.jsx'],bundle:true,write:false,define:{ASSETS:JSON.stringify(assets)},
 plugins:[{name:'gameplay-checks',setup(builder){
  builder.onLoad({filter:/[\\/]src[\\/]main\.js$/},()=>({contents:src,resolveDir:process.cwd()+'/src'}))
 }}]})
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
try{
 const page=await browser.newPage()
 page.on('console',m=>console.log(m.text().slice(0,250)))
 page.on('pageerror',e=>console.error(e))
 await page.setContent(fs.readFileSync('src/index.html','utf8').replace(/<link [^>]*>/,'').replace('<script defer src="./app.js"></script>',()=>'<script>'+js.outputFiles[0].text.replaceAll('</script','<\\/script')+'</script>'))
 await page.waitForFunction(()=>window.result,null,{timeout:40000})
 const result=await page.evaluate(()=>window.result)
 if(result!=='pass')throw Error(result)
 console.log('PASS')
}finally{await browser.close()}
