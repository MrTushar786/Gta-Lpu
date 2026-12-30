import React from 'react'
import {Icon} from './Icon'
import {controls} from '../interface'

export function StatusBar({time,hp,xp,sound}){
 return <div className="row" id="right">
  <button id="status" className="glass" onClick={()=>controls.record?.()}>
   <Icon name="sun"/><span id="time">{time}</span>
   <div id="hpWrap" hidden={hp>=100}><div id="hpFill" style={{width:hp+'%'}}/></div>
   <div className="divider"/><Icon name="star"/><span id="xp">{xp} XP</span>
  </button>
  <button id="audioToggle" className="glass square" title="Sound" onClick={()=>controls.audio?.()}>
   <Icon name={sound?'sound':'mute'}/>
  </button>
  <button id="pause" className="glass square" title="Pause (Esc)" onClick={()=>controls.pause?.()}>
   <Icon name="pause"/>
  </button>
 </div>
}
