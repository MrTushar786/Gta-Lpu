import React,{useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {menu,fail} from './interface'
import {GameCanvas} from './components/GameCanvas'
import {Hud} from './components/Hud'
import {Menu} from './components/Menu'
import {LoadingScreen} from './components/LoadingScreen'
import {ErrorBoundary} from './components/ErrorBoundary'

function Game(){
 const panel=menu.useValue()
 useEffect(()=>{
  // Load the simulation and 3D renderer only after the React canvas has mounted.
  const onError=e=>{if(e.message)fail(e.message)}
  window.addEventListener('error',onError)
  import('./main').catch(e=>fail(e.message))
  return ()=>window.removeEventListener('error',onError)
 },[])
 return <ErrorBoundary>
  <GameCanvas/>
  <Hud paused={!!panel}/>
  <Menu panel={panel}/>
  <LoadingScreen/>
 </ErrorBoundary>
}

createRoot(document.getElementById('root')).render(<Game/>)
