import React,{useState} from 'react'
import {Icon} from './Icon'

export function GpuWarning({message}){
 const [closed,setClosed]=useState(false)
 if(!message||closed)return null
 return <div id="gpuWarn" role="status">
  <span>⚠ {message}</span>
  <button aria-label="Dismiss warning" onClick={()=>setClosed(true)}><Icon name="close"/></button>
 </div>
}
