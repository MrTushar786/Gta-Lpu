// Multi-layer procedural Web Audio vehicle sound engine.
// Gives every vehicle class a distinct realistic acoustic signature (V8 Sports Car, Turbo SUV,
// Sedan, Heavy Diesel Bus, Electric E-cart whine, Bicycle freehub/wind, Ambulance hi-lo siren),
// plus dynamic throttle-mapped lowpass exhaust, tire screech on drift/brake, wind rush,
// gearshift pop/clunk, gravel rumble, and collision thuds. Zero external MP3s needed!

const PROFILES={
 'Sports Car': {baseHz:52,  maxHz:185, sub:.52, harm:.44, type1:'sawtooth', type2:'square',   detune:7,   filterBase:220, filterMax:1850, q:2.2, vol:.15, turbo:.045},
 'SUV':        {baseHz:38,  maxHz:118, sub:.62, harm:.32, type1:'sawtooth', type2:'triangle', detune:5,   filterBase:165, filterMax:920,  q:1.6, vol:.15, turbo:.030},
 'Sedan':      {baseHz:44,  maxHz:142, sub:.48, harm:.28, type1:'sawtooth', type2:'triangle', detune:3.5, filterBase:180, filterMax:1080, q:1.2, vol:.12, turbo:.012},
 'Ambulance':  {baseHz:40,  maxHz:115, sub:.60, harm:.30, type1:'sawtooth', type2:'triangle', detune:4.5, filterBase:160, filterMax:850,  q:1.5, vol:.13, turbo:.022},
 'Campus Bus': {baseHz:29,  maxHz:78,  sub:.75, harm:.35, type1:'sawtooth', type2:'square',   detune:6,   filterBase:120, filterMax:560,  q:1.8, vol:.17, turbo:.035},
 'E-cart':     {baseHz:130, maxHz:460, sub:.15, harm:.45, type1:'sine',     type2:'triangle', detune:2,   filterBase:420, filterMax:1900, q:1.0, vol:.07, turbo:.020},
 'Bicycle':    {baseHz:0,   maxHz:0,   sub:0,   harm:0,   type1:'sine',     type2:'sine',     detune:0,   filterBase:400, filterMax:800,  q:0.7, vol:0,   turbo:0},
}

