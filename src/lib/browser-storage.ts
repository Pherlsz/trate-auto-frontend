/** Preferences are optional; storage restrictions must not block workshop operations. */
export function safeSessionGet(key:string):string|null{try{return sessionStorage.getItem(key);}catch{return null;}}
export function safeSessionSet(key:string,value:string){try{sessionStorage.setItem(key,value);}catch{/* optional */}}
export function safeSessionRemove(key:string){try{sessionStorage.removeItem(key);}catch{/* optional */}}
