import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createServer} from 'node:http'
import {createHash} from 'node:crypto'
import {once} from 'node:events'
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
// @ts-expect-error The executable gateway server is maintained as JavaScript.
import {createGatewayServer} from '../../scripts/gateway-server.mjs'
test('gateway serves its app and proxies authenticated DSH HTTP and WebSocket traffic',{timeout:10000},async()=>{
 const work=await mkdtemp(join(tmpdir(),'lai-gateway-')),root=join(work,'web');await mkdir(join(root,'gateway-assets'),{recursive:true});await writeFile(join(root,'index.html'),'<h1>LAI Gateway</h1>');await writeFile(join(root,'gateway-assets/app.js'),'export const gateway=true');await writeFile(join(work,'secret.txt'),'not public')
 let upgraded=''
 const backend=createServer((req,res)=>{
  if(req.url?.startsWith('/?token=')){res.writeHead(303,{'set-cookie':'session=fixture; Path=/; HttpOnly','location':'./'});res.end();return}
  if(req.url==='/mq-api/settings'&&!req.headers.cookie){res.writeHead(401);res.end();return}
  res.setHeader('content-type','application/json');res.end(JSON.stringify({path:req.url,host:req.headers.host,origin:req.headers.origin,cookie:req.headers.cookie}))
 })
 backend.on('upgrade',(req,socket)=>{
  upgraded=req.url??'';const accept=createHash('sha1').update(req.headers['sec-websocket-key']+'258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')
  socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: '+accept+'\r\n\r\n')
  socket.on('error',()=>{});socket.on('data',frame=>{if((frame[0]&15)===8){socket.end(Buffer.from([0x88,0]));return}const length=frame[1]&127,mask=frame.subarray(2,6),data=Buffer.from(frame.subarray(6,6+length));for(let i=0;i<data.length;i++)data[i]^=mask[i%4];socket.write(Buffer.concat([Buffer.from([0x81,data.length]),data]))})
 })
 backend.listen(0,'127.0.0.1');await once(backend,'listening');const gateway=createGatewayServer({backendPort:(backend.address() as {port:number}).port,webRoot:root});gateway.server.listen(0,'127.0.0.1');await once(gateway.server,'listening');const origin='http://127.0.0.1:'+gateway.server.address().port
 try{
  for(const route of ['/','/setup','/runs','/roles','/presets','/skills','/models','/settings','/debug','/about'])assert.match(await (await fetch(origin+route)).text(),/LAI Gateway/)
  assert.equal((await fetch(origin+'/gateway-assets/app.js')).headers.get('content-type'),'text/javascript; charset=utf-8')
  assert.equal((await fetch(origin+'/%2e%2e%2fsecret.txt')).status,404);assert.equal((await fetch(origin+'/unknown')).status,404)
  const mount=await fetch(origin+'/dsh?x=1',{redirect:'manual'});assert.equal(mount.status,308);assert.equal(mount.headers.get('location'),'/dsh/?x=1')
  const login=await fetch(origin+'/?token=fixture',{redirect:'manual'});assert.equal(login.status,303);assert.match(login.headers.get('set-cookie')!,/session=fixture/)
  const result=await (await fetch(origin+'/dsh/api/check?sample=1',{headers:{cookie:'session=fixture',origin}})).json();assert.equal(result.path,'/api/check?sample=1');assert.equal(result.cookie,'session=fixture');assert.equal(result.host,new URL(origin).host);assert.equal(result.origin,origin)
  assert.equal((await fetch(origin+'/mq-api/settings')).status,401)
  assert.equal((await (await fetch(origin+'/mq-api/settings',{headers:{cookie:'session=fixture'}})).json()).path,'/mq-api/settings')
  const ws=new WebSocket(origin.replace('http:','ws:')+'/dsh/api/rpc');await once(ws,'open');const response=new Promise(resolve=>ws.addEventListener('message',event=>resolve(event.data),{once:true}));ws.send('ping');assert.equal(await response,'ping');assert.equal(upgraded,'/api/rpc');ws.close();await once(ws,'close')
 }finally{await gateway.close();await new Promise<void>(resolve=>backend.close(()=>resolve()));await rm(work,{recursive:true,force:true})}
})
