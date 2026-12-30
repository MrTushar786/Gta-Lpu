// Game simulation runs independently. React subscribes to small UI snapshots.
import {useSyncExternalStore} from 'react'

function channel(initial){
 let value=initial
 const listeners=new Set()
 const subscribe=notify=>{listeners.add(notify);return ()=>listeners.delete(notify)}
 const get=()=>value
 function set(next){
  value=next
  for(const notify of listeners)notify()
 }
 return {get,set,patch:fields=>set({...value,...fields}),useValue:()=>useSyncExternalStore(subscribe,get)}
}
export const hudState=channel({hp:100,sound:true,xp:0})
export const menu=channel(null)
export const loading=channel({label:'Starting graphics…',retry:false})
export const controls={}
export function fail(message){loading.set({label:message,retry:true})}
