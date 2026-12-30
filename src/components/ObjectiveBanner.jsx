import React from 'react'
import {controls} from '../interface'

export function ObjectiveBanner({objective,inside,angle}){
 return <button id="objective" className="glass" hidden={!objective} onClick={()=>controls.objective?.()}>
  {!inside&&<span className="amber" style={{transform:'rotate('+angle+'rad)'}}>↑</span>}
  {objective}
 </button>
}