export function createAudioEngine(){
 let ctx=null,master=null,active=false,muted=false
 let osc1,osc2,subOsc,turboOsc,whineOsc,whineGain,sirenOsc,sirenGain,turboGain
 let engFilter,engGain,screechFilter,screechGain,windFilter,windGain,gravelFilter,gravelGain
 let currentVehicle='',sharedNoise=null

 function makeNoiseBuffer(ac,seconds=2){
  const len=ac.sampleRate*seconds,buf=ac.createBuffer(1,len,ac.sampleRate),d=buf.getChannelData(0)
  for(let i=0;i<len;i++)d[i]=Math.random()*2-1
  return buf
 }

 function ensure(){
  if(ctx){if(ctx.state==='suspended')ctx.resume().catch(()=>{});return true}
  const AC=window.AudioContext||window.webkitAudioContext
  if(!AC)return false
  ctx=new AC()
  master=ctx.createGain();master.gain.value=muted?0:.85
  master.connect(ctx.destination)

  // Engine oscillator stack -> resonant exhaust low-pass -> master
  engFilter=ctx.createBiquadFilter();engFilter.type='lowpass';engFilter.frequency.value=220;engFilter.Q.value=1.8
  engGain=ctx.createGain();engGain.gain.value=0
  engFilter.connect(engGain).connect(master)

  osc1=ctx.createOscillator();osc1.type='sawtooth'
  osc2=ctx.createOscillator();osc2.type='square'
  subOsc=ctx.createOscillator();subOsc.type='triangle'
  const g1=ctx.createGain();g1.gain.value=.55
  const g2=ctx.createGain();g2.gain.value=.32
  const gs=ctx.createGain();gs.gain.value=.60
  osc1.connect(g1).connect(engFilter)
  osc2.connect(g2).connect(engFilter)
  subOsc.connect(gs).connect(engFilter)

  // Subtle turbo / electric inverter whistle + speed-coupled transmission whine
  turboOsc=ctx.createOscillator();turboOsc.type='sine'
  turboGain=ctx.createGain();turboGain.gain.value=0
  turboOsc.connect(turboGain).connect(master)

  whineOsc=ctx.createOscillator();whineOsc.type='triangle'
  whineGain=ctx.createGain();whineGain.gain.value=0
  whineOsc.connect(whineGain).connect(master)

  // Smooth filtered emergency hi-lo siren
  const sirenFilter=ctx.createBiquadFilter();sirenFilter.type='lowpass';sirenFilter.frequency.value=2200
  sirenOsc=ctx.createOscillator();sirenOsc.type='triangle'
  sirenGain=ctx.createGain();sirenGain.gain.value=0
  sirenOsc.connect(sirenFilter).connect(sirenGain).connect(master)

  const noiseBuf=sharedNoise=makeNoiseBuffer(ctx,2)
  // Tire screech (high-Q resonant bandpass noise)
  const sn=ctx.createBufferSource();sn.buffer=noiseBuf;sn.loop=true
  screechFilter=ctx.createBiquadFilter();screechFilter.type='bandpass';screechFilter.frequency.value=1180;screechFilter.Q.value=7.5
  screechGain=ctx.createGain();screechGain.gain.value=0
  sn.connect(screechFilter).connect(screechGain).connect(master)

  // Speed wind rush
  const wn=ctx.createBufferSource();wn.buffer=noiseBuf;wn.loop=true
  windFilter=ctx.createBiquadFilter();windFilter.type='lowpass';windFilter.frequency.value=380;windFilter.Q.value=.6
  windGain=ctx.createGain();windGain.gain.value=0
  wn.connect(windFilter).connect(windGain).connect(master)

  // Off-road gravel / dirt tyre rumble
  const gn=ctx.createBufferSource();gn.buffer=noiseBuf;gn.loop=true
  gravelFilter=ctx.createBiquadFilter();gravelFilter.type='lowpass';gravelFilter.frequency.value=190;gravelFilter.Q.value=1.0
  gravelGain=ctx.createGain();gravelGain.gain.value=0
  gn.connect(gravelFilter).connect(gravelGain).connect(master)

  osc1.start();osc2.start();subOsc.start();turboOsc.start();whineOsc.start();sirenOsc.start();sn.start();wn.start();gn.start()
  active=true
  return true
 }

 return {
  unlock(){return ensure()},
  setMuted(m){muted=!!m;if(master)master.gain.setTargetAtTime(muted?0:.85,ctx.currentTime,.04)},
  get context(){return ctx},

  // General UI / interaction blip (kept crisp & subtle)
  ping(f=540,len=.14,vol=.042,type='sine'){
   if(muted||!active||!ctx)return
   const a=ctx.createOscillator(),g=ctx.createGain(),now=ctx.currentTime
   a.type=type;a.frequency.value=f
   g.gain.setValueAtTime(vol,now);g.gain.exponentialRampToValueAtTime(.0001,now+len)
   a.connect(g).connect(master);a.start();a.stop(now+len)
  },

  // Realistic punch impact (sub-bass thud + filtered snap)
  punch(heavy=false){
   if(muted||!active||!ctx)return
   const now=ctx.currentTime
   const a=ctx.createOscillator(),g=ctx.createGain()
   a.type='triangle';a.frequency.setValueAtTime(heavy?125:175,now);a.frequency.exponentialRampToValueAtTime(36,now+(heavy?.16:.10))
   g.gain.setValueAtTime(heavy?.26:.16,now);g.gain.exponentialRampToValueAtTime(.001,now+(heavy?.17:.11))
   a.connect(g).connect(master);a.start();a.stop(now+(heavy?.18:.12))
  },

  // Mechanical gearshift clunk + filtered exhaust overrun crackle pop on cars
  shift(isSports=false,up=true){
   if(muted||!active||!ctx)return
   const now=ctx.currentTime
   const a=ctx.createOscillator(),g=ctx.createGain()
   a.type=isSports?'sawtooth':'triangle'
   a.frequency.setValueAtTime(up?110:85,now)
   a.frequency.exponentialRampToValueAtTime(38,now+.085)
   g.gain.setValueAtTime(isSports?.16:.08,now)
   g.gain.exponentialRampToValueAtTime(.001,now+.095)
   a.connect(g).connect(master);a.start();a.stop(now+.10)
   if(isSports&&sharedNoise){
    const s=ctx.createBufferSource();s.buffer=sharedNoise
    const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=up?340:260;f.Q.value=1.8
    const ng=ctx.createGain();ng.gain.setValueAtTime(.18,now+.02);ng.gain.exponentialRampToValueAtTime(.001,now+.11)
    s.connect(f).connect(ng).connect(master);s.start(now+.015);s.stop(now+.12)
   }
  },

  // Dual-tone car horn / heavy bus air horn
  horn(name='Sedan'){
   if(muted||!active||!ctx)return
   const now=ctx.currentTime,bus=name==='Campus Bus'
   const freqs=bus?[185,233]:name==='Sports Car'?[440,554]:[392,494]
   for(const hz of freqs){
    const a=ctx.createOscillator(),g=ctx.createGain()
    a.type='sawtooth';a.frequency.value=hz
    const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=bus?950:1800
    g.gain.setValueAtTime(.001,now);g.gain.linearRampToValueAtTime(bus?.09:.055,now+.02);g.gain.exponentialRampToValueAtTime(.001,now+(bus?.36:.22))
    a.connect(f).connect(g).connect(master);a.start(now);a.stop(now+(bus?.38:.24))
   }
  },

  // Puddle hydroplane water splash noise burst
  splash(intensity=.5){
   if(muted||!active||!ctx||!sharedNoise)return
   const now=ctx.currentTime,k=Math.min(1,Math.max(.15,intensity))
   const s=ctx.createBufferSource();s.buffer=sharedNoise
   const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.setValueAtTime(750,now);f.frequency.exponentialRampToValueAtTime(1900,now+.18);f.Q.value=.9
   const g=ctx.createGain();g.gain.setValueAtTime(.11*k,now);g.gain.exponentialRampToValueAtTime(.001,now+.22)
   s.connect(f).connect(g).connect(master);s.start(now);s.stop(now+.24)
  },

  // Realistic crunch thud + metallic scrape when colliding with a building, car, or wall
  crash(intensity=.6){
   if(muted||!active||!ctx)return
   const now=ctx.currentTime,k=Math.min(1,Math.max(.2,intensity))
   const a=ctx.createOscillator(),g=ctx.createGain()
   a.type='sawtooth';a.frequency.setValueAtTime(105,now);a.frequency.exponentialRampToValueAtTime(26,now+.26)
   g.gain.setValueAtTime(.28*k,now);g.gain.exponentialRampToValueAtTime(.001,now+.28)
   a.connect(g).connect(master);a.start();a.stop(now+.29)
   if(sharedNoise){
    const s=ctx.createBufferSource();s.buffer=sharedNoise
    const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.setValueAtTime(420,now);f.frequency.exponentialRampToValueAtTime(140,now+.22);f.Q.value=.9
    const ng=ctx.createGain();ng.gain.setValueAtTime(.24*k,now);ng.gain.exponentialRampToValueAtTime(.001,now+.24)
    s.connect(f).connect(ng).connect(master);s.start(now);s.stop(now+.26)
   }
  },

  // Streetlight pole shear clang + ringing hollow steel bounce
  poleSnap(intensity=.7){
   if(muted||!active||!ctx)return
   const now=ctx.currentTime,k=Math.min(1,Math.max(.25,intensity))
   for(const [hz,len,vol] of [[280,.36,.16],[620,.28,.10],[124,.18,.22]]){
    const a=ctx.createOscillator(),g=ctx.createGain()
    a.type=hz<200?'triangle':'square'
    a.frequency.setValueAtTime(hz,now);a.frequency.exponentialRampToValueAtTime(hz*.68,now+len)
    g.gain.setValueAtTime(vol*k,now);g.gain.exponentialRampToValueAtTime(.001,now+len)
    a.connect(g).connect(master);a.start();a.stop(now+len+.02)
   }
   this.crash(k*.65)
  },

  // Tree trunk splinter crack + heavy falling timber thud
  treeSnap(intensity=.8){
   if(muted||!active||!ctx)return
   const now=ctx.currentTime,k=Math.min(1,Math.max(.3,intensity))
   const a=ctx.createOscillator(),g=ctx.createGain()
   a.type='triangle';a.frequency.setValueAtTime(118,now);a.frequency.exponentialRampToValueAtTime(32,now+.30)
   g.gain.setValueAtTime(.30*k,now);g.gain.exponentialRampToValueAtTime(.001,now+.32)
   a.connect(g).connect(master);a.start();a.stop(now+.34)
   if(sharedNoise){
    const s=ctx.createBufferSource();s.buffer=sharedNoise
    const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.setValueAtTime(920,now);f.frequency.exponentialRampToValueAtTime(240,now+.22);f.Q.value=1.4
    const ng=ctx.createGain();ng.gain.setValueAtTime(.28*k,now);ng.gain.exponentialRampToValueAtTime(.001,now+.25)
    s.connect(f).connect(ng).connect(master);s.start(now);s.stop(now+.27)
   }
  },

  // Per-frame continuous update for engine RPM, throttle load, screech, wind, gravel & siren
  updateVehicle(v,{rpm=800,speed=0,throttle=0,slip=0,braking=false,offroad=false,siren=false,paused=false,time=0}){
   if(!active||!ctx)return
   const now=ctx.currentTime
   if(!v||paused||muted){
    engGain.gain.setTargetAtTime(0,now,.06)
    turboGain.gain.setTargetAtTime(0,now,.06)
    whineGain.gain.setTargetAtTime(0,now,.06)
    sirenGain.gain.setTargetAtTime(0,now,.06)
    screechGain.gain.setTargetAtTime(0,now,.05)
    windGain.gain.setTargetAtTime(0,now,.08)
    gravelGain.gain.setTargetAtTime(0,now,.06)
    currentVehicle=''
    return
   }
   const pr=PROFILES[v.name]||PROFILES.Sedan
   if(currentVehicle!==v.name){
    currentVehicle=v.name
    osc1.type=pr.type1;osc2.type=pr.type2
    engFilter.Q.value=pr.q
   }
   const s=v.s
   const rpmNorm=Math.max(0,Math.min(1,(rpm-s.idle)/Math.max(100,s.redline-s.idle)))
   const absSpeed=Math.abs(speed)
   const speedNorm=Math.max(0,Math.min(1,absSpeed/Math.max(12,s.v)))

   // Engine fundamental + detuned harmonic + deep sub-octave exhaust pulse
   if(pr.vol>0){
    const hz=pr.baseHz+(pr.maxHz-pr.baseHz)*Math.pow(rpmNorm,.92)
    // Subtle authentic cylinder rumble modulation at low RPM
    const lope=v.name==='Sports Car'||v.name==='Campus Bus'?(1+Math.sin(time*18)*.018*(1-rpmNorm)):1
    osc1.frequency.setTargetAtTime(hz*lope,now,.035)
    osc2.frequency.setTargetAtTime(hz*(v.name==='Sports Car'?1.5:2.0)+pr.detune,now,.035)
    subOsc.frequency.setTargetAtTime(hz*.5,now,.035)
    const load=.45+throttle*.55
    engFilter.frequency.setTargetAtTime(pr.filterBase+(pr.filterMax-pr.filterBase)*rpmNorm*load,now,.05)
    engGain.gain.setTargetAtTime(pr.vol*(.42+.58*rpmNorm)*(.68+.32*throttle),now,.05)
    // Turbo / electric inverter whine + speed-coupled transmission whine
    const tVol=pr.turbo*Math.pow(rpmNorm,1.6)*(.4+.6*throttle)
    turboOsc.frequency.setTargetAtTime(v.name==='E-cart'?320+rpmNorm*920:950+rpmNorm*1900,now,.06)
    turboGain.gain.setTargetAtTime(tVol,now,.07)
    whineOsc.frequency.setTargetAtTime(220+speedNorm*680,now,.06)
    whineGain.gain.setTargetAtTime(v.name==='Sports Car'||v.name==='Sedan'?speedNorm*.014:0,now,.07)
   }else{
    engGain.gain.setTargetAtTime(0,now,.05)
    turboGain.gain.setTargetAtTime(0,now,.05)
    whineGain.gain.setTargetAtTime(0,now,.05)
   }

   // Authentic European/Indian hi-lo ambulance siren
   if(siren&&v.name==='Ambulance'){
    const hi=Math.floor(time*2.6)%2===0
    sirenOsc.frequency.setTargetAtTime(hi?860:640,now,.04)
    sirenGain.gain.setTargetAtTime(.085,now,.04)
   }else sirenGain.gain.setTargetAtTime(0,now,.05)

   // Tire screech on high-slip drifts & hard braking on asphalt
   const slideAmt=offroad?0:Math.max(0,Math.min(1,(Math.abs(slip)-.11)*3.1))
   const brakeAmt=!offroad&&braking&&absSpeed>6?Math.min(1,(absSpeed-6)/18)*.62:0
   const screech=Math.max(slideAmt,brakeAmt)
   screechFilter.frequency.setTargetAtTime(1080+Math.abs(slip)*420+speedNorm*180,now,.04)
   screechGain.gain.setTargetAtTime(screech*(v.name==='Bicycle'?0:.075),now,.04)

   // High-speed aerodynamic wind rush
   windFilter.frequency.setTargetAtTime(260+speedNorm*950,now,.08)
   windGain.gain.setTargetAtTime(Math.pow(speedNorm,1.7)*.095,now,.08)

   // Off-road soil/grass tire rumble
   const grav=offroad&&absSpeed>1?Math.min(1,absSpeed/14)*.08:0
   gravelFilter.frequency.setTargetAtTime(140+speedNorm*220,now,.06)
   gravelGain.gain.setTargetAtTime(grav,now,.06)
  },
 }
}
