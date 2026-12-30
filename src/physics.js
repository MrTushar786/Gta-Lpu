// Real 3D rigidbody vehicle physics powered by cannon-es RaycastVehicle.
// Uses isolated per-vehicle 120 Hz fixed-timestep worlds, exact static-equilibrium spawn height
// (zero launch / zero drop), Ackermann steering geometry, anti-roll bars, realistic CoM,
// progressive drift frictionSlip, ABS rotor lock, and speed-tuned downforce.
import * as CANNON from 'cannon-es'
import {T,clamp} from './engine'

// Tuned from real cannon-es RaycastVehicle suspension & neutral-to-understeer Pacejka grip:
// - rearGrip (grip) >= frontGrip eliminates violent high-speed snap-oversteer spin-outs
// - dampingRelaxation > dampingCompression prevents post-bump oscillation
// - isolated world per vehicle ensures parked cars never jitter or collide at spawn
const PHYS_PROFILES={
 'E-cart':     {mass:640,  chH:.48, rest:.24, stiff:32, dampC:4.2, dampR:5.2, grip:4.2, frontGrip:3.9, driftGrip:1.05, roll:.10, arb:1600, drive:'RWD', downforce:.0005, maxLat:10.6},
 'Ambulance':  {mass:2600, chH:.86, rest:.32, stiff:38, dampC:4.8, dampR:5.9, grip:4.1, frontGrip:3.7, driftGrip:1.12, roll:.11, arb:4200, drive:'RWD', downforce:.0008, maxLat:11.8},
 'Sports Car': {mass:1380, chH:.44, rest:.24, stiff:50, dampC:6.0, dampR:7.2, grip:5.5, frontGrip:5.3, driftGrip:1.32, roll:.06, arb:3800, drive:'AWD', downforce:.0038, maxLat:17.5},
 'SUV':        {mass:2100, chH:.74, rest:.36, stiff:28, dampC:3.8, dampR:4.8, grip:4.3, frontGrip:3.9, driftGrip:1.15, roll:.12, arb:3300, drive:'AWD', downforce:.0010, maxLat:12.6},
 'Sedan':      {mass:1540, chH:.48, rest:.28, stiff:36, dampC:4.6, dampR:5.6, grip:4.9, frontGrip:4.5, driftGrip:1.22, roll:.09, arb:2900, drive:'RWD', downforce:.0020, maxLat:14.5},
 'Campus Bus': {mass:6800, chH:1.10,rest:.34, stiff:40, dampC:5.4, dampR:6.8, grip:3.8, frontGrip:3.4, driftGrip:1.18, roll:.08, arb:7800, drive:'RWD', downforce:.0005, maxLat:9.2},
}

const groundMat=new CANNON.Material('ground')
const tmpQuat=new T.Quaternion(),tmpEuler=new T.Euler(0,0,0,'YXZ'),tmpFwd=new CANNON.Vec3(),tmpRight=new CANNON.Vec3()

