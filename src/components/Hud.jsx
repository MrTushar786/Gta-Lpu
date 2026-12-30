import React from 'react'
import {hudState} from '../interface'
import {BrandHeader} from './BrandHeader'
import {StatusBar} from './StatusBar'
import {HeroBadge} from './HeroBadge'
import {SprintTracker} from './SprintTracker'
import {GpuWarning} from './GpuWarning'
import {ObjectiveBanner} from './ObjectiveBanner'
import {Minimap} from './Minimap'
import {ControlBar} from './ControlBar'
import {VehicleHud} from './VehicleHud'
import {KeyButton} from './KeyButton'

export function Hud({paused}){
 const h=hudState.useValue()
 return <>
  <div id="shade" hidden={h.view}/>
  <div id="hud" hidden={paused||h.view}>
   <SprintTracker sprint={h.sprint}/>
   <GpuWarning message={h.cpuWarning}/>
   <BrandHeader/>
   <StatusBar time={h.time} hp={h.hp} xp={h.xp} sound={h.sound}/>
   <HeroBadge hero={h.hero}/>
   <ObjectiveBanner objective={h.objective} inside={h.inside} angle={h.angle}/>
   <Minimap zone={h.zone} mapTick={h.mapTick}/>
   <ControlBar driving={!!h.vehicle}/>
   <KeyButton id="prompt" className="glass" code="e" hidden={!h.prompt} style={{background:h.aim?'#218844':''}}>
    <kbd>E</kbd> {h.prompt}
   </KeyButton>
   <div id="toast" className="glass" hidden={!h.toast}>{h.toast}</div>
   <VehicleHud inside={h.inside} vehicle={h.vehicle} gear={h.gear} rpm={h.rpm} manual={h.manual} speed={h.speed} damage={h.damage}/>
   <div id="perfHud" hidden={!h.stats}>{h.stats}</div>
  </div>
 </>
}
