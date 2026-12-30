import {T,mesh,group,pi,cos,sin,clamp,mat,box,soft,ball,cyl,ring,rod,sign,shade,batch,painted} from './engine'
import {beam} from './fx'
import {finish} from './materials'
import {createVehiclePhysics} from './physics'

const black=0x16191f,sole=0xf0ede4,metal=mat(0xc2ced2,{metalness:.9,roughness:.18}),navy=0x192635,red=0xd72520
const hairDark=0x1b1411

// Sculpted athletic human LatheGeometry segments (7.5-heads-tall realistic proportions)
const shape=(pts,segs=16)=>new T.LatheGeometry(pts.map(([x,y])=>new T.Vector2(x,y)),segs)
const torsoMale=shape([[0,-.03],[.155,-.02],[.148,.09],[.142,.22],[.165,.36],[.196,.46],[.192,.53],[.135,.57],[.06,.585],[0,.59]])
const torsoFemale=shape([[0,-.03],[.155,-.02],[.148,.08],[.118,.21],[.148,.36],[.162,.46],[.155,.51],[.11,.55],[.052,.57],[0,.575]])
const thighGeo=shape([[0,-.51],[.066,-.47],[.073,-.41],[.078,-.32],[.092,-.18],[.098,-.05],[.086,.03],[0,.055]])
const shinGeo=shape([[0,-.46],[.046,-.44],[.052,-.36],[.062,-.24],[.076,-.13],[.072,-.04],[.062,.02],[0,.03]])
const upperArmGeo=shape([[0,-.32],[.046,-.29],[.051,-.20],[.058,-.10],[.064,.0],[.052,.04],[0,.05]])
const forearmGeo=shape([[0,-.285],[.036,-.27],[.042,-.20],[.051,-.10],[.047,-.02],[0,.025]])
const sareeDrape=shape([[0,-.94],[.235,-.94],[.212,-.74],[.192,-.48],[.174,-.22],[.162,-.04],[.152,.08],[0,.09]],22)
const headGeo=shape([[0,-.122],[.042,-.116],[.078,-.082],[.095,-.02],[.102,.04],[.098,.09],[.078,.125],[.04,.145],[0,.15]],18)

// Shared PBR materials for skin, cloth, silk, hair and glossy eyes
const wardrobe=new Map()
function worn(color,kind,props){
 const key=kind+color+JSON.stringify(props)
 if(!wardrobe.has(key))wardrobe.set(key,finish(new T.MeshStandardMaterial({color,...props}),kind,{local:true}))
 return wardrobe.get(key)
}
const skinned=c=>worn(c,'skin',{roughness:.44})
const cloth=c=>worn(c,'fabric',{roughness:.84})
const denim=c=>worn(c,'fabric',{roughness:.9})
const silk=c=>worn(c,'fabric',{roughness:.36,metalness:.16})
const tress=c=>worn(c,'hair',{roughness:.38})
const leather=c=>worn(c,'fabric',{roughness:.32,metalness:.18})
const irisMat=new T.MeshStandardMaterial({color:0x1a100c,roughness:.03,metalness:.15,envMapIntensity:1.9})
const scleraMat=new T.MeshStandardMaterial({color:0xf0ece6,roughness:.12,envMapIntensity:1.1})
const browMat=new T.MeshStandardMaterial({color:0x1d1612,roughness:.75})
const lensGlass=new T.MeshPhysicalMaterial({color:0xcbe2ef,transparent:true,opacity:.22,roughness:.02,metalness:.05,clearcoat:1,envMapIntensity:1.8})

// Detailed sculpted face: tapered jawline, nose bridge, glossy eyes, shaped brows, ears, contoured lips
function face(head,skin,{lips=0x8d453a,full=true}={}){
 mesh(head,headGeo,skin,0,0,0,1.02,1.06,1.14)
 // Sculpted nose bridge & tip
 box(head,skin,0,.008,-.114,.020,.056,.028)
 ball(head,skin,0,-.018,-.126,.028,.024,.032)
 // Eyes with realistic catchlight cornea + upper brow ridge
 for(const s of [-1,1]){
  ball(head,scleraMat,.039*s,.024,-.104,.028,.015,.016).castShadow=false
  ball(head,irisMat,.039*s,.024,-.111,.013,.013,.007).castShadow=false
  const brow=box(head,browMat,.041*s,.050,-.108,.042,.008,.013);brow.rotation.z=-s*.08;brow.castShadow=false
  ball(head,skin,.099*s,.010,.006,.028,.056,.032).castShadow=false
 }
 // Upper & lower lips
 ball(head,lips,0,-.056,-.105,.046,.011,.016).castShadow=false
 if(full)ball(head,lips,0,-.066,-.102,.038,.012,.016).castShadow=false
 // Subtle jaw shadow/chin contour
 ball(head,skin,0,-.098,-.072,.064,.044,.06).castShadow=false
}
function bakeBone(g){
 const kids=g.children.filter(c=>!c.isMesh)
 for(const k of kids)g.remove(k)
 batch(g,0,true)
 for(const k of kids)g.add(k)
}
function bakePerson(p){
 bakeBone(p.head);bakeBone(p.torso)
 for(const l of p.limbs){bakeBone(l.arm);bakeBone(l.elbow);bakeBone(l.leg);bakeBone(l.knee)}
 p.pose(0,0)
}

function sneaker(knee,accent=0xffffff){
 soft(knee,sole,0,-.458,-.042,.106,.038,.255)
 soft(knee,accent,0,-.434,-.028,.098,.062,.232)
 box(knee,0x1d232b,0,-.412,-.038,.082,.012,.11)
}

