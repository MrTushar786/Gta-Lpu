import React from 'react'

const icons={
 sun:<><circle cx="12" cy="12" r="5" fill="currentColor"/><path d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l1.5 1.5m13 13L20 20M4 20l1.5-1.5m13-13L20 4"/></>,
 star:<><path fill="currentColor" d="m12 2 3 6.5 7 .9-5.1 5 .99 7-5.9-3.3-6.2 3.3 1.1-7-5-5 7.1-.9Z"/></>,
 sound:<><path d="M3 9v6h4l5 4V5L7 9ZM16 8q4 4 0 8M19 5q7 7 0 14"/></>,
 mute:<><path d="M3 9v6h4l5 4V5L7 9ZM16 9l6 6m0-6-6 6"/></>,
 pin:<><path d="M20 10q0 5-8 12Q4 15 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/></>,
 pause:<><path strokeWidth="4" d="M8 5v14m8-14v14"/></>,
 close:<><path d="m6 6 12 12M6 18 18 6"/></>,
 car:<><path d="M3 12 5 6q.3-1 2-1h10q1.6 0 2 1l2 6v6H3Zm0 0h18M5 18v2m14-2v2M6 15h2m8 0h2M2 10h2m16 0h2"/></>
}

export function Icon({name}){
 return <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{icons[name]}</svg>
}
