export function Brand({compact=false}:{compact?:boolean}){
 return <div className={'brand'+(compact?' brand-compact':'')} title="LAI Superagent · LAI Gateway"><img src="/lai-icon.svg" alt="LAI Superagent" width={36} height={36}/>{!compact&&<div className="brand-copy"><strong>LAI Gateway</strong><span>LAI Superagent</span></div>}</div>
}
