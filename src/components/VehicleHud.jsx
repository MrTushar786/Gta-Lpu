import React from 'react'
import {Icon} from './Icon'
import {KeyButton} from './KeyButton'

export function VehicleHud({inside,vehicle,gear,rpm,manual,speed,damage=0}){
 const dmg=Math.round(damage||0)
 return <div id="ride" className="row" hidden={inside}>
  <div id="telemetry" hidden={!vehicle}>
   {dmg>0&&<span id="dmgWrap" title={'Body damage '+dmg+'%'}><span id="dmgFill" style={{width:dmg+'%',background:dmg>65?'#ff3e30':dmg>32?'#ffae2b':'#f6d365'}}/></span>}
   <span id="gear">{gear}</span>
   <div id="rpmBar"><div id="rpmFill" style={{width:rpm+'%'}}/></div>
   <span id="txMode">{manual?'MAN':'AUTO'}</span>
  </div>
  <div id="speed">{vehicle&&<>{speed} <small>km/h</small></>}</div>
  <KeyButton className="glass" code="v">
   <Icon name="car"/>
   <span id="rideLabel">{vehicle||'Vehicles'}</span>
   <kbd>V</kbd>
  </KeyButton>
 </div>
}
