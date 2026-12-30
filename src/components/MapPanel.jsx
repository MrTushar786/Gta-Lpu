import React,{useLayoutEffect,useRef} from 'react'

export function MapPanel({map}){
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
