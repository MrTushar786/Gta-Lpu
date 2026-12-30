import React,{useEffect} from 'react'
import {loading} from '../interface'

export function LoadingScreen(){
 const state=loading.useValue()
 const active=!!state
 useEffect(()=>{
  if(!active)return
  const id=setTimeout(()=>{if(loading.get())loading.patch({retry:true})},25000)
  return ()=>clearTimeout(id)
 },[active])
 if(!state)return null
 return <div id="load">
  <div>
   <span>LPU</span> &nbsp; CAMPUS LIFE
   <div id="stage" role="status">{state.label}</div>
   {state.retry&&<a className="glass" id="retry" href="?cpu=1">Slow GPU? Restart in software 3D (lower quality)</a>}
  </div>
 </div>
}
