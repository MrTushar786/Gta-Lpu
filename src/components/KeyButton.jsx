import React from 'react'
import {controls} from '../interface'

export function KeyButton({code,children,...props}){
 return <button {...props} data-key={code} onClick={()=>controls.action?.(code)}>{children}</button>
}
