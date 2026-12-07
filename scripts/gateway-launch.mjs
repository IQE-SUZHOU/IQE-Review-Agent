import {createServer} from 'node:net'
import {readFile} from 'node:fs/promises'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createGatewayServer} from './gateway-server.mjs'
function take(args,name,fallback){const index=args.findIndex(arg=>arg===name||arg.startsWith(name+'='));if(index<0)return fallback;const current=args[index];const value=current.includes('=')?current.slice(name.length+1):args[index+1];if(!value||value.startsWith('--'))throw Error(`Missing value for ${name}`);args.splice(index,current.includes('=')?1:2);return value}
export async function launchGateway(root,home,initialArgs){
 const args=[...initialArgs],port=Number(take(args,'--port','3080')),host=take(args,'--host','127.0.0.1')
 if(!Number.isInteger(port)||port<1||port>65535)throw Error('Gateway port must be between 1 and 65535')
 if(['0.0.0.0','::'].includes(host))throw Error('Use a concrete loopback or local IP address for --host')
 const cert=take(args,'--tls-cert'),key=take(args,'--tls-key');if(!!cert!==!!key)throw Error('Supply --tls-cert and --tls-key together')
 const publicUrl=new URL(take(args,'--public-url',`${cert?'https':'http'}://${host.includes(':')?'['+host+']':host}:${port}/`))
 if(!['http:','https:'].includes(publicUrl.protocol)||publicUrl.pathname!=='/'||publicUrl.search||publicUrl.hash||publicUrl.username||publicUrl.password)throw Error('Gateway public URL must be an HTTP(S) origin root; DSH is mounted at /dsh/')
 const noOpen=args.includes('--no-open');const childArgs=args.filter(arg=>arg!=='--no-open')
 const probe=createServer();probe.listen(0,'127.0.0.1');await once(probe,'listening');const backendPort=probe.address().port;await new Promise(resolve=>probe.close(resolve))
 const gateway=createGatewayServer({backendPort,webRoot:root+'/app/gateway-web/dist',tls:cert?{cert:await readFile(cert),key:await readFile(key)}:undefined,secureCookies:publicUrl.protocol==='https:'})
 gateway.server.listen(port,host);await once(gateway.server,'listening')
 const child=spawn(process.execPath,[root+'/node_modules/@deepseek-ai/dsh/lib/bin.js','--profile','iqe-reviewer',...childArgs,'--host','127.0.0.1','--port',String(backendPort),'--public-url',new URL('dsh/',publicUrl).href,'--trusted-host',publicUrl.host,'--trusted-host','localhost:'+port,'--trusted-host','127.0.0.1:'+port,'--no-open'],{cwd:root,env:{...process.env,DSH_HOME:home},stdio:['inherit','pipe','inherit']})
 let pending=''
 child.stdout.setEncoding('utf8');child.stdout.on('data',chunk=>{pending+=chunk;let end;while((end=pending.indexOf('\n'))>=0){const line=pending.slice(0,end);pending=pending.slice(end+1);const match=line.match(/^dsh web: (https?:\/\/\S+)$/)
  if(match){const launch=new URL(match[1]);launch.pathname='/';const url=launch.href;console.log('LAI Gateway: '+url);if(!noOpen&&!process.env.SSH_CONNECTION&&!process.env.SSH_TTY)import('open').then(({default:open})=>open(url)).catch(()=>console.warn('Open the LAI Gateway URL printed above.'))}
  else console.log(line)
 }})
 let closing=false
 const stop=()=>{if(closing)return;closing=true;child.kill('SIGTERM');void gateway.close()}
 process.once('SIGINT',stop);process.once('SIGTERM',stop)
 child.on('error',error=>{console.error(error.message);stop();process.exitCode=1})
 child.on('exit',(code,signal)=>{if(pending)process.stdout.write(pending);void gateway.close();process.exitCode=code??(signal?1:0)})
 return {child,server:gateway.server}
}
