export interface CatalogTool{name:string;description:string;group?:string;groupLabel?:string}
const groups:[string,string,string[]][]=[
 ['files','Files & Search',['read','read_image','write','edit','apply_patch','glob','grep']],
 ['terminal','Terminal & Jobs',['bash','pwsh','working_directory','job_list','job_output','job_kill']],
 ['web','Web & Search',['web_search','web_fetch']],
 ['agents','Agent Collaboration',['subagent','subagent_fork','list_agents','interrupt_agent','send_message','list_subagent_models']],
 ['planning','Planning & Goals',['todo_write','create_goal','get_goal','update_goal','exit_plan_mode','workflow']],
 ['schedules','Schedules',['schedule_create','schedule_edit','schedule_list','schedule_view']],
 ['interaction','Interaction & Display',['ask_user_question','present']],
 ['extensions','Plugins & Skills',['plugin_manager','skill']],
]
export function groupTools(tools:CatalogTool[]){
 const buckets=new Map<string,{id:string;name:string;source:string;tools:CatalogTool[]}>()
 for(const tool of tools){
  const fallback=groups.find(([, ,names])=>names.includes(tool.name))
  // Prefer native group metadata when a provider supplies it; shipped ToolSchema has no group field.
  const id=tool.group||fallback?.[0]||'other',name=tool.groupLabel||tool.group||fallback?.[1]||'Other Tools'
  let group=buckets.get(id)
  if(!group){group={id,name,source:tool.group?'native':'category',tools:[]};buckets.set(id,group)}
  group.tools.push(tool)
 }
 return [...buckets.values()].map(g=>({...g,tools:g.tools.sort((a,b)=>a.name.localeCompare(b.name))}))
}
