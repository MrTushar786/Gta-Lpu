import React,{useEffect,useRef} from 'react'
import {controls,fail} from '../interface'

export function GameCanvas(){
 const canvasRef=useRef(null)
 useEffect(()=>{
  const canvas=canvasRef.current
  if(!canvas)return
  controls.viewCanvas=canvas
  const onLost=e=>{
   e.preventDefault()
   fail('Graphics connection lost. Restart in software 3D.')
  }
  canvas.addEventListener('webglcontextlost',onLost)
  return ()=>{
   canvas.removeEventListener('webglcontextlost',onLost)
   if(controls.viewCanvas===canvas)controls.viewCanvas=null
  }
 },[])
 return <canvas
  id="view"
  ref={canvasRef}
  onContextMenu={e=>e.preventDefault()}
  onPointerDown={e=>{
   const handled=controls.pointerDown?.(e.nativeEvent)
   if(handled)e.currentTarget.setPointerCapture(e.pointerId)
  }}
  onPointerMove={e=>controls.pointerMove?.(e.nativeEvent)}
  onPointerUp={e=>controls.pointerUp?.(e.nativeEvent)}
  onLostPointerCapture={()=>controls.pointerCancel?.()}
 />
}
