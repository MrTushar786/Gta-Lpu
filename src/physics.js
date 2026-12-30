// Real 3D rigidbody vehicle physics powered by cannon-es RaycastVehicle.
// Gives every 4-wheel vehicle genuine mass, inertia tensor, 4 independent spring-damper
// raycast wheels, real pitch/roll/heave quaternion, dynamic drift friction slip, and aero downforce.
import * as CANNON from 'cannon-es'
import {T,clamp} from './engine'

const PHYS_PROFILES={
 'E-cart':     {mass:640,  chH:.48, chY:.64, rest:.30, stiff:52, dampC:5.2, dampR:6.8, grip:3.4, driftGrip:1.05, roll:.14, drive:'RWD'},
 'Ambulance':  {mass:2600, chH:.92, chY:1.05,rest:.38, stiff:56, dampC:5.6, dampR:7.4, grip:3.3, driftGrip:1.1,  roll:.16, drive:'RWD'},
 'Sports Car': {mass:1380, chH:.44, chY:.60, rest:.26, stiff:68, dampC:6.8, dampR:8.8, grip:4.2, driftGrip:1.25, roll:.10, drive:'AWD'},
 'SUV':        {mass:2100, chH:.76, chY:.94, rest:.40, stiff:54, dampC:5.4, dampR:7.2, grip:3.4, driftGrip:1.15, roll:.18, drive:'AWD'},
 'Sedan':      {mass:1540, chH:.50, chY:.66, rest:.30, stiff:60, dampC:6.0, dampR:7.8, grip:3.8, driftGrip:1.15, roll:.12, drive:'RWD'},
 'Campus Bus': {mass:6800, chH:1.15,chY:1.38,rest:.42, stiff:58, dampC:6.2, dampR:8.0, grip:2.9, driftGrip:1.2,  roll:.14, drive:'RWD'},
}

const world=new CANNON.World({gravity:new CANNON.Vec3(0,-9.81,0)})
world.broadphase=new CANNON.SAPBroadphase(world)
world.allowSleep=false

const groundMat=new CANNON.Material('ground')
const wheelMat=new CANNON.Material('wheel')
world.addContactMaterial(new CANNON.ContactMaterial(wheelMat,groundMat,{
 friction:.85,restitution:0,contactEquationStiffness:1e6,
}))

// Flat world ground plane matching road surface height (y = 0.055)
const groundBody=new CANNON.Body({mass:0,material:groundMat})
groundBody.addShape(new CANNON.Plane())
groundBody.quaternion.setFromEuler(-Math.PI/2,0,0)
groundBody.position.set(0,.055,0)
world.addBody(groundBody)

const activeVehicles=new Map()
const tmpQuat=new T.Quaternion(),tmpEuler=new T.Euler(0,0,0,'YXZ'),tmpFwd=new CANNON.Vec3(),tmpRight=new CANNON.Vec3()