// Jointed tall athletic human rig shared by leaders & students (supports boxing/combat/KO poses!)
function person(parent,{arm:upper,fore,hand,leg:upperLeg,shin:lowerLeg,stride=1,skirt,hipY=1.01,scale=1,shoulderW=.208,zArm=.01}){
 const root=group(parent),body=group(root,0,hipY,0),top=group(body),torso=group(top)
 root.scale.setScalar(scale)
 // Natural tapered neck
 cyl(torso,hand,0,.615,-.006,.056,.11)
 const head=group(torso,0,.748,-.014),limbs=[]
 for(const s of [-1,1]){
  const arm=group(top,s*shoulderW,.475,zArm),elbow=group(arm,0,-.30,0)
  arm.rotation.z=.09*s
  // Rounded deltoid shoulder cap blends arm naturally into torso
  ball(arm,upper,0,-.01,0,.116,.116,.116)
  mesh(arm,upperArmGeo,upper,0,0,0,1,1,1.02)
  mesh(elbow,forearmGeo,fore,0,0,0,1,1,1.02)
  // Articulated hand & thumb
  ball(elbow,hand,0,-.305,-.008,.064,.105,.072)
  ball(elbow,hand,-s*.028,-.288,-.036,.024,.048,.03)
  const leg=group(body,s*.098,0,0),knee=group(leg,0,-.485,0)
  mesh(leg,thighGeo,upperLeg,0,0,0,1.04,1,1.06)
  mesh(knee,shinGeo,lowerLeg,0,0,0,1,1,1.04)
  leg.rotation.z=.022*s
  limbs.push({s,arm,elbow,leg,knee})
 }
 // Combat / vehicle / locomotion pose solver
 function pose(t,speed,mode='',lean=0,act='',actP=0){
  const run=clamp(Math.abs(speed)/4.2,0,1),bike=mode==='Bicycle',cart=mode==='E-cart',swim=mode==='swim'
  const isCar=mode==='Sports Car'||mode==='SUV'||mode==='Sedan'||mode==='Campus Bus'||mode==='Ambulance'
  if(person.pack)person.pack.visible=!swim
  if(skirt)skirt.visible=!(bike||cart||isCar||swim||act==='ko')
  if(act==='ko'){
   body.position.y=.14;body.position.z=0
   body.rotation.x=-pi/2;body.rotation.z=lean*.3
   top.rotation.set(0,0,0)
   for(const {s,arm,elbow,leg,knee} of limbs){
    arm.rotation.set(-.18,0,s*.82);elbow.rotation.x=.32
    leg.rotation.set(.08,0,s*.22);knee.rotation.x=-.12
   }
   return
  }
  const seated=bike||cart||isCar
  const breathe=Math.sin(t*1.2+.5+performance.now()*.0024)*.004
  body.position.y=swim?.025:bike?hipY+.03:cart||isCar?hipY-.12:hipY+.032*run*stride*Math.cos(t*2)+breathe
  body.position.z=0
  body.rotation.x=swim?-1.36:0
  top.rotation.x=bike?-.36:act==='hit'?-.22*Math.sin(actP*pi):-.075*run
  top.rotation.y=.085*run*sin(t)*stride
  body.rotation.z=lean
  // Default locomotion limb angles
  for(const {s,arm,elbow,leg,knee} of limbs){
   const phase=t+(s===1?0:pi),v=sin(phase)*run
   leg.rotation.x=bike?.92+.38*sin(phase):cart||isCar?1.45:swim?v*.24:(.68*v+.09*run)*stride
   knee.rotation.x=bike?-1.12-.58*sin(phase+.6):cart||isCar?-1.28:swim?-.2:(-.08-run*.82*Math.max(0,cos(phase)))*stride
   arm.rotation.x=swim?t+(s===1?0:pi):bike?.98:cart||isCar?1.1:-v*.52-.06
   elbow.rotation.x=swim?.24:seated?.52:.22+run*.42
   arm.rotation.z=.09*s
   leg.rotation.z=.022*s
  }
  // GTA-style snappy melee / boxing animations
  if(act==='jab'||act==='cross'||act==='hook'){
   const snap=Math.sin(clamp(actP,0,1)*pi)
   const lead=act==='cross'?1:-1
   const isHook=act==='hook'
   top.rotation.y=lead*(isHook?.58:.42)*snap
   top.rotation.x=-.14*snap
   for(const {s,arm,elbow} of limbs){
    if(s===lead){
     arm.rotation.x=1.52*snap+.42*(1-snap)
     arm.rotation.z=isHook?s*(.48*snap):.04*s
     elbow.rotation.x=isHook?.65*snap:.08*snap+1.2*(1-snap)
    }else{
     arm.rotation.x=1.08;arm.rotation.z=-s*.22;elbow.rotation.x=1.65
    }
   }
  }else if(act==='kick'){
   const snap=Math.sin(clamp(actP,0,1)*pi)
   top.rotation.x=-.24*snap
   top.rotation.y=-.28*snap
   limbs[1].leg.rotation.x=1.42*snap;limbs[1].knee.rotation.x=-.18*snap
   limbs[0].leg.rotation.x=-.18*snap
   for(const {s,arm,elbow} of limbs){arm.rotation.x=.82;arm.rotation.z=s*.25;elbow.rotation.x=1.45}
  }else if(act==='block'||mode==='block'){
   top.rotation.x=-.08
   for(const {s,arm,elbow} of limbs){arm.rotation.x=1.22;arm.rotation.z=-s*.26;elbow.rotation.x=1.82}
  }else if(act==='hit'){
   const snap=Math.sin(clamp(actP,0,1)*pi)
   for(const {s,arm,elbow} of limbs){arm.rotation.x=.42*snap;arm.rotation.z=s*(.38*snap+.12);elbow.rotation.x=.85}
  }else if(mode==='fight'){
   // Classic bouncing boxing stance facing opponent
   const bob=Math.sin(t*3.6)*.03
   body.position.y-=Math.abs(bob)*.6
   top.rotation.y=.18;top.rotation.x=-.08
   limbs[0].arm.rotation.x=1.02+bob;limbs[0].arm.rotation.z=-.18;limbs[0].elbow.rotation.x=1.52
   limbs[1].arm.rotation.x=1.18-bob;limbs[1].arm.rotation.z=.22;limbs[1].elbow.rotation.x=1.72
   limbs[0].leg.rotation.x=.22;limbs[1].leg.rotation.x=-.24
  }
 }
 return {root,body,torso,head,limbs,pose}
}

const skinTones=[0xbd7954,0xa56140,0xca8b66,0x935337,0xb26d4b,0xd09672]
const pantColors=[0x23334c,0x2a2d34,0x49443a,0x1d2d45,0x353b42,0x28364e]
const packColors=[0x1c2530,0x3a2e25,0x203540,0x512624,0x252d26]

// Realistic, varied LPU college students (~1.76-1.85 m tall with authentic outfits, bags & hair!)
export function student(parent,color=0xef5f0c,variant=Math.floor(Math.random()*6)){
 const v=variant%6
 const isFemale=v===5
 const skin=skinned(skinTones[v])
 const topCol=color
 const shirt=cloth(topCol)
 const pants=denim(pantColors[v])
 const hairC=tress(v===3?0x261a14:hairDark)
 const p=person(parent,{
  arm:v===2?skin:shirt,fore:v===2?skin:shirt,hand:skin,
  leg:pants,shin:pants,hipY:isFemale?.99:1.02,scale:isFemale?1.02:1.06+((v%3)*.015),
  shoulderW:isFemale?.178:.202,
 })
 const {torso,head}=p
 mesh(torso,isFemale?torsoFemale:torsoMale,shirt,0,0,0,1,1,.74)
 if(v===0||v===3){
  // Hoodie + kangaroo pocket + drawstrings + rounded hood + 3D backpack + ID lanyard
  soft(torso,shirt,0,.55,.065,.22,.11,.13)
  soft(torso,worn(new T.Color(topCol).multiplyScalar(.82).getHex(),'fabric',{roughness:.88}),0,.13,-.125,.24,.15,.035)
  for(const s of [-1,1])rod(torso,0xf4f0e8,[s*.042,.52,-.118],[s*.046,.39,-.122],.006)
  // Backpack with straps & LPU badge
  const bag=cloth(packColors[v%packColors.length])
  soft(torso,bag,0,.28,.168,.29,.37,.16)
  soft(torso,worn(0x28323e,'fabric',{roughness:.85}),0,.18,.245,.22,.16,.04)
  for(const s of [-1,1])box(torso,bag,s*.105,.31,-.01,.036,.36,.24)
  sign(torso,'LPU',0,.34,.252,.11,.055,'#f27416','#ffffff')
 }else if(v===1||v===4){
  // Open varsity / denim jacket over clean tee + ID lanyard
  const tee=cloth(0xedeae2)
  box(torso,tee,0,.28,-.116,.13,.50,.028)
  rod(torso,0xf26f16,[-.065,.54,-.09],[0,.24,-.128],.006)
  rod(torso,0xf26f16,[.065,.54,-.09],[0,.24,-.128],.006)
  box(torso,0xfaf8f2,0,.22,-.132,.05,.072,.008)
  // Sleek messenger bag strap
  box(torso,0x2b241f,0,.32,-.122,.028,.54,.012).rotation.z=.58
  soft(torso,leather(0x3a2e26),.20,.02,.04,.075,.21,.22)
 }else if(v===2){
  // Collared polo / casual shirt + lanyard + wristband
  cyl(torso,shirt,0,.55,0,.085,.046)
  rod(torso,0xf26f16,[-.06,.54,-.08],[0,.24,-.124],.006)
  rod(torso,0xf26f16,[.06,.54,-.08],[0,.24,-.124],.006)
  box(torso,0xefede6,0,.21,-.128,.048,.068,.007)
 }else{
  // Female student kurti + flowing casual dupatta scarf + crossbody tote
  mesh(torso,shape([[0,-.34],[.195,-.34],[.175,-.16],[.152,-.02],[0,0]]),shirt,0,0,0,1,1,.78)
  const scarf=cloth(0xf4ebe0)
  box(torso,scarf,-.075,.24,-.112,.085,.54,.018).rotation.z=.32
  box(torso,scarf,.095,.22,.108,.11,.50,.018).rotation.z=-.18
 }
 face(head,skin,{lips:isFemale?0x9f3f48:0x874439,full:isFemale})
 // Varied natural hairstyles (zero helmet spheres!)
 ball(head,hairC,0,.072,.015,.226,.182,.252)
 if(isFemale){
  ball(head,hairC,0,-.02,.085,.21,.24,.15)
  ball(head,hairC,0,-.12,.14,.10,.26,.09)
  ball(head,0xf26f16,0,.01,.13,.04,.03,.03)
 }else if(v%2===0){
  // Textured swept quiff / side part
  ball(head,hairC,.018,.125,-.038,.182,.084,.162).rotation.z=-.14
 }else{
  // Clean crop with slight volume
  ball(head,hairC,0,.118,-.02,.202,.072,.186)
 }
 for(const {knee} of p.limbs)sneaker(knee,v%2?0x22262e:0xf2f0eb)
 bakePerson(p)
 return p
}

