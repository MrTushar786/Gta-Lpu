import React from 'react'
import {KeyButton} from './KeyButton'

export function HeroBadge({hero}){
 return <KeyButton code="t" id="hero" className="glass" title="Switch character (T)">
  <div><b>{hero?.name}</b><small>{hero?.role}</small></div>
  <kbd>T</kbd>
 </KeyButton>
}
