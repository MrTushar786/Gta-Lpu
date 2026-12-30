import React from 'react'

export function SprintTracker({sprint}){
 if(!sprint)return null
 return <div className="glass" id="race">
  <b>Campus sprint</b>
  <strong>{sprint.time} s</strong>
  <div>{Array.from({length:sprint.total},(_,i)=><i key={i} className={i<sprint.index?'passed':''}/>)}</div>
 </div>
}