// Tall, dignified university leaders (NO boxy Lego look!)
// Original playable students. A shaped jacket, ribbed trim, sling bag and
// campus patches follow the same skeleton as the vehicle and activity poses.
const varsity=shape([[0,-.045],[.164,-.04],[.173,.015],[.16,.18],[.184,.34],[.212,.445],[.207,.505],[.16,.55],[.084,.58],[0,.58]],28)
const jacketSleeve=shape([[0,-.31],[.064,-.306],[.074,-.26],[.072,-.20],[.083,-.095],[.079,-.012],[.057,.04],[0,.055]])
const bagShell=shape([[0,-.12],[.145,-.116],[.166,-.083],[.169,.05],[.14,.109],[.076,.128],[0,.13]],24)
function campusRunner(parent,color,female){
 const skin=skinned(female?0xbc7654:0xb77851),jacket=cloth(color)
 const trim=cloth(0x142333),cream=cloth(0xffedcc),gold=cloth(0xf79835)
 const pants=denim(female?0x29324b:0x2a3844),hair=tress(0x281c1b)
 const p=person(parent,{arm:cream,fore:cream,hand:skin,leg:pants,shin:pants,
  shoulderW:.208,hipY:.974,scale:female?.956:1.015})
 const {torso,head}=p
 mesh(torso,varsity,jacket,0,0,0,1,1,.72)
 for(const [y,r,h] of [[.575,.095,.057],[-.019,.169,.062]]){
  cyl(torso,trim,0,y,0,r,h).scale.z*=.74
  cyl(torso,cream,0,y+.005,0,r+.002,.009).scale.z*=.74
 }
 for(const {s,knee,arm,elbow} of p.limbs){
  mesh(arm,jacketSleeve,cream,0,0,0)
  for(const y of [-.135,-.162])cyl(arm,jacket,0,y,0,.082,.016)
  cyl(elbow,trim,0,-.25,0,.049,.046)
  cyl(elbow,gold,0,-.25,0,.05,.007)
  rod(torso,trim,[s*.06,.075,-.115],[s*.129,.18,-.075],.009)
  sneaker(knee,trim)
  soft(knee,jacket,0,-.412,.025,.11,.032,.13)
  for(let i=0;i<3;i++)rod(knee,cream,[-.035,-.403,-.064-i*.022],[.035,-.403,-.064-i*.022],.004)
 }
 rod(torso,cream,[0,.01,-.13],[0,.48,-.155],.006)
 for(let i=0;i<5;i++)ball(torso,gold,.012,.075+i*.092,-.135-i*.005,.012)
 // Raised contrasting chevrons and a curved cross-body strap.
 for(const s of [-1,1])rod(torso,cream,[s*.145,.473,.109],[0,.39,.15],.013)
 const webbing=new T.CatmullRomCurve3([new T.Vector3(.15,.51,-.09),new T.Vector3(.148,.55,0),new T.Vector3(.115,.47,.132),new T.Vector3(-.105,.16,.145),new T.Vector3(-.16,.09,.05)])
 mesh(torso,new T.TubeGeometry(webbing,12,.021,6,false),trim,0,0,0)
 mesh(torso,bagShell,trim,-.015,.26,.167,1,.84,.39).rotation.z=-.29
 rod(torso,gold,[-.146,.321,.219],[.102,.247,.219],.006)
 soft(torso,cream,.044,.214,.224,.064,.024,.006)
 sign(torso,'LPU',-.094,.397,-.146,.091,.042,'#152838','#ffdc91',pi)
 face(head,skin,{lips:female?0x9c4947:0x814332})
 ball(head,hair,0,.078,.028,.233,.184,.242)
 ball(head,hair,0,.008,.088,.204,.202,.105)
 for(let i=-3;i<=3;i++){
  const x=i*.028
  ball(head,hair,x,.134-.003*i*i,-.047,.069,.095,.153).rotation.z=-.32
 }
 if(female){
  ball(head,hair,0,.074,.14,.124,.132,.12)
  ball(head,gold,0,.016,.16,.074,.046,.067)
  for(let i=0;i<5;i++)ball(head,hair,.012*sin(i*1.5),-.026-i*.048,.17,.085-i*.005,.106,.081)
  for(const s of [-1,1])ring(head,gold,s*.106,-.03,.002,.021,.004).rotation.y=pi/2
 }else{
  for(const s of [-1,1]){
   ball(head,trim,s*.109,.017,0,.046,.101,.092)
   ball(head,gold,s*.13,.017,0,.009,.058,.056)
  }
  ring(head,trim,0,.061,0,.121,.012)
 }
 bakePerson(p)
 const pose=p.pose
 p.pose=(phase,speed,mode,lean,action,progress)=>{
  pose(phase,speed,mode,lean,action,progress)
  p.body.position.x=0;p.body.rotation.y=0;torso.rotation.y=0;head.rotation.set(0,0,0)
  if(mode||action)return
  const move=clamp(Math.abs(speed)/3.4,0,1),sprint=clamp((Math.abs(speed)-3.4)/3.4,0,1)
  const sway=sin(phase)*move
  p.body.position.x=.023*sway
  p.body.position.y=.963+move*(.034*cos(phase*2)-.041)+sprint*.036
  p.body.rotation.y=-.105*sway
  torso.rotation.y=.115*sway
  head.rotation.y=-.085*sway
  head.rotation.x=.055*move
  for(const {s,leg,knee,arm,elbow} of p.limbs){
   const stride=phase+(s===1?0:pi)
   const swing=Math.max(0,cos(stride))
   const bend=.10+move*(.18+(.71+.53*sprint)*swing*swing)
   knee.rotation.x=-bend
   leg.rotation.x=.5*bend+sin(stride)*move*(.51+.2*sprint)
   arm.rotation.x=-.15-sin(stride)*move*(.42+.24*sprint)
   elbow.rotation.x=.29+.42*move+.6*sprint
  }
 }
 return p
}

export const leaders={
 arjun:{name:'Arjun Sethi',short:'Arjun',role:'Motorsport Club',look:0x136369},
 meera:{name:'Meera Kaur',short:'Meera',role:'Photography Club',look:0xa72e47},
 ashok:{name:'Dr. Ashok Kumar Mittal',short:'Ashok Mittal',role:'Chancellor',look:0xaab7c9},
 rashmi:{name:'Dr. Rashmi Mittal',short:'Rashmi Mittal',role:'Pro-Chancellor',look:0x8c1c2a},
}
export function leader(parent,who,color=leaders[who].look){
 if(who==='arjun'||who==='meera')return campusRunner(parent,color,who==='meera')
 return who==='rashmi'?rashmi(parent,color):ashok(parent,color)
}

// Tall stately Chancellor (~1.94 m tall!) in tailored slim bandhgala Nehru jacket
function ashok(parent,color){
 const skin=skinned(0xb1704d),kurta=silk(0x1f3580),jacket=cloth(color)
 const trim=cloth(new T.Color(color).multiplyScalar(.72).getHex()),trousers=cloth(0x1f2432)
 const mane=tress(hairDark),grey=tress(0x6d6763)
 const p=person(parent,{arm:kurta,fore:kurta,hand:skin,leg:trousers,shin:trousers,hipY:1.05,scale:1.12,shoulderW:.205})
 const {torso,head}=p
 // Sculpted tailored Nehru jacket over crisp kurta hem
 mesh(torso,torsoMale,jacket,0,0,0,1.02,1.01,.75)
 mesh(torso,shape([[0,-.14],[.168,-.14],[.16,-.01],[0,.01]]),kurta,0,0,0,1,1,.74)
 // Crisp Mandarin bandhgala collar
 cyl(torso,jacket,0,.575,0,.076,.056)
 cyl(torso,kurta,0,.598,0,.065,.036)
 // Placket seam, aligned pearl buttons & chest pocket square
 box(torso,trim,0,.29,-.134,.009,.50,.005)
 for(const y of [.49,.39,.29,.19])ball(torso,0xf4f1e8,0,y,-.139,.020,.020,.010)
 box(torso,0xf7f5ef,.092,.41,-.128,.062,.024,.008)
 box(torso,trim,.092,.398,-.127,.074,.010,.006)
 for(const s of [-1,1])box(torso,trim,.096*s,.15,-.128,.082,.008,.006)
 face(head,skin)
 // Refined mustache & silvered temples
 for(const s of [-1,1]){
  ball(head,mane,.019*s,-.038,-.114,.044,.016,.018).rotation.z=-.22*s
  ball(head,grey,.096*s,.048,.012,.026,.068,.066)
  box(head,mane,.098*s,.010,-.016,.012,.056,.024)
 }
 // Distinguished swept-back hair
 ball(head,mane,0,.076,.014,.228,.178,.256)
 ball(head,mane,.010,.135,-.028,.196,.082,.192).rotation.z=-.10
 // Thin rimless spectacles
 for(const s of [-1,1]){
  box(head,lensGlass,.041*s,.024,-.126,.054,.032,.003)
  rod(head,metal,[.014*s,.040,-.127],[.069*s,.040,-.125],.0018)
  rod(head,metal,[.069*s,.040,-.125],[.101*s,.022,-.005],.0018)
 }
 rod(head,metal,[-.014,.034,-.128],[.014,.034,-.128],.0018)
 // Polished dark leather oxford shoes
 for(const {knee} of p.limbs){
  soft(knee,leather(0x281811),0,-.44,-.044,.106,.056,.252)
  soft(knee,black,0,-.465,-.044,.110,.022,.262)
 }
 bakePerson(p)
 return p
}

