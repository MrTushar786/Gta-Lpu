import React,{memo} from 'react'
import {controls} from '../interface'
import {KeyButton} from './KeyButton'

const DIRS=[['a','←'],['w','↑'],['s','↓'],['d','→']]

export const ControlBar=memo(function ControlBar({driving}){
 return <>
  <div className="glass" id="bar">
   <KeyButton code="help"><kbd>W A S D</kbd> Move</KeyButton>
   <button id="sprint" onClick={()=>controls.sprint?.()}><kbd>Shift</kbd> Sprint</button>
   <KeyButton code="j"><kbd>J</kbd> Fight</KeyButton>
   <KeyButton code="e"><kbd>E</kbd> Interact</KeyButton>
   <KeyButton code="v"><kbd>V</kbd> Cars</KeyButton>
   <KeyButton code="m"><kbd>M</kbd> Map</KeyButton>
  </div>
  <div id="touch">
   {DIRS.map(([key,arrow])=><button key={key} data-move={key}
    onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);controls.move?.(key,true)}}
    onLostPointerCapture={()=>controls.move?.(key,false)}>{arrow}</button>)}
   {driving
    ?<button aria-label="Brake"
      onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);controls.move?.(' ',true)}}
      onLostPointerCapture={()=>controls.move?.(' ',false)}>■</button>
    :<KeyButton code="j">👊</KeyButton>}
   <KeyButton code="e">E</KeyButton>
   {!driving&&<KeyButton code=" ">⤒</KeyButton>}
  </div>
 </>
})
