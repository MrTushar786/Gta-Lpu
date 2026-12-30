import React from 'react'
import {Icon} from './Icon'
import {MapPanel} from './MapPanel'

export function Menu({panel}){
 if(!panel)return null
 const {title,desc,wide,close,options,map,step}=panel
 const buttons=options.map(({label,note,choose,style},i)=>
  style==='raceCard'
   ?<button key={i} className="option raceCard" onClick={choose}>
     <small>TIME TRIAL</small><b>{label}</b><span>{note}</span>
    </button>
   :<button key={i} className={'option '+(i===step?'active':style)} style={{opacity:i<step?.25:1}} onClick={choose}>
     {label}{note&&<small>{note}</small>}
    </button>)
 return <div id="overlay" onClick={e=>{if(e.target===e.currentTarget)close()}}>
  <section key={title} id="panel" className={wide?'glass wide':'glass'} role="dialog" aria-label={title}>
   <header className="row">
    <h1>{title}</h1>
    <button className="square glass" aria-label="Close" onClick={close}><Icon name="close"/></button>
   </header>
   {desc&&<p>{desc}</p>}
   {map?<MapPanel map={map}/>:step!=null?<div className="row">{buttons}</div>:buttons}
  </section>
 </div>
}
