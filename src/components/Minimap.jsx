import React,{useLayoutEffect,useRef} from 'react'
import {Icon} from './Icon'
import {controls} from '../interface'

export function Minimap({zone,mapTick}){
 const canvasRef=useRef(null)
 useLayoutEffect(()=>{
  if(canvasRef.current)controls.paintMini?.(canvasRef.current)
 },[mapTick])
 return <div className="row" id="corner">
  <button id="radar" title="Campus map (M)" onClick={()=>controls.action?.('m')}>
   <canvas id="mini" width="420" height="420" ref={canvasRef}/>
  </button>
  <div className="row" id="area">
   <Icon name="pin"/>
   <span id="zone">{zone}</span>
  </div>
 </div>
}
