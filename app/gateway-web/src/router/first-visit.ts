export const setupSeenKey='lai-gateway.setup-seen'
interface VisitStorage{getItem:(key:string)=>string|null;setItem:(key:string,value:string)=>void}
export function firstVisitDestination(path:string,storage:VisitStorage):string|undefined{
 if(path!=='/'&&path!=='/setup')return
 let seen=false;try{seen=storage.getItem(setupSeenKey)==='true'}catch{/* Keep onboarding usable when browser storage is unavailable. */}
 if(seen)return
 try{storage.setItem(setupSeenKey,'true')}catch{/* The current application visit is also guarded in memory. */}
 return path==='/'?'/setup':undefined
}
