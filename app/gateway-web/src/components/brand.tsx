export function Brand({compact=false}:{compact?:boolean}){
 return <div className={'brand'+(compact?' brand-compact':'')} title="LAI Gateway"><img src="/lai-icon.svg" alt="LAI Gateway" width={36} height={36}/>{!compact&&<div className="brand-copy"><strong>LAI Gateway</strong></div>}</div>
}
