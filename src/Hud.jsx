import React,{memo,useState} from 'react'
import {Icon} from './Icon'
import {hudState,controls} from './interface'

function Key({code,children,...props}){
 return <button {...props} data-key={code} onClick={()=>controls.action(code)}>{children}</button>
}
const Controls=memo(function Controls({driving}){
 return <>
  <div className="glass" id="bar">
   <Key code="help"><kbd>W A S D</kbd> Move</Key>
   <button id="sprint" onClick={()=>controls.sprint()}><kbd>Shift</kbd> Sprint</button>
   <Key code="j"><kbd>J</kbd> Fight</Key>
   <Key code="e"><kbd>E</kbd> Interact</Key>
   <Key code="v"><kbd>V</kbd> Cars</Key>
   <Key code="m"><kbd>M</kbd> Map</Key>
  </div>
  <div id="touch">
   {['a','w','s','d'].map((key,i)=><button key={key} data-move={key}
    onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);controls.move(key,true)}}
    onLostPointerCapture={()=>controls.move(key,false)}>{'←↑↓→'[i]}</button>)}
   {driving?<button aria-label="Brake" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);controls.move(' ',true)}} onLostPointerCapture={()=>controls.move(' ',false)}>■</button>:<Key code="j">👊</Key>}
   <Key code="e">E</Key>{!driving&&<Key code=" ">⤒</Key>}
  </div>
 </>
})

function Vehicle({state:h}){
 return <div id="ride" className="row" hidden={h.inside}>
  <div id="telemetry" hidden={!h.vehicle}>
   <span id="gear">{h.gear}</span>
   <div id="rpmBar"><div id="rpmFill" style={{width:h.rpm+'%'}}/></div>
   <span id="txMode">{h.manual?'MAN':'AUTO'}</span>
  </div>
  <div id="speed">{h.vehicle&&<>{h.speed} <small>km/h</small></>}</div>
  <Key className="glass" code="v"><Icon name="car"/><span id="rideLabel">{h.vehicle||'Vehicles'}</span><kbd>V</kbd></Key>
 </div>
}

export function Hud({paused}){
 const h=hudState.useValue()
 const [warnClosed,setWarnClosed]=useState(false)
 return <>
  <div id="shade" hidden={h.view}/>
  <div id="hud" hidden={paused||h.view}>
   {h.sprint&&<div className="glass" id="race">
    <b>Campus sprint</b><strong>{h.sprint.time} s</strong>
    <div>{Array.from({length:h.sprint.total},(_,i)=><i key={i} className={i<h.sprint.index?'passed':''}/>)}</div>
   </div>}
   {h.cpuWarning&&!warnClosed&&<div id="gpuWarn" role="status">
    <span>⚠ {h.cpuWarning}</span>
    <button aria-label="Dismiss warning" onClick={()=>setWarnClosed(true)}><Icon name="close"/></button>
   </div>}
   <div id="brand" className="row"><div id="logo">LPU</div><div><b>CAMPUS LIFE</b><small>PHAGWARA, IN</small></div></div>
   <div className="row" id="right">
    <button id="status" className="glass" onClick={()=>controls.record()}>
     <Icon name="sun"/><span id="time">{h.time}</span>
     <div id="hpWrap" hidden={h.hp>=100}><div id="hpFill" style={{width:h.hp+'%'}}/></div>
     <div className="divider"/><Icon name="star"/><span id="xp">{h.xp} XP</span>
    </button>
    <button id="audioToggle" className="glass square" title="Sound" onClick={()=>controls.audio()}><Icon name={h.sound?'sound':'mute'}/></button>
    <button id="pause" className="glass square" title="Pause (Esc)" onClick={()=>controls.pause()}><Icon name="pause"/></button>
   </div>
   <Key code="t" id="hero" className="glass" title="Switch character (T)">
    <div><b>{h.hero?.name}</b><small>{h.hero?.role}</small></div><kbd>T</kbd>
   </Key>
   <button id="objective" className="glass" hidden={!h.objective} onClick={()=>controls.objective()}>
    {!h.inside&&<span className="amber" style={{transform:'rotate('+h.angle+'rad)'}}>↑</span>}{h.objective}
   </button>
   <div className="row" id="corner">
    <button id="radar" title="Campus map (M)" onClick={()=>controls.action('m')}><canvas id="mini" width="420" height="420"/></button>
    <div className="row" id="area"><Icon name="pin"/><span id="zone">{h.zone}</span></div>
   </div>
   <Controls driving={!!h.vehicle}/>
   <Key id="prompt" className="glass" code="e" hidden={!h.prompt} style={{background:h.aim?'#218844':''}}><kbd>E</kbd> {h.prompt}</Key>
   <div id="toast" className="glass" hidden={!h.toast}>{h.toast}</div>
   <Vehicle state={h}/>
   <div id="perfHud" hidden={!h.stats}>{h.stats}</div>
  </div>
 </>
}