export function createVehiclePhysics(name,spec,x,z,yaw){
 const p=PHYS_PROFILES[name]
 if(!p)return null

 const halfW=spec.track*.5,halfL=spec.base*.5
 const chassisBody=new CANNON.Body({mass:p.mass,linearDamping:.04,angularDamping:.42})
 const chassisShape=new CANNON.Box(new CANNON.Vec3(halfW*.88,p.chH*.42,halfL*.96))
 chassisBody.addShape(chassisShape,new CANNON.Vec3(0,p.chH*.48,0))
 chassisBody.position.set(x,p.chY+p.rest*.35,z)
 chassisBody.quaternion.setFromEuler(0,yaw,0)

 const vehicle=new CANNON.RaycastVehicle({
  chassisBody,
  indexRightAxis:0,
  indexUpAxis:1,
  indexForwardAxis:2,
 })

 const wheelBaseOpts={
  radius:spec.r,
  directionLocal:new CANNON.Vec3(0,-1,0),
  suspensionStiffness:p.stiff,
  suspensionRestLength:p.rest,
  frictionSlip:p.grip,
  dampingRelaxation:p.dampR,
  dampingCompression:p.dampC,
  maxSuspensionForce:p.mass*38,
  rollInfluence:p.roll,
  axleLocal:new CANNON.Vec3(-1,0,0),
  chassisConnectionPointLocal:new CANNON.Vec3(0,0,0),
  maxSuspensionTravel:p.rest*.75,
  customSlidingRotationalSpeed:-30,
  useCustomSlidingRotationalSpeed:true,
 }

 // Order matches models.js: front (-z in Three.js visual space) and rear (+z)
 // Note: Three.js vehicle faces -Z locally when yaw=0!
 for(const [isFront,isLeft] of [[true,true],[true,false],[false,true],[false,false]]){
  const cx=isLeft?-halfW:halfW
  const cz=isFront?-halfL:halfL
  vehicle.addWheel({
   ...wheelBaseOpts,
   chassisConnectionPointLocal:new CANNON.Vec3(cx,-p.chH*.32,cz),
   isFrontWheel:isFront,
  })
 }

 vehicle.addToWorld(world)
 const api={
  name,spec,p,chassisBody,vehicle,
  active:false,
  restChassisY:p.chY+p.rest*.15,
  // Place chassis cleanly at a world spot (teleport, summon, park)
  setPose(nx,nz,nyaw){
   chassisBody.position.set(nx,api.restChassisY,nz)
   chassisBody.quaternion.setFromEuler(0,nyaw,0)
   chassisBody.velocity.set(0,0,0)
   chassisBody.angularVelocity.set(0,0,0)
   chassisBody.force.set(0,0,0)
   chassisBody.torque.set(0,0,0)
   for(let i=0;i<vehicle.wheelInfos.length;i++){
    vehicle.applyEngineForce(0,i)
    vehicle.setBrake(0,i)
    vehicle.setSteeringValue(0,i)
   }
  },
  // Push vehicle forward/sideways safely after campus wall collision
  stopAt(ox,oz,bounce=.18){
   chassisBody.position.x=ox;chassisBody.position.z=oz
   chassisBody.velocity.x*=-bounce
   chassisBody.velocity.z*=-bounce
   chassisBody.angularVelocity.y*=-.25
  },
  getState(){
   tmpQuat.set(chassisBody.quaternion.x,chassisBody.quaternion.y,chassisBody.quaternion.z,chassisBody.quaternion.w)
   tmpEuler.setFromQuaternion(tmpQuat,'YXZ')
   // Vehicle nose is local -Z
   tmpFwd.set(0,0,-1);chassisBody.quaternion.vmult(tmpFwd,tmpFwd)
   tmpRight.set(1,0,0);chassisBody.quaternion.vmult(tmpRight,tmpRight)
   const vFwd=chassisBody.velocity.dot(tmpFwd)
   const vLat=chassisBody.velocity.dot(tmpRight)
   return {
    x:chassisBody.position.x,
    y:chassisBody.position.y,
    z:chassisBody.position.z,
    yaw:tmpEuler.y,
    pitch:tmpEuler.x,
    roll:tmpEuler.z,
    quat:tmpQuat,
    vFwd,vLat,
    wheels:vehicle.wheelInfos,
   }
  },
  step(dt,{engineAccel=0,brake=false,steer=0,drift=false,surfaceGrip=1,bump=0,maxSpeed=40,brakeRate=14}){
   const wheels=vehicle.wheelInfos
   // Forward is -Z in chassis space -> negative engineForce pushes chassis forward along -Z
   const totalForce=p.mass*engineAccel
   const frontShare=p.drive==='AWD'?.38:0
   const rearShare=1-frontShare
   const dragCoeff=.28+p.mass*.00008
   const spdSq=chassisBody.velocity.lengthSquared()
   const aeroDrag=dragCoeff*spdSq

   // Per-wheel suspension + drift friction + brakes
   for(let i=0;i<4;i++){
    const isFront=i<2
    vehicle.setSteeringValue(isFront?steer:0,i)
    const mu=isFront?p.grip*surfaceGrip:(drift?p.driftGrip:p.grip)*surfaceGrip
    wheels[i].frictionSlip=mu
    const f=isFront?totalForce*frontShare*.5:totalForce*rearShare*.5
    vehicle.applyEngineForce(f,i)
    const bForce=brake?p.mass*brakeRate*(isFront?.58:.48):0
    vehicle.setBrake(bForce,i)
   }
   // Subtle ABS lateral stabilization when braking hard without handbrake/drift
   if(brake&&!drift){
    chassisBody.velocity.x*=Math.exp(-5.5*dt)
    chassisBody.velocity.z*=Math.exp(-5.5*dt)
   }

   // Gentle chassis road-surface bump impulse on soil/dirt (kept subtle so camera stays rock-steady)
   if(bump>.35&&spdSq>16&&Math.random()<dt*4){
    const imp=(Math.random()-.5)*p.mass*bump*.18
    chassisBody.angularVelocity.x+=imp/p.mass*.12
    chassisBody.angularVelocity.z+=imp/p.mass*.18
   }

   // Downforce + aero drag + speed cap
   tmpFwd.set(0,0,-1);chassisBody.quaternion.vmult(tmpFwd,tmpFwd)
   const vFwd=chassisBody.velocity.dot(tmpFwd)
   const vNorm=Math.sqrt(spdSq)
   if(vNorm>.1){
    chassisBody.force.x-=chassisBody.velocity.x/vNorm*aeroDrag
    chassisBody.force.z-=chassisBody.velocity.z/vNorm*aeroDrag
    chassisBody.force.y-=Math.min(p.mass*9.5,spdSq*p.mass*.0028)
   }
   if(Math.abs(vFwd)>maxSpeed){
    const k=maxSpeed/Math.abs(vFwd)
    chassisBody.velocity.x*=k;chassisBody.velocity.z*=k
   }

   // Realistic anti-roll / pitch stabilization so chassis never digs nose into road
   tmpQuat.set(chassisBody.quaternion.x,chassisBody.quaternion.y,chassisBody.quaternion.z,chassisBody.quaternion.w)
   tmpEuler.setFromQuaternion(tmpQuat,'YXZ')
   const maxTilt=.14
   if(Math.abs(tmpEuler.x)>maxTilt||Math.abs(tmpEuler.z)>maxTilt){
    tmpEuler.x=clamp(tmpEuler.x,-maxTilt,maxTilt)
    tmpEuler.z=clamp(tmpEuler.z,-maxTilt,maxTilt)
    tmpQuat.setFromEuler(tmpEuler)
    chassisBody.quaternion.set(tmpQuat.x,tmpQuat.y,tmpQuat.z,tmpQuat.w)
    chassisBody.angularVelocity.x*=.25;chassisBody.angularVelocity.z*=.25
   }

   world.step(dt)
   // Real static brake rotor lock + natural chassis leveling damper at standstill
   if(brake&&Math.hypot(chassisBody.velocity.x,chassisBody.velocity.z)<.45){
    chassisBody.velocity.x=0;chassisBody.velocity.z=0;chassisBody.angularVelocity.y=0
    tmpEuler.x*=Math.exp(-5*dt);tmpEuler.z*=Math.exp(-5*dt)
    tmpQuat.setFromEuler(tmpEuler)
    chassisBody.quaternion.set(tmpQuat.x,tmpQuat.y,tmpQuat.z,tmpQuat.w)
    chassisBody.angularVelocity.x*=Math.exp(-8*dt);chassisBody.angularVelocity.z*=Math.exp(-8*dt)
   }
   for(let i=0;i<4;i++)vehicle.updateWheelTransform(i)
  },
 }
 activeVehicles.set(name,api)
 return api
}

export function stepUnusedVehicles(){
 // Static parked vehicles keep resting height cleanly with zero extra CPU cost
}