// Tall graceful Pro-Chancellor (~1.84 m tall!) in contoured flowing silk saree (NO floating red box!)
function rashmi(parent,color){
 const skin=skinned(0xbd7d5a),saree=silk(color),fold=silk(new T.Color(color).multiplyScalar(.62).getHex())
 const blouse=silk(0x527332),gold=worn(0xcba348,'fabric',{roughness:.30,metalness:.78}),mane=tress(hairDark)
 let skirt
 const hooks={arm:skin,fore:skin,hand:skin,leg:saree,shin:saree,stride:.55,hipY:1.01,scale:1.07,shoulderW:.176,get skirt(){return skirt}}
 const p=person(parent,hooks)
 const {torso,head,body}=p
 // Sculpted fitted green silk blouse
 mesh(torso,torsoFemale,blouse,0,0,0,1,1,.74)
 // Contoured diagonal saree pallu wrapping smoothly close over chest & left shoulder
 // Fitted chest sash hugging torso cleanly (zero floating gap)
 box(torso,saree,-.006,.27,-.116,.145,.56,.022).rotation.z=.54
 for(const s of [-1,1])box(torso,gold,-.006+s*.064,.27+s*.042,-.124,.014,.56,.006).rotation.z=.54
 soft(torso,saree,-.125,.495,-.006,.11,.068,.215)
 // Flowing draped back tail hugging shoulder curve
 box(torso,saree,-.112,.22,.108,.165,.54,.018).rotation.x=.06
 box(torso,gold,-.112,-.04,.114,.168,.034,.022)
 // Layered emerald bead necklace with delicate silver pendant
 for(const s of [-1,1])for(let i=0;i<8;i++)ball(torso,0x276b50,s*.068*(1-i/9)**.6,.535-i*.019,-.096-.024*Math.min(1,i/4),.016,.016,.016)
 cyl(torso,metal,0,.355,-.134,.032,.009).rotation.x=pi/2
 face(head,skin,{lips:0x9f3b43})
 // Bindi & soft layered voluminous wavy hair
 ball(head,0x9c1a24,0,.066,-.112,.015,.015,.007)
 ball(head,mane,0,.076,.016,.232,.186,.256)
 ball(head,mane,0,-.065,.074,.245,.34,.145)
 for(const s of [-1,1]){
  ball(head,mane,.058*s,.120,-.055,.102,.058,.082).rotation.z=-.48*s
  ball(head,mane,.108*s,-.040,.004,.052,.22,.105)
  ball(head,mane,.120*s,-.175,.025,.062,.16,.095)
  ball(head,gold,.102*s,-.020,-.002,.018,.026,.018)
 }
 // Pleated flared silk saree skirt with vertical pleat folds & gold zari hem
 skirt=group(body)
 mesh(skirt,sareeDrape,saree,0,.04,0,1.02,1,.84)
 for(let k=-2;k<=2;k++)rod(skirt,fold,[k*.024,.02,-.124],[k*.038,-.88,-.182],.005)
 const hem=ring(skirt,gold,0,-.875,0,.232,.012);hem.rotation.x=pi/2;hem.scale.y*=.84
 batch(skirt)
 // Fitted blouse sleeves, gold bangles & sandals
 for(const {arm,elbow,knee} of p.limbs){
  cyl(arm,blouse,0,-.052,0,.068,.15)
  ring(elbow,gold,0,-.245,0,.048,.006).rotation.x=pi/2
  soft(knee,skin,0,-.435,-.034,.082,.048,.19)
  soft(knee,leather(0x6b4024),0,-.462,-.040,.095,.024,.215)
 }
 bakePerson(p)
 return p
}

export function nameTag(who){
 const {short,role}=leaders[who]
 const map=painted(512,136,g=>{
  g.fillStyle='rgba(13,24,32,.84)';g.beginPath();g.roundRect(4,4,504,128,30);g.fill()
  g.textAlign='center';g.textBaseline='middle'
  g.fillStyle='#fff';g.font='bold 48px Arial';g.fillText(short,256,48)
  g.fillStyle='#ffb35c';g.font='bold 32px Arial';g.fillText(role,256,100)
 })
 const tag=new T.Sprite(new T.SpriteMaterial({map,depthWrite:false}))
 tag.scale.set(1.12,.30,1);tag.position.y=2.36
 return tag
}

// High-speed arcade-sim vehicle specs (v in m/s; 1 m/s = 3.6 km/h) with 6-speed gearbox & torque curve data.
// Keep rides[0..2] intact for check.mjs (E-cart, Bicycle, Ambulance).
export const specs={
 'E-cart':     {r:.25, base:1.93,track:1.34,acc:5.2, brake:9.2, v:19.5,hit:1.14,gears:[2.4,1.5],final:3.8,idle:600,redline:5200,upshift:4700,downshift:1800,peak:3200,drag:.0018,note:'Electric shuttle · 70 km/h'},
 'Bicycle':    {r:.35, base:1.15,track:0,   acc:5.8, brake:8.5, v:14.5,hit:.58, gears:[3.2,2.1,1.5,1.15],final:1.8,idle:500,redline:3200,upshift:2800,downshift:1100,peak:1900,drag:.0026,note:'Pedal power · 52 km/h'},
 'Ambulance':  {r:.375,base:2.96,track:1.81,acc:7.8, brake:9.6, v:41.7,hit:1.51,gears:[3.5,2.2,1.55,1.18,.95,.80],final:3.9,idle:800,redline:6000,upshift:5400,downshift:2300,peak:3800,drag:.0018,note:'Emergency van · 150 km/h'},
 'Sports Car': {r:.35, base:2.72,track:1.82,acc:11.2,brake:12.4,v:54.5,hit:1.32,gears:[3.65,2.30,1.62,1.22,.96,.78],final:3.65,idle:950,redline:8200,upshift:7600,downshift:3200,peak:5800,drag:.0013,note:'Verto GT Coupe · 196 km/h'},
 'SUV':        {r:.42, base:2.88,track:1.92,acc:8.2, brake:9.5, v:44.5,hit:1.45,gears:[3.8,2.35,1.65,1.22,.98,.82],final:3.95,idle:850,redline:6600,upshift:6000,downshift:2600,peak:4400,drag:.0019,note:'GT-X Off-Roader · 160 km/h'},
 'Sedan':      {r:.34, base:2.76,track:1.78,acc:8.8, brake:10.6,v:47.2,hit:1.32,gears:[3.55,2.22,1.54,1.16,.92,.76],final:3.72,idle:850,redline:7000,upshift:6400,downshift:2800,peak:4900,drag:.0015,note:'Apex Executive · 170 km/h'},
 'Campus Bus': {r:.49, base:5.4, track:2.24,acc:5.6, brake:7.2, v:34.7,hit:2.0, gears:[4.1,2.55,1.75,1.28,.96,.78],final:4.3,idle:700,redline:4400,upshift:3900,downshift:1700,peak:2600,drag:.0022,note:'LPU Express · 125 km/h'},
}

// Smooth bell-curve engine torque multiplier (0.78 base -> 1.0 peak -> 0.80 near redline, 0 past cut)
export function torqueAt(s,rpm){
 if(rpm>=s.redline)return 0
 const norm=rpm<=s.peak?(rpm-s.idle)/Math.max(1,s.peak-s.idle):(s.redline-rpm)/Math.max(1,s.redline-s.peak)
 return .74+.32*Math.sin(clamp(norm,0,1)*pi*.5)
}

