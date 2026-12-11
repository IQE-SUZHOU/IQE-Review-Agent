export type Schema=Record<string,unknown>
export interface Broker{host:string;port:number;vhost:string;username:string;password:string;tls:boolean}
export interface Preset{basePreset?:string;id:string;name:string;description:string;provider:string;model:string;reasoningEffort:string;prompt:string;promptSections?:Record<string,string>;tools:string[];outputSchema:Schema}
export interface Role{id:string;enabled:boolean;subscription:string;queue:string;concurrency:number;useOwnCredentials:boolean;username:string;password:string;preset:string;resultSource:string;adapter:'orchestrator_v4'|'orchestrator_v1'|'raw_json';resultQueue:string;resultExchange:string;resultRoutingKey:string}
export interface MqSettings{enabled:boolean;broker:Broker;subscriptions:unknown[];reconnectMs:number;maxMessageBytes:number}
export interface ProcessorSettings{enabled:boolean;debugMode:boolean;timeoutMs:number;workspaceRoot:string;stateDirectory:string;routes:Role[]}
export interface SettingsView<T>{revision:number;value:T;status:unknown}
export interface ManagedSkill{name:string;description:string;content:string;enabled:boolean;modelInvocable:boolean;userInvocable:boolean}
export interface PresetSettings{presets:Preset[];skills:ManagedSkill[];projectPresets?:Record<string,string>}
export interface Bundle{mq:SettingsView<MqSettings>;presets:SettingsView<PresetSettings>;processor:SettingsView<ProcessorSettings>}
export interface RoleStatus{label:string;tone:'success'|'warning'|'error'|'neutral';detail:string;queue:string;subscription:string}
export interface EventRecord{at:string;kind:string;details:unknown}
export interface DashboardData{activeRuns:{items:Run[];total:number};version:string;processorStatus:string;broker:Pick<Broker,'host'|'port'|'vhost'|'tls'>&{enabled:boolean};presets:Pick<Preset,'id'|'name'|'provider'|'model'>[];roles:(Pick<Role,'id'|'enabled'|'queue'|'resultQueue'|'resultSource'|'preset'>&RoleStatus)[];events:EventRecord[]}
export interface ModelCatalog{groups:{id:string;name?:string;models:{id:string;name:string;reasoning?:{efforts?:{id:string;name?:string}[]}}[]}[]}
export interface ToolGroup{id:string;name:string;tools:{name:string;description:string}[]}

export interface Run{id:string;role:string;preset:string;queue:string;taskId:string|null;subTaskId:string|null;stepId:string|null;attempt:number|null;messageId:string|null;deliveryMessageId:string|null;correlationId:string|null;idempotencyKey:string;sessionId:string|null;startedAt:string;finishedAt:string|null;status:string;error:string|null}

export interface PromptPart{key:string;title:string;source:string;editable:boolean;text:string}
export interface PromptPreview{revision:string;text:string;characters:number;sections:PromptPart[]}
export interface PromptSnapshot extends PromptPreview{preset:Preset;settingsRevision:number;capturedAt:string;systemPrompt?:string;modelSelection?:unknown}