export function createVehiclePhysics(name,spec,x,z,yaw){
 const p=PHYS_PROFILES[name]
 if(!p)return null

 // Isolated 120 Hz physics world per vehicle (zero ghost collisions / parked wake spikes)
 const world=new CANNON.World({gravity:new CANNON.Vec3(0,-9.81,0)})
 world.broadphase=new CANNON.SAPBroadphase(world)
 const groundBody=new CANNON.Body({mass:0,material:groundMat})
 groundBody.addShape(new CANNON.Plane())
 groundBody.quaternion.setFromEuler(-Math.PI/2,0,0)
 groundBody.position.set(0,.055,0)
 world.addBody(groundBody)

 const halfW=spec.track*.5,halfL=spec.base*.5
 const connLocalY=-p.chH*.22
 // Exact static-equilibrium spring sag: F = m * stiff * (rest - L) = m * g / 4  =>  sag = g / (4 * stiff)
 const eqSag=9.81/(4*p.stiff)
 const eqSuspLen=Math.max(.08,p.rest-eqSag)
 const restChassisY=.055+spec.r+eqSuspLen-connLocalY

 const chassisBody=new CANNON.Body({mass:p.mass,linearDamping:.03,angularDamping:.85})
 // Raise chassis box above ground clearance so hard brake dives never scrape/bounce off groundBody
 const chassisShape=new CANNON.Box(new CANNON.Vec3(halfW*.88,p.chH*.40,halfL*.98))
 chassisBody.addShape(chassisShape,new CANNON.Vec3(0,p.chH*.42,0))
 chassisBody.position.set(x,restChassisY,z)
 chassisBody.quaternion.setFromEuler(0,yaw,0)

 const vehicle=new CANNON.RaycastVehicle({
  chassisBody,
  indexRightAxis:0,
  indexUpAxis:1,
  indexForwardAxis:2,
 })
 const prevComp=[eqSuspLen,eqSuspLen,eqSuspLen,eqSuspLen]
 let lastImpact=0,prevVy=0

 const wheelBaseOpts={
  radius:spec.r,
  directionLocal:new CANNON.Vec3(0,-1,0),
  suspensionStiffness:p.stiff,
  suspensionRestLength:p.rest,
  frictionSlip:p.grip,
  dampingRelaxation:p.dampR,
  dampingCompression:p.dampC,
  maxSuspensionForce:p.mass*20,
  rollInfluence:p.roll,
  axleLocal:new CANNON.Vec3(-1,0,0),
  chassisConnectionPointLocal:new CANNON.Vec3(0,0,0),
  maxSuspensionTravel:p.rest*.82,
  customSlidingRotationalSpeed:-26,
  useCustomSlidingRotationalSpeed:true,
 }

 // Indices: 0=FL, 1=FR, 2=RL, 3=RR (Three.js vehicle nose faces local -Z)
 for(const [isFront,isLeft] of [[true,true],[true,false],[false,true],[false,false]]){
  const cx=isLeft?-halfW:halfW
  const cz=isFront?-halfL:halfL
  vehicle.addWheel({
   ...wheelBaseOpts,
   chassisConnectionPointLocal:new CANNON.Vec3(cx,connLocalY,cz),
   isFrontWheel:isFront,
  })
 }

 vehicle.addToWorld(world)
 // Initialize wheel raycasts once at equilibrium so spawn renders cleanly
 world.step(1/120)
 for(let i=0;i<4;i++)vehicle.updateWheelTransform(i)

 const api={
  name,spec,p,world,chassisBody,vehicle,restChassisY,
  setPose(nx,nz,nyaw){
   chassisBody.position.set(nx,restChassisY,nz)
   chassisBody.quaternion.setFromEuler(0,nyaw,0)
   chassisBody.velocity.set(0,0,0)
   chassisBody.angularVelocity.set(0,0,0)
   chassisBody.force.set(0,0,0)
   chassisBody.torque.set(0,0,0)
   for(let i=0;i<4;i++){
    vehicle.applyEngineForce(0,i)
    vehicle.setBrake(0,i)
    vehicle.setSteeringValue(0,i)
   }
   world.step(1/120)
   for(let i=0;i<4;i++)vehicle.updateWheelTransform(i)
  },
  stopAt(ox,oz,bounce=.18,yawKick=0){
   chassisBody.position.x=ox;chassisBody.position.z=oz
   chassisBody.velocity.x*=-bounce
   chassisBody.velocity.z*=-bounce
   chassisBody.angularVelocity.y=chassisBody.angularVelocity.y*-.25+yawKick
  },
  dampSpeed(keep=.8,yawKick=0){
   chassisBody.velocity.x*=keep
   chassisBody.velocity.z*=keep
   chassisBody.angularVelocity.y+=yawKick
  },
  jolt(ix,iz,iy=0,pitchKick=0,rollKick=0){
   chassisBody.velocity.x+=ix
   chassisBody.velocity.z+=iz
   chassisBody.velocity.y+=iy
   chassisBody.angularVelocity.x+=pitchKick
   chassisBody.angularVelocity.z+=rollKick
  },
  getState(){
   tmpQuat.set(chassisBody.quaternion.x,chassisBody.quaternion.y,chassisBody.quaternion.z,chassisBody.quaternion.w)
   tmpEuler.setFromQuaternion(tmpQuat,'YXZ')
   tmpFwd.set(0,0,-1);chassisBody.quaternion.vmult(tmpFwd,tmpFwd)
   tmpRight.set(1,0,0);chassisBody.quaternion.vmult(tmpRight,tmpRight)
   return {
    x:chassisBody.position.x,
    y:chassisBody.position.y,
    z:chassisBody.position.z,
    vy:chassisBody.velocity.y,
    yaw:tmpEuler.y,
    pitch:tmpEuler.x,
    roll:tmpEuler.z,
    quat:tmpQuat,
    vFwd:chassisBody.velocity.dot(tmpFwd),
    vLat:chassisBody.velocity.dot(tmpRight),
    impact:lastImpact,
    wheels:vehicle.wheelInfos,
   }
  },
  step(dt,{engineAccel=0,brake=false,steer=0,turning=false,drift=false,surfaceGrip=1,bump=0,maxSpeed=40,brakeRate=14,engineBrake=.35}){
   const wheels=vehicle.wheelInfos
   const totalForce=p.mass*engineAccel
   const frontShare=p.drive==='AWD'?.36:0
   const rearShare=1-frontShare

   // True Ackermann steering geometry: inside front wheel turns sharper than outside wheel.
   // When steer > 0 (turning LEFT with 'A'), FL (index 0) is inside; when steer < 0 ('D'), FR is inside.
   let steerL=steer,steerR=steer
   if(Math.abs(steer)>.005){
    const turnR=spec.base/Math.tan(Math.abs(steer))
    const inner=Math.atan(spec.base/Math.max(.5,turnR-halfW))
    const outer=Math.atan(spec.base/(turnR+halfW))
    if(steer>0){steerL=inner;steerR=outer}else{steerL=-outer;steerR=-inner}
   }

   // Natural high-speed cornering power-slide: sharp turns above ~38 km/h progressively relax rear grip
   // so the tail steps out slightly (controlled GTA-style drift without Shift!), while Shift unlocks wide slides.
   const spdHint=Math.hypot(chassisBody.velocity.x,chassisBody.velocity.z)
   const natDrift=(!drift&&turning&&spdHint>10.5)?clamp((spdHint-10.5)/22,0,1)*clamp(Math.abs(steer)/.14,0,1):0
   for(let i=0;i<4;i++){
    const isFront=i<2
    vehicle.setSteeringValue(i===0?steerL:i===1?steerR:0,i)
    const mu=isFront
     ?(drift?p.frontGrip*1.20:p.frontGrip*(1+natDrift*.18))*surfaceGrip
     :(drift?p.driftGrip*.88:p.grip*(1-natDrift*.52))*surfaceGrip
    wheels[i].frictionSlip=mu
    const f=isFront?totalForce*frontShare*.5:totalForce*rearShare*.5
    vehicle.applyEngineForce(f,i)
    // IMPORTANT: cannon-es wheel.brake is IMPULSE (N*s per 120Hz substep), NOT force (N)!
    // 66% front / 34% rear bias keeps hard high-speed braking straight without rear lockup spin.
    const bBias=isFront?.33:(drift?.40:.17)
    const bForce=brake?p.mass*brakeRate*bBias*(1/120):0
    vehicle.setBrake(bForce,i)
   }

   // Anti-Roll Bar (ARB): transfers differential spring compression across front & rear axles
   if(wheels[0].isInContact&&wheels[1].isInContact){
    const arbF=(wheels[0].suspensionLength-wheels[1].suspensionLength)*p.arb
    chassisBody.applyForce(new CANNON.Vec3(0,-arbF,0),wheels[0].chassisConnectionPointWorld)
    chassisBody.applyForce(new CANNON.Vec3(0,arbF,0),wheels[1].chassisConnectionPointWorld)
   }
   if(wheels[2].isInContact&&wheels[3].isInContact){
    const arbR=(wheels[2].suspensionLength-wheels[3].suspensionLength)*p.arb*.85
    chassisBody.applyForce(new CANNON.Vec3(0,-arbR,0),wheels[2].chassisConnectionPointWorld)
    chassisBody.applyForce(new CANNON.Vec3(0,arbR,0),wheels[3].chassisConnectionPointWorld)
   }

   // Aerodynamic drag + realistic coasting engine braking + speed-scaled downforce
   const spdSq=chassisBody.velocity.lengthSquared()
   const vNorm=Math.sqrt(spdSq)
   if(vNorm>.1){
    const dragForce=(.26+p.mass*.00007)*spdSq+(Math.abs(engineAccel)<.2&&!brake?p.mass*engineBrake*Math.min(1,vNorm/6):0)
    chassisBody.force.x-=chassisBody.velocity.x/vNorm*dragForce
    chassisBody.force.z-=chassisBody.velocity.z/vNorm*dragForce
    chassisBody.force.y-=Math.min(p.mass*6.5,spdSq*p.mass*p.downforce)
   }

   // Very light chassis road vibration only on rough off-road terrain (no airborne jumps!)
   if(bump>.45&&spdSq>25&&Math.random()<dt*3){
    chassisBody.angularVelocity.x+=(Math.random()-.5)*bump*.06
    chassisBody.angularVelocity.z+=(Math.random()-.5)*bump*.08
   }

   // Balanced stability control: sharp crisp turn-in & natural slight tail-out drift while turning,
   // fast self-centering & straight-line grip recovery when releasing A/D (zero 360 spin-outs).
   if(vNorm>1.8){
    if(!drift){
     tmpFwd.set(0,0,-1);chassisBody.quaternion.vmult(tmpFwd,tmpFwd)
     tmpRight.set(1,0,0);chassisBody.quaternion.vmult(tmpRight,tmpRight)
     const fSpd=chassisBody.velocity.dot(tmpFwd)
     const lSpd=chassisBody.velocity.dot(tmpRight)
     const maxYaw=Math.max(.55,(p.maxLat*surfaceGrip)/Math.max(4.5,Math.abs(fSpd)))*(turning?1.42:1.0)
     if(Math.abs(chassisBody.angularVelocity.y)>maxYaw){
      chassisBody.angularVelocity.y=Math.sign(chassisBody.angularVelocity.y)*maxYaw
     }
     chassisBody.angularVelocity.y*=Math.exp((turning?-1.1:-9.2)*dt)
     const slipAng=Math.atan2(lSpd,Math.max(2.5,Math.abs(fSpd)))
     const slipLimit=turning?.36:.11
     if(Math.abs(slipAng)>slipLimit&&Math.abs(fSpd)>3.5){
      const kill=lSpd*(1-Math.exp((turning?-1.4:-6.8)*surfaceGrip*dt))
      chassisBody.velocity.x-=tmpRight.x*kill
      chassisBody.velocity.z-=tmpRight.z*kill
     }
    }else{
     const driftMaxYaw=1.75
     if(Math.abs(chassisBody.angularVelocity.y)>driftMaxYaw){
      chassisBody.angularVelocity.y=Math.sign(chassisBody.angularVelocity.y)*driftMaxYaw
     }
    }
   }

   // Fixed 120 Hz physics substepping (consistent across 30 / 60 / 120 / 144 FPS!)
   world.step(1/120,dt,4)

   // Measure real suspension impulse & chassis vertical snap for tactile road rumble / bump feedback
   let maxSuspDelta=Math.abs(chassisBody.velocity.y-prevVy)*.35
   prevVy=chassisBody.velocity.y
   for(let i=0;i<4;i++){
    const l=vehicle.wheelInfos[i].suspensionLength
    maxSuspDelta=Math.max(maxSuspDelta,Math.abs(l-prevComp[i])*12)
    prevComp[i]=l
   }
   lastImpact=Math.max(lastImpact*Math.exp(-10*dt),clamp(maxSuspDelta,0,1))

   // Enforce realistic top speed smoothly
   tmpFwd.set(0,0,-1);chassisBody.quaternion.vmult(tmpFwd,tmpFwd)
   const vFwd=chassisBody.velocity.dot(tmpFwd)
   if(Math.abs(vFwd)>maxSpeed){
    const k=maxSpeed/Math.abs(vFwd)
    chassisBody.velocity.x*=k;chassisBody.velocity.z*=k
   }

   // Clamp extreme roll/pitch & lock static brake rotor at standstill
   tmpQuat.set(chassisBody.quaternion.x,chassisBody.quaternion.y,chassisBody.quaternion.z,chassisBody.quaternion.w)
   tmpEuler.setFromQuaternion(tmpQuat,'YXZ')
   const maxTilt=.13
   if(Math.abs(tmpEuler.x)>maxTilt||Math.abs(tmpEuler.z)>maxTilt){
    tmpEuler.x=clamp(tmpEuler.x,-maxTilt,maxTilt)
    tmpEuler.z=clamp(tmpEuler.z,-maxTilt,maxTilt)
    tmpQuat.setFromEuler(tmpEuler)
    chassisBody.quaternion.set(tmpQuat.x,tmpQuat.y,tmpQuat.z,tmpQuat.w)
    chassisBody.angularVelocity.x*=.25;chassisBody.angularVelocity.z*=.25
   }

   if(brake&&Math.hypot(chassisBody.velocity.x,chassisBody.velocity.z)<.32){
    chassisBody.velocity.x=0;chassisBody.velocity.z=0;chassisBody.angularVelocity.y=0
    tmpEuler.x*=Math.exp(-7*dt);tmpEuler.z*=Math.exp(-7*dt)
    tmpQuat.setFromEuler(tmpEuler)
    chassisBody.quaternion.set(tmpQuat.x,tmpQuat.y,tmpQuat.z,tmpQuat.w)
    chassisBody.angularVelocity.x*=Math.exp(-10*dt);chassisBody.angularVelocity.z*=Math.exp(-10*dt)
   }

   // Gently stabilize vertical height against rare numerical drift
   if(chassisBody.position.y<restChassisY-.22){
    chassisBody.position.y=restChassisY-.22
    if(chassisBody.velocity.y<0)chassisBody.velocity.y=0
   }

   for(let i=0;i<4;i++)vehicle.updateWheelTransform(i)
  },
 }
 return api
}