let paint,orange,rubber,tireGloss,chromeRim,alloyDark,crimson,pearl,midnight,busYellow,carbon
function finishes(){
 if(paint)return
 const speckle=(base,range,dots)=>{
  const t=painted(256,256,(g,w,h)=>{
   g.fillStyle='rgb('+base+','+base+','+base+')';g.fillRect(0,0,w,h)
   for(let i=0;i<dots;i++){const v=base+Math.floor((Math.random()-.5)*range);g.fillStyle='rgba('+v+','+v+','+v+',.7)';g.fillRect(Math.random()*w,Math.random()*h,1+Math.random()*3,1+Math.random()*3)}
  })
  t.colorSpace=T.NoColorSpace;return t
 }
 const gloss=speckle(120,160,1600)
 const coat=(color,metalness=.42,roughness=.32)=>new T.MeshPhysicalMaterial({color,metalness,roughness,roughnessMap:gloss,clearcoat:1,clearcoatRoughness:.03,envMapIntensity:2.35})
 paint=finish(coat(0xf4f4ea,.36,.30),'carpaint',{local:true})
 orange=finish(coat(0xff6d0c,.38,.28),'carpaint',{local:true})
 crimson=finish(coat(0xd01822,.58,.20),'carpaint',{local:true})
 pearl=finish(coat(0xedeff2,.30,.24),'carpaint',{local:true})
 midnight=finish(coat(0x162d52,.64,.20),'carpaint',{local:true})
 busYellow=finish(coat(0xeab018,.26,.30),'carpaint',{local:true})
 carbon=new T.MeshPhysicalMaterial({color:0x17191d,roughness:.28,metalness:.48,clearcoat:.9,clearcoatRoughness:.08,envMapIntensity:1.7})
 finish(metal,'metal',{local:true})
 rubber=new T.MeshStandardMaterial({color:0x121315,metalness:0,roughness:.92,roughnessMap:speckle(225,45,900),envMapIntensity:.22})
 // Freshly dressed GTA-6 showroom tire sidewall sheen + machined chrome lip + gunmetal barrel
 tireGloss=new T.MeshPhysicalMaterial({color:0x17191d,metalness:.14,roughness:.22,clearcoat:.88,clearcoatRoughness:.12,envMapIntensity:2.0})
 chromeRim=new T.MeshStandardMaterial({color:0xe8edf2,metalness:.96,roughness:.07,envMapIntensity:2.6})
 alloyDark=new T.MeshStandardMaterial({color:0x232830,metalness:.88,roughness:.22,side:T.DoubleSide,envMapIntensity:2.1})
}

// Extrude a sculpted side-profile silhouette in (sx=-worldZ, y) with REAL circular wheel-arch cutouts!
// Because rotateY(pi/2) sends (sx,y,z) -> (z,y,-sx), positive sx is the vehicle nose (-Z).
function sculptProfile(upperPts,baseHalf,wheelR,bottomY,rearZ,frontZ,width,bevel=.045,archExtra=.068){
 const archR=wheelR+archExtra
 const rearArch=-baseHalf,frontArch=baseHalf
 const sh=new T.Shape()
 sh.moveTo(-rearZ,bottomY)
 // Bottom sill with clean semicircular rear & front wheel-arch cutouts
 sh.lineTo(rearArch-archR,bottomY)
 if(bottomY<wheelR)sh.lineTo(rearArch-archR,wheelR)
 sh.absarc(rearArch,wheelR,archR,pi,0,true)
 sh.lineTo(rearArch+archR,bottomY)
 sh.lineTo(frontArch-archR,bottomY)
 if(bottomY<wheelR)sh.lineTo(frontArch-archR,wheelR)
 sh.absarc(frontArch,wheelR,archR,pi,0,true)
 sh.lineTo(frontArch+archR,bottomY)
 sh.lineTo(frontZ,bottomY)
 // Upper body line going front-to-rear
 for(const [sx,sy] of upperPts)sh.lineTo(sx,sy)
 sh.closePath()
 const depth=Math.max(.1,width-bevel*2)
 const geo=new T.ExtrudeGeometry(sh,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel*.62,bevelSegments:3,curveSegments:18})
 geo.translate(0,0,-depth/2)
 geo.rotateY(pi/2)
 geo.computeVertexNormals()
 return geo
}
// Extrude a tapered glass canopy / greenhouse silhouette (nose on +sx -> -Z)
function sculptCanopy(pts,width,bevel=.03){
 const sh=new T.Shape()
 pts.forEach(([sx,sy],i)=>i?sh.lineTo(sx,sy):sh.moveTo(sx,sy))
 sh.closePath()
 const depth=Math.max(.1,width-bevel*2)
 const geo=new T.ExtrudeGeometry(sh,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel*.55,bevelSegments:2})
 geo.translate(0,0,-depth/2)
 geo.rotateY(pi/2)
 geo.computeVertexNormals()
 return geo
}
// Add dark inner wheel-well backing + crisp flared fender lip molding framing each open arch
function addWheelWells(body,baseHalf,wheelR,bodyW,lipMat,archExtra=.068){
 const archR=wheelR+archExtra
 const backingGeo=new T.CylinderGeometry(archR-.01,archR-.01,bodyW*.74,20)
 const lipGeo=new T.TorusGeometry(archR+.012,.034,8,24,pi)
 for(const cz of [-baseHalf,baseHalf]){
  const backing=new T.Mesh(backingGeo,rubber)
  backing.position.set(0,wheelR,cz);backing.rotation.z=pi/2;backing.castShadow=false;body.add(backing)
  for(const j of [-1,1]){
   const lip=new T.Mesh(lipGeo,lipMat)
   lip.position.set(j*(bodyW*.5+.008),wheelR,cz);lip.rotation.y=pi/2;body.add(lip)
  }
 }
}

