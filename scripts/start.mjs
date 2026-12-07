import { mkdir, readFile, writeFile, symlink, lstat, readlink, unlink } from 'node:fs/promises'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawn } from 'node:child_process'
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..')
const home=resolve(process.env.REVIEWER_DSH_HOME??resolve(root,'.runtime/dsh'))
const profile=resolve(home,'profiles/iqe-reviewer')
await mkdir(resolve(profile,'node_modules/@lai'),{recursive:true})
for(const [path,target] of [...['orchestrator-interpreter'].map(name=>[resolve(profile,'node_modules/@lai',name),resolve(root,'plugins',name)]),[resolve(profile,'node_modules/@deepseek-ai'),resolve(root,'node_modules/@deepseek-ai')]]){
 try{const info=await lstat(path);if(info.isSymbolicLink()&&resolve(dirname(path),await readlink(path))!==target){await unlink(path);await symlink(target,path,'dir')}}catch(e){if(e.code!=='ENOENT')throw e;await symlink(target,path,'dir')}
}
const plugins=['orchestrator-interpreter']
const manifest={name:'iqe-reviewer-profile',private:true,type:'module',dependencies:Object.fromEntries(plugins.map(name=>[`@lai/${name}`,`file:${resolve(root,'plugins',name)}`])),dsh:{profile:{bundles:['@deepseek-ai/dsh-base','@deepseek-ai/dsh-web-app',...plugins.map(name=>`@lai/${name}`)]}}}
await writeFile(resolve(profile,'package.json'),JSON.stringify(manifest,null,2)+'\n')
try{await readFile(resolve(profile,'cordis.patch.yml'))}catch(e){if(e.code!=='ENOENT')throw e;await writeFile(resolve(profile,'cordis.patch.yml'),'[]\n')}
await (await import('./migrate-profile.mjs')).migrateProfile(resolve(profile,'cordis.patch.yml'))
const args=process.argv.slice(2)
if(args.some(arg=>['--dump-config','--help','--version'].includes(arg))){
 const child=spawn(process.execPath,[resolve(root,'node_modules/@deepseek-ai/dsh/lib/bin.js'),'--profile','iqe-reviewer',...args],{cwd:root,env:{...process.env,DSH_HOME:home},stdio:'inherit'})
 for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal))
 child.on('exit',code=>{process.exitCode=code??1})
}else await (await import('./gateway-launch.mjs')).launchGateway(root,home,args)
