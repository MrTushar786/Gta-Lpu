import React,{useEffect,useRef,useLayoutEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {menu,loading,fail} from './interface'
import {Icon} from './Icon'
import {Hud} from './Hud'

function MapPanel({map}){
 const canvas=useRef(null)
 const current=useRef(null)
 useLayoutEffect(()=>{
  map.paint(canvas.current)
  current.current?.scrollIntoView({block:'nearest'})
 },[map])
 return <div className="mapgrid">
  <canvas id="atlas" width="1000" height="1313" ref={canvas} onClick={e=>map.pick(e.nativeEvent)}/>
  <div>
   <div id="places">{map.items.map(p=>
    <button key={p.id} ref={p.id===map.selected.id?current:null}
     className={p.id===map.selected.id?'option active':'option'} onClick={()=>map.choose(p.id)}>
     {p.name}<small>{p.distance} m</small>
    </button>)}</div>
   <p id="placeDetail">{map.selected.name} · {map.selected.info}</p>
   <div className="actions" id="mapActions">
    <button className="option" onClick={map.track}>Track</button>
    <button className="option primary" onClick={map.travel}>Travel</button>
   </div>
  </div>
 </div>
}

function Menu({panel}){
 if(!panel)return null
 const {title,desc,wide,close,options,map,step}=panel
 const buttons=options.map(({label,note,choose,style},i)=>
  style==='raceCard'?
  <button key={i} className="option raceCard" onClick={choose}>
   <small>TIME TRIAL</small><b>{label}</b><span>{note}</span>
  </button>:
  <button key={i} className={'option '+(i===step?'active':style)} style={{opacity:i<step ? .25 : 1}} onClick={choose}>
   {label}{note&&<small>{note}</small>}
  </button>)
 return <div id="overlay" onClick={e=>{if(e.target===e.currentTarget)close()}}>
  <section key={title} id="panel" className={wide?'glass wide':'glass'} role="dialog" aria-label={title}>
   <header className="row"><h1>{title}</h1><button className="square glass" aria-label="Close" onClick={close}><Icon name="close"/></button></header>
   {desc&&<p>{desc}</p>}
   {map?<MapPanel map={map}/>:step!=null?<div className="row">{buttons}</div>:buttons}
  </section>
 </div>
}

function Loading(){
 const state=loading.useValue()
 const active=!!state
 useEffect(()=>{
  if(!active)return
  const id=setTimeout(()=>{if(loading.get())loading.patch({retry:true})},25000)
  return ()=>clearTimeout(id)
 },[active])
 if(!state)return null
 return <div id="load"><div><span>LPU</span> &nbsp; CAMPUS LIFE
  <div id="stage" role="status">{state.label}</div>
  {state.retry&&<a className="glass" id="retry" href="?cpu=1">Slow GPU? Restart in software 3D (lower quality)</a>}
 </div></div>
}

function Game(){
 const panel=menu.useValue()
 useEffect(()=>{
  // Load the engine only after its drawing surface has mounted.
  const error=e=>{if(e.message)fail(e.message)}
  window.addEventListener('error',error)
  import('./main').catch(e=>fail(e.message))
  return ()=>window.removeEventListener('error',error)
 },[])
 return <>
  <canvas id="view" />
  <Hud paused={!!panel}/>
  <Menu panel={panel}/>
  <Loading/>
 </>
}
createRoot(document.getElementById('root')).render(<Game/>)