export function vehicle(parent,name,x,z,angle){
 finishes()
 const root=group(parent,x,.055,z,angle),wheels=[],body=group(root),s=specs[name],bike=!s.track
 const {r,base,track}=s
 const lens=new T.MeshStandardMaterial({color:0xf8f6ef,emissive:0xfff4d6,emissiveIntensity:.85,roughness:.06,metalness:.35})
 const tail=new T.MeshStandardMaterial({color:0xa8130e,emissive:0xff1c0c,emissiveIntensity:.75,roughness:.10,metalness:.35})
 const rotorMat=new T.MeshStandardMaterial({color:0x60666e,metalness:.92,roughness:.24,emissive:0xff3c06,emissiveIntensity:0})
 const caliperColor=name==='Sports Car'?0xe01c16:name==='Sedan'||name==='SUV'?0xd9961e:0x363d47
 const caliperMat=new T.MeshStandardMaterial({color:caliperColor,roughness:.30,metalness:.48})
 const win=new T.MeshPhysicalMaterial({color:0x0e202c,roughness:.025,metalness:.12,clearcoat:1,clearcoatRoughness:.015,envMapIntensity:2.35})
 shade(root,0,.024,0,bike?1.32:track*2,base*2.12)
 if(!bike)shade(root,0,.025,0,track*1.5,base*1.55)
 for(let i of [-1,1])for(let j of bike?[0]:[-1,1])shade(root,track*j/2,.026,base*i/2,bike?.34:r*1.85,r*2.4)
 // Showroom-grade smooth glossy tires + concave multi-spoke machined alloy rims + visible brake hardware
 const tireW=bike?.064:name==='Sports Car'?.27:name==='SUV'?.28:name==='Campus Bus'?.30:.24
 const spokeCount=bike?12:name==='Sports Car'?10:name==='Sedan'?7:name==='SUV'?6:name==='Ambulance'?8:5
 const rimMat=name==='Sports Car'?alloyDark:name==='Sedan'||name==='SUV'?chromeRim:metal
 const accentMat=name==='Sports Car'?crimson:name==='Sedan'||name==='SUV'?orange:metal
 for(let i of [-1,1])for(let j of bike?[0]:[-1,1]){
  const pivot=group(root,track*j/2,r,base*i/2),wheel=group(pivot,0,0,0,pi/2)
  if(bike){
   const t=.032
   mesh(wheel,new T.TorusGeometry(r-t,t,10,28),rubber,0,0,0)
   mesh(wheel,new T.TorusGeometry(r-1.9*t,t*.28,8,28),chromeRim,0,0,0)
   cyl(wheel,metal,0,0,0,r*.18,t*2.2).rotation.x=pi/2
   for(let k=0;k<spokeCount;k++)box(wheel,chromeRim,0,0,0,.008,1.76*(r-t),.008).rotation.z=k*pi/spokeCount
  }else{
   // Smooth high-segment round rubber tire (ZERO spiky cog blocks!)
   const tRad=r*.235,torR=r-tRad
   const tireGeo=new T.TorusGeometry(torR,tRad,16,36)
   const tire=mesh(wheel,tireGeo,rubber,0,0,0);tire.scale.z=tireW/(tRad*2)
   // Glossy dressed sidewall ring on outer tire face catches crisp sunset sheen
   const swGeo=new T.TorusGeometry(r*.79,r*.052,8,36)
   const sw=mesh(wheel,swGeo,tireGloss,0,0,j*tireW*.43);sw.castShadow=false
   // Bright machined chrome outer rim lip + recessed dark inner alloy barrel (behind spokes!)
   const lipGeo=new T.TorusGeometry(r*.59,r*.034,10,36)
   const lip=mesh(wheel,lipGeo,chromeRim,0,0,j*tireW*.44);lip.castShadow=false
   const barrel=cyl(wheel,alloyDark,0,0,-j*tireW*.06,r*.57,tireW*.62);barrel.rotation.x=pi/2;barrel.castShadow=false
   // Concave sculpted multi-spoke alloy blades clearly visible on the outer wheel face!
   for(let k=0;k<spokeCount;k++){
    const ang=k*(pi*2/spokeCount)
    const spG=group(wheel,0,0,0);spG.rotation.z=ang
    const spoke=box(spG,name==='Sports Car'?metal:chromeRim,0,r*.30,j*tireW*.37,name==='Sports Car'?.038:.054,r*.54,.034)
    spoke.rotation.x=j*.14;spoke.castShadow=false
    if(name==='Sports Car'||name==='Sedan'){
     const face=box(spG,chromeRim,0,r*.30,j*tireW*.405,name==='Sports Car'?.020:.028,r*.52,.014)
     face.rotation.x=j*.14;face.castShadow=false
    }
   }
   // Center hub cap + metallic brand accent ring
   cyl(wheel,alloyDark,0,0,j*tireW*.38,r*.18,.08).rotation.x=pi/2
   mesh(wheel,new T.TorusGeometry(r*.125,.018,8,20),accentMat,0,0,j*tireW*.435).castShadow=false
   // Visible slotted steel brake rotor (glows cherry-red under hard braking) + fixed caliper
   cyl(wheel,rotorMat,0,0,j*tireW*.20,r*.48,.055).rotation.x=pi/2
   const cal=box(pivot,caliperMat,j*(tireW*.24),r*.06,i*-.28*r,.075,r*.28,r*.22);cal.castShadow=false
  }
  batch(wheel);wheels.push({wheel,pivot,front:i<0})
 }
 let pedals
 const beacons=[]
 let beamSpecs=[]
 if(bike){
  const a=[0,.35,.575],b=[0,.35,-.575],c=[0,.33,.04],d=[0,.837,.135],e=[0,.89,-.438]
  for(let [u,v] of [[a,c],[a,d],[c,d],[d,e],[c,e],[e,b]])rod(body,orange,u,v,.028)
  rod(body,black,d,[0,.951,.162],.024);soft(body,black,0,.939,.15,.18,.074,.275)
  soft(body,black,0,1,-.55,.09,.08,.07);ball(body,lens,0,1,-.59,.065,.06,.03)
  soft(body,tail,0,.86,.29,.07,.05,.03)
  rod(body,metal,e,[0,1.079,-.51],.019);rod(body,black,[-.32,1.079,-.51],[.32,1.079,-.51],.022)
  pedals=group(root,0,.33,.04)
  for(let i of [-1,1]){box(pedals,black,i*.083,.095*i,0,.026,.19,.03);box(pedals,black,i*.138,i*.19,0,.124,.035,.081)}
  beamSpecs=[[0,1,-.6]]
 }else if(name==='E-cart'){
  soft(body,black,0,.302,0,1.58,.2,3.19)
  soft(body,paint,0,.55,-1.206,1.61,.54,.87)
  soft(body,orange,0,.6,-1.227,1.63,.232,.89)
  soft(body,paint,0,.57,1.22,1.61,.56,.68)
  for(let k of [.22,1.21]){
   box(body,paint,0,.57,k,1.34,.412,.56)
   soft(body,navy,0,.82,k,1.43,.151,.61)
   soft(body,navy,0,1.071,k+.23,1.41,.495,.127)
  }
  for(let j of [-1,1]){
   rod(body,black,[j*.717,.63,-1.36],[j*.717,2,-.936],.041)
   rod(body,black,[j*.717,.691,1.455],[j*.717,2,1.455],.044)
   soft(body,lens,j*.574,.63,-1.682,.283,.138,.07)
   soft(body,tail,j*.574,.61,1.58,.232,.143,.07)
   rod(body,black,[j*.74,1.2,-1.13],[j*.93,1.28,-1.17],.018)
   soft(body,black,j*.95,1.32,-1.17,.06,.2,.12)
   box(body,black,j*.81,.29,-.18,.2,.07,1.5)
   box(body,orange,j*.78,.39,.19,.034,.081,1.62)
  }
  box(body,mat(0xb0e0e6,{transparent:true,opacity:.27,roughness:.03}),0,1.415,-1.13,1.387,1.21,.026).rotation.x=.307
  soft(body,paint,0,2.03,.2,1.82,.147,3.11)
  soft(body,orange,0,2.01,.2,1.84,.07,3.135)
  rod(body,black,[-.29,.65,-.92],[-.29,1.131,-.523],.038)
  ring(body,black,-.29,1.13,-.52,.19,.023).rotation.x=-.77
  sign(body,'LPU',0,.6,-1.68,.48,.215,null,'#162133',pi)
  sign(body,'CAMPUS  •  01',0,.61,1.58,.78,.16)
  beamSpecs=[[-.57,.63,-1.72],[.57,.63,-1.72]]
 }else if(name==='Ambulance'){
  // Sculpted van cab + beveled medical box with open wheel arches, red livery & strobe bar
  const cabGeo=sculptProfile([[2.50,.56],[2.38,1.12],[2.06,1.34],[1.42,2.14],[-2.46,2.18],[-2.48,.46]],base/2,r,.38,2.48,2.50,2.12,.055,.07)
  mesh(body,cabGeo,paint,0,0,0)
  // Upper medical box bevel crown & recessed dark roof AC pod
  soft(body,paint,0,2.20,.62,2.04,.64,3.62)
  soft(body,pearl,0,2.58,.12,.92,.14,1.02)
  addWheelWells(body,base/2,r,2.12,carbon,.07)
  // Flush sloped front windshield matching the cab profile slope (+0.62 rad tilts top rearward!)
  const wScreen=box(body,win,0,1.76,-1.74,1.88,.94,.08);wScreen.rotation.x=.64
  soft(body,carbon,0,.40,-2.52,2.14,.18,.14);soft(body,carbon,0,.40,2.50,2.14,.18,.14)
  soft(body,carbon,0,.84,-2.48,1.08,.44,.10)
  for(let k=0;k<5;k++)box(body,chromeRim,0,.70+k*.07,-2.53,.96,.018,.014)
  for(let j of [-1,1]){
   box(body,lens,j*.76,.94,-2.49,.40,.22,.08)
   box(body,tail,j*.94,1.32,2.48,.14,.40,.07)
   box(body,carbon,j*1.072,1.34,.02,.010,1.64,.014)
   box(body,metal,j*1.076,1.22,-.18,.014,.032,.18)
   box(body,red,1.074*j,.98,0,.024,.24,4.72)
   box(body,win,j*1.04,1.74,-1.18,.03,.66,1.06)
   soft(body,carbon,j*1.16,1.56,-1.44,.24,.22,.16)
   box(body,red,j*1.06,1.98,.75,.04,.78,.24)
   box(body,red,j*1.06,1.98,.75,.04,.24,.78)
   sign(body,'AMBULANCE',j*1.08,1.36,.84,2.08,.34,null,'#bb2119',j*pi/2)
   box(body,win,.48*j,1.98,2.47,.84,.68,.06)
   box(body,red,.88*j,.98,2.47,.22,.56,.05)
   const m=new T.MeshBasicMaterial({color:j===1?0xff2c1a:0x2087ff})
   beacons.push(m);soft(body,m,.42*j,2.59,-.96,.72,.14,.28)
  }
  sign(body,'AMBULANCE',0,1.36,2.49,1.68,.36,'#be2125')
  sign(body,'LPU  108',0,.64,2.50,.64,.18,'#ffd447','#112134')
  beamSpecs=[[-.76,.94,-2.54],[.76,.94,-2.54]]
 }else if(name==='Sports Car'){
  // GTA-6 showroom Verto GT Coupe: sculpted fastback profile with REAL open wheel arches,
  // carbon splitter/skirts/diffuser, LED blades, continuous tailbar & concave 10-spoke alloys!
  const gtBody=sculptProfile([[2.28,.40],[2.16,.66],[1.72,.78],[.88,.84],[-.66,.88],[-1.88,.84],[-2.26,.72],[-2.26,.34]],base/2,r,.24,2.26,2.28,2.04,.085,.065)
  mesh(body,gtBody,crimson,0,0,0)
  addWheelWells(body,base/2,r,2.04,carbon,.065)
  // Sculpted fastback glass greenhouse + painted roof cap + twin racing stripes
  const canopy=sculptCanopy([[.96,.80],[.28,1.24],[-.76,1.22],[-1.78,.84],[-1.52,.80]],1.60,.035)
  mesh(body,canopy,win,0,0,0)
  const roofCap=sculptCanopy([[.30,1.21],[-.76,1.20],[-.92,1.26],[.38,1.26]],1.46,.02)
  mesh(body,roofCap,crimson,0,0,0)
  // Painted A-pillars framing the sloped windshield cleanly
  for(const j of [-1,1]){
   rod(body,crimson,[j*.76,.82,-.94],[j*.70,1.23,-.28],.038)
   rod(body,crimson,[j*.74,.84,.96],[j*.68,1.22,.72],.042)
  }
  // Pearl GT racing stripe lying flush on the sloped hood section (-1.70..-0.90) & roof
  box(body,pearl,0,.870,-1.30,.14,.016,.78).rotation.x=-.071
  box(body,pearl,0,1.275,.22,.14,.018,1.16)
  // Front nose intake recess so lower fascia reads sporty & sculpted
  box(body,carbon,0,.43,-2.33,1.32,.18,.06)
  // Gloss carbon front splitter, aggressive side skirts & rear finned diffuser
  soft(body,carbon,0,.22,-2.22,1.98,.08,.36)
  soft(body,carbon,0,.32,-2.27,1.42,.18,.12)
  soft(body,carbon,0,.26,2.24,1.96,.18,.22)
  for(const x of [-.32,-.10,.10,.32])box(body,carbon,x,.25,2.30,.028,.16,.18)
  // Swan-neck carbon GT wing
  const wing=box(body,carbon,0,1.24,2.04,1.94,.055,.36);wing.rotation.x=-.11
  for(const j of [-1,1]){
   box(body,carbon,j*.56,1.02,1.94,.045,.46,.16)
   box(body,carbon,j*.96,1.25,2.04,.025,.18,.40)
   box(body,carbon,j*1.03,.28,0,.09,.12,base-r*2.25)
   // Sharp angular LED headlight blades & DRL signature
   box(body,lens,j*.72,.64,-2.16,.44,.075,.20)
   box(body,lens,j*.72,.58,-2.21,.34,.025,.08)
   // Dual titanium exhaust tips
   cyl(body,chromeRim,j*.56,.28,2.34,.062,.16).rotation.x=pi/2
   cyl(body,carbon,j*.56,.28,2.38,.046,.10).rotation.x=pi/2
   // Sculpted aero wing mirrors & recessed door handles
   rod(body,carbon,[j*.98,.84,-.46],[j*1.12,.88,-.42],.024)
   soft(body,crimson,j*1.14,.89,-.42,.20,.09,.14)
   box(body,carbon,j*1.03,.73,.18,.02,.03,.18)
  }
  // Signature continuous glowing LED rear lightbar
  soft(body,tail,0,.74,2.25,1.82,.072,.08)
  sign(body,'VERTO GT',0,.48,2.28,.58,.14,'#11151b','#ff9c2f')
  beamSpecs=[[-.72,.64,-2.32],[.72,.64,-2.32]]
 }else if(name==='SUV'){
  // Sculpted high-clearance GT-X Off-Roader with open wheel arches, black cladding & floating roof
  const suvBody=sculptProfile([[2.44,.52],[2.38,1.06],[1.56,1.16],[-2.34,1.22],[-2.38,.48]],base/2,r,.40,2.38,2.44,2.14,.085,.075)
  mesh(body,suvBody,pearl,0,0,0)
  addWheelWells(body,base/2,r,2.14,carbon,.075)
  // Floating dark-pillar glasshouse & pearl panoramic roof with crisp B/C pillars
  const suvGlass=sculptCanopy([[1.36,1.12],[.86,1.92],[-2.14,1.92],[-2.26,1.20]],1.92,.035)
  mesh(body,suvGlass,win,0,0,0)
  soft(body,pearl,0,1.97,.56,1.90,.12,3.12)
  for(const j of [-1,1]){
   box(body,carbon,j*.965,1.56,-.04,.025,.76,.09)
   box(body,carbon,j*.965,1.56,1.04,.025,.76,.11)
  }
  // Matte black roof rack rails, lower cladding, bull bar & tailgate spare tire
  for(const j of [-1,1]){
   box(body,carbon,j*.78,2.08,.56,.06,.07,2.45)
   box(body,carbon,j*1.08,.48,0,.06,.20,base-r*2.2)
   box(body,lens,j*.78,.96,-2.48,.42,.13,.10)
   box(body,carbon,j*.76,.62,-2.49,.26,.11,.08)
   box(body,lens,j*.76,.62,-2.52,.14,.065,.06)
   box(body,tail,j*.90,1.08,2.42,.18,.38,.08)
   rod(body,carbon,[j*1.04,1.06,-.88],[j*1.16,1.10,-.86],.026)
   soft(body,carbon,j*1.18,1.11,-.86,.22,.14,.16)
   box(body,carbon,j*1.08,.98,.18,.024,.04,.20)
  }
  soft(body,carbon,0,.80,-2.49,1.16,.40,.12)
  soft(body,chromeRim,0,.44,-2.49,1.18,.08,.10)
  for(let k=0;k<5;k++)box(body,chromeRim,0,.70+k*.07,-2.54,1.00,.020,.022)
  cyl(body,rubber,0,1.16,2.46,.42,.24).rotation.x=pi/2
  cyl(body,chromeRim,0,1.16,2.54,.22,.12).rotation.x=pi/2
  sign(body,'PB 08 GT',0,.56,2.42,.58,.15,'#f7f3e3','#111a26')
  beamSpecs=[[-.76,.98,-2.50],[.76,.98,-2.50]]
 }else if(name==='Sedan'){
  // Executive Apex saloon: sculpted 3-box profile, open wheel arches, chrome beltline & alloys
  const sedBody=sculptProfile([[2.36,.44],[2.28,.76],[1.32,.88],[-1.68,.92],[-2.32,.82],[-2.34,.36]],base/2,r,.26,2.34,2.36,1.98,.08,.068)
  mesh(body,sedBody,midnight,0,0,0)
  addWheelWells(body,base/2,r,1.98,carbon,.068)
  const sedGlass=sculptCanopy([[1.12,.86],[.54,1.38],[-.82,1.38],[-1.62,.90]],1.70,.03)
  mesh(body,sedGlass,win,0,0,0)
  const sedRoof=sculptCanopy([[.56,1.35],[-.84,1.35],[-.92,1.41],[.62,1.41]],1.56,.02)
  mesh(body,sedRoof,midnight,0,0,0)
  // Chrome grille, shark-fin antenna, beltline trim & dual chrome exhausts
  soft(body,chromeRim,0,.58,-2.35,1.04,.24,.08)
  for(let k=0;k<4;k++)box(body,carbon,0,.50+k*.052,-2.39,.96,.018,.02)
  box(body,midnight,0,1.48,.76,.06,.12,.22)
  for(const j of [-1,1]){
   box(body,carbon,j*.855,1.12,.06,.024,.50,.08)
   rod(body,midnight,[j*.82,.88,-1.04],[j*.74,1.38,-.52],.038)
   rod(body,midnight,[j*.80,.90,.92],[j*.74,1.38,.78],.040)
   box(body,lens,j*.72,.68,-2.34,.40,.13,.10)
   box(body,tail,j*.76,.76,2.33,.40,.11,.09)
   box(body,chromeRim,j*.99,.84,0,.018,.032,2.72)
   box(body,carbon,j*.99,.72,.20,.02,.03,.18)
   rod(body,midnight,[j*.98,.92,-.54],[j*1.08,.95,-.52],.024)
   soft(body,midnight,j*1.10,.96,-.52,.20,.10,.14)
   cyl(body,chromeRim,j*.56,.30,2.38,.052,.14).rotation.x=pi/2
  }
  sign(body,'APEX',0,.48,2.35,.52,.14,'#e8e8e2','#162b4d')
  beamSpecs=[[-.72,.68,-2.42],[.72,.68,-2.42]]
 }else{
  // Iconic Yellow LPU University Express Bus with sculpted open wheel arches & curved windshield
  const busBody=sculptProfile([[4.76,.58],[4.72,1.62],[4.66,2.92],[-4.72,2.94],[-4.76,.52]],base/2,r,.40,4.76,4.76,2.52,.07,.09)
  mesh(body,busBody,busYellow,0,0,0)
  addWheelWells(body,base/2,r,2.52,carbon,.09)
  box(body,win,0,2.24,0,2.56,.92,8.85)
  soft(body,pearl,0,3.00,0,2.40,.16,9.25)
  for(const j of [-1,1]){
   box(body,lens,j*.88,.94,-4.81,.44,.22,.10)
   box(body,tail,j*.96,1.12,4.81,.24,.36,.10)
   box(body,carbon,j*1.27,1.25,0,.04,.16,9.2)
   soft(body,carbon,j*1.38,2.15,-3.95,.22,.42,.22)
   sign(body,'LPU EXPRESS',j*1.28,1.38,0,3.8,.48,null,'#192635',j*pi/2)
  }
  sign(body,'LOVELY PROFESSIONAL UNIV.',0,2.76,-4.78,2.0,.28,'#182534','#ffb33b',pi)
  sign(body,'LPU BUS',0,.72,4.79,1.1,.28,'#182534','#ffb33b')
  beamSpecs=[[-.88,.94,-4.82],[.88,.94,-4.82]]
 }
 batch(body)
 // Lightweight dynamic vehicle damage rig (hidden until crashed — zero draw cost when pristine!)
 const dmgGroup=group(body);dmgGroup.visible=false
 const dmgDent=new T.MeshStandardMaterial({color:0x141518,roughness:.92,metalness:.35})
 const dmgCrack=new T.MeshBasicMaterial({color:0xdde6ee,transparent:true,opacity:.55})
 let bumperHang=null,hoodDent=null,glassCrack=null
 if(!bike){
  const fZ=name==='Campus Bus'?-4.82:name==='Ambulance'?-2.52:name==='SUV'?-2.52:name==='Sedan'?-2.37:name==='Sports Car'?-2.30:-1.70
  const bW=Math.max(1.2,track*1.04)
  hoodDent=soft(dmgGroup,dmgDent,0,name==='Campus Bus'?1.4:name==='Ambulance'?1.2:name==='SUV'?1.12:.85,fZ+.78,bW*.58,.038,.52)
  hoodDent.visible=false
  bumperHang=soft(dmgGroup,dmgDent,0,.36,fZ-.03,bW*.88,.14,.11)
  bumperHang.visible=false
  glassCrack=box(dmgGroup,dmgCrack,0,name==='Campus Bus'?2.2:name==='Ambulance'?1.78:name==='SUV'?1.52:1.12,fZ+1.15,bW*.58,.035,.02)
  glassCrack.rotation.z=.28;glassCrack.visible=false
 }
 // Exhaust afterburn flame cones on performance/street cars (zero cost except during brief shift pop!)
 const flames=[],flameMat=new T.MeshBasicMaterial({color:0xff7b22,transparent:true,opacity:.92,blending:T.AdditiveBlending,depthWrite:false})
 if(name==='Sports Car'||name==='Sedan'||name==='SUV'){
  const cone=new T.ConeGeometry(.075,.48,8);cone.rotateX(pi/2)
  const tips=name==='Sports Car'?[[-.52,.32,2.56],[.52,.32,2.56]]:[[.52,.30,2.42]]
  for(const [fx,fy,fz] of tips){
   const fl=new T.Mesh(cone,flameMat);fl.position.set(fx,fy,fz);fl.visible=false;body.add(fl);flames.push(fl)
  }
 }
 const reach=name==='Sports Car'||name==='Sedan'?22:name==='Ambulance'||name==='SUV'?20:name==='Campus Bus'?24:bike?13:17
 const wide=name==='Campus Bus'?4.2:name==='Ambulance'||name==='SUV'?3.6:bike?1.8:2.8
 const phys=bike?null:createVehiclePhysics(name,s,x,z,angle)
 const bodyOffsetY=phys?(.055+s.r+phys.p.rest-phys.p.chH*.22)-phys.restChassisY:0
 void bodyOffsetY
 const beams=beamSpecs.map(([x,y,z])=>beam(body,x,y,z,reach,wide))
 for(const b of beams)b.visible=false
 const heave={x:0,v:0},pitch={x:0,v:0},roll={x:0,v:0},hz=bike?3.2:name==='Sports Car'?2.5:name==='E-cart'?2.1:name==='Campus Bus'?1.4:1.8
 const spring=(q,target,dt,rate,damping,limit)=>{const w=rate*2*pi;q.v+=(w*w*(target-q.x)-2*damping*w*q.v)*dt;q.x=clamp(q.x+q.v*dt,-limit,limit)}
 let brakeHeat=0,burnT=0,damage=0,dmgSide=0
 const lamps=(on,braking)=>{
  const flicker=damage>68?((Math.sin(performance.now()*.037)>.2)?0.25:0.85):damage>35?0.62:1
  lens.emissiveIntensity=on?6.5*flicker:0
  tail.emissiveIntensity=braking?8.5:on?2.2:0
 }
 const applyDamageVisual=()=>{
  if(bike)return
  dmgGroup.visible=damage>=16
  const k=damage/100
  body.scale.set(1-k*.012,1-k*.02,1-k*.075)
  if(hoodDent){hoodDent.visible=damage>=16;hoodDent.rotation.set(.05+k*.08,dmgSide*.10,-dmgSide*.09*k)}
  if(bumperHang){bumperHang.visible=damage>=34;bumperHang.rotation.set(.08*k,.05*dmgSide,-dmgSide*(.04+.07*k));bumperHang.position.y=.35-.03*k}
  if(glassCrack){glassCrack.visible=damage>=58}
 }
 return {name,x,z,angle,root,body,s,phys,wheels,beams,lamps,
  get damage(){return damage},
  setDamage(pct,side=0){
   damage=clamp(pct,0,100)
   if(side)dmgSide=Math.sign(side)
   applyDamageVisual()
  },
  repair(){damage=0;dmgSide=0;body.scale.set(1,1,1);applyDamageVisual()},
  popExhaust(len=.085){burnT=Math.max(burnT,len)},
  syncPhys(st){
   // Map rigidbody CoM height to visual root height so tire bottoms rest flush on road y=0.055
   const baseLift=phys.restChassisY-.055
   root.position.set(st.x,Math.max(.03,st.y-baseLift),st.z)
   root.quaternion.copy(st.quat)
   const k=damage/100
   body.position.y=-k*.03
   body.rotation.set(k*.032,0,dmgSide*k*.038)
   for(let i=0;i<wheels.length&&i<st.wheels.length;i++){
    const wi=st.wheels[i],w=wheels[i]
    w.pivot.position.y=s.r-(wi.suspensionRestLength-wi.suspensionLength)*.35
    w.pivot.rotation.y=wi.steering
    w.wheel.rotation.z=-wi.rotation
   }
  },
  update(dt,v,steer,acc,siren,t,bump=0,lateral=0,braking=false){
   if(!bike){
    // Friction thermal glow on brake rotors proportional to braking deceleration * speed
    const heatIn=braking&&Math.abs(v)>3.5?Math.abs(v)*.032:0
    const cooling=(0.35+Math.abs(v)*.04)*dt
    brakeHeat=clamp(brakeHeat+heatIn*dt-cooling*brakeHeat-.08*dt,0,1)
    rotorMat.emissiveIntensity=brakeHeat>0.22?Math.pow((brakeHeat-0.22)/.78,1.5)*4.2:0
    if(burnT>0){
     burnT=Math.max(0,burnT-dt)
     const sc=.75+Math.random()*.55
     for(const fl of flames){fl.visible=burnT>0;fl.scale.set(sc,sc,sc*(.8+Math.random()*.6))}
    }else if(flames.length&&flames[0].visible)for(const fl of flames)fl.visible=false
   }
   if(!phys){
    for(let {wheel,pivot,front} of wheels){
     wheel.rotateZ(-v*dt/r)
     if(front)pivot.rotation.y=steer
    }
    if(pedals)pedals.rotation.x-=v*dt*2.7
    const speed=Math.min(Math.abs(v),22)
    if(bump&&speed>.6&&Math.random()<dt*speed*1.1){
     const kick=bump*speed*.012
     heave.v+=(Math.random()-.3)*kick*2;pitch.v+=(Math.random()-.5)*kick
    }
    spring(heave,0,dt,hz,.22,.04)
    spring(pitch,clamp(acc*.002,-.065,.065),dt,hz*.9,.30,.09)
    spring(roll,clamp(v*v*Math.tan(steer)/base/9.81,-.47,.47),dt,2.6,.85,.47)
    body.position.y=heave.x;body.rotation.x=pitch.x;body.rotation.z=roll.x
   }
   beacons.forEach((b,i)=>b.color.setScalar(.22).multiply(new T.Color(i?0xff2416:0x1a8cff)).multiplyScalar(siren&&Math.floor(t*6)%2===i?9.5:1))
  }
 }
}
