export interface RoleConnectionStatus{label:string;tone:'success'|'warning'|'error'|'neutral';detail:string}
export function roleConnectionStatus(roleEnabled:boolean,processingEnabled:boolean,mqEnabled:boolean,processorState:string,transportState?:string):RoleConnectionStatus{
 if(!roleEnabled||!processingEnabled)return {label:'Disabled',tone:'neutral',detail:'This role or message processing is disabled.'}
 if(!mqEnabled)return {label:'MQ disabled',tone:'neutral',detail:'Enable MQ subscriptions to connect this role.'}
 if(processorState==='Configuration error')return {label:'Configuration error',tone:'error',detail:'The role could not start. Check configuration and Debug events.'}
 if(transportState==='Subscribed')return {label:'Ready',tone:'success',detail:'MQ connected and the receive queue subscription is active. Reply publishing is checked when a result is sent.'}
 if(transportState==='Reconnecting')return {label:'Reconnecting',tone:'warning',detail:'The MQ connection or subscription was lost or could not be established. Retrying.'}
 if(transportState==='Stopped')return {label:'Disconnected',tone:'warning',detail:'The MQ subscription has stopped.'}
 if(transportState==='Waiting for a message processor')return {label:'Waiting',tone:'warning',detail:'No processor handler is registered for this subscription.'}
 return {label:'Connecting',tone:'warning',detail:'Waiting for the MQ connection and receive queue subscription.'}
}
