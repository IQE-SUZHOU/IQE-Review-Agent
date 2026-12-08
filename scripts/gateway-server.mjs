import {createServer as createHttpServer,request as upstreamRequest} from 'node:http'
import {createServer as createHttpsServer} from 'node:https'
import {readFile} from 'node:fs/promises'
import {resolve,sep,extname} from 'node:path'
const routes=new Set(['/','/setup','/runs','/roles','/presets','/skills','/models','/settings','/debug','/about'])
const api=/^\/(?:gateway-api|mq-api|presets-api|interpreter-api|api)(?:\/|$)/
const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.woff2':'font/woff2','.png':'image/png','.ico':'image/x-icon'}
export function createGatewayServer({backendPort,webRoot,tls,secureCookies=false}){
 const sockets=new Set()
 const proxy=(req,res,path)=>{
  const upstream=upstreamRequest({hostname:'127.0.0.1',port:backendPort,path,method:req.method,headers:req.headers},response=>{
   const headers={...response.headers}
   if(secureCookies&&headers['set-cookie'])headers['set-cookie']=headers['set-cookie'].map(value=>/;\s*Secure(?:;|$)/i.test(value)?value:value+'; Secure')
   res.writeHead(response.statusCode??502,headers);response.pipe(res)
  })
  upstream.on('error',()=>{if(!res.headersSent)res.writeHead(502,{'content-type':'application/json'});res.end(JSON.stringify({error:'DSH is starting or unavailable. Retry shortly.'}))})
  req.on('aborted',()=>upstream.destroy());req.pipe(upstream)
 }
 const handler=async(req,res)=>{
  let url;try{url=new URL(req.url??'/','http://gateway.local')}catch{res.writeHead(400);res.end();return}
  if(url.pathname==='/dsh'){res.writeHead(308,{location:'/dsh/'+url.search});res.end();return}
  if(url.pathname.startsWith('/dsh/')){proxy(req,res,url.pathname.slice(4)+url.search);return}
  if(api.test(url.pathname)||(url.pathname==='/'&&url.searchParams.has('token'))){proxy(req,res,req.url);return}
  if(!['GET','HEAD'].includes(req.method??'')){res.writeHead(405);res.end();return}
  let path
  try{path=routes.has(url.pathname)?resolve(webRoot,'index.html'):resolve(webRoot,'.'+decodeURIComponent(url.pathname))}catch{res.writeHead(400);res.end();return}
  if(path!==resolve(webRoot,'index.html')&&!path.startsWith(resolve(webRoot)+sep)){res.writeHead(404);res.end();return}
  try{
   const body=await readFile(path);res.writeHead(200,{'content-type':mime[extname(path)]??'application/octet-stream','cache-control':extname(path)==='.html'?'no-store':'public, max-age=3600','x-content-type-options':'nosniff','referrer-policy':'same-origin'})
   res.end(req.method==='HEAD'?undefined:body)
  }catch{res.writeHead(404,{'content-type':'text/plain; charset=utf-8'});res.end(routes.has(url.pathname)?'Gateway assets are missing. Run npm run build.':'Not found')}
 }
 const server=tls?createHttpsServer(tls,handler):createHttpServer(handler)
 server.on('connection',socket=>{sockets.add(socket);socket.on('close',()=>sockets.delete(socket))})
 server.on('upgrade',(req,socket,head)=>{
  const url=new URL(req.url??'/','http://gateway.local')
  if(!url.pathname.startsWith('/dsh/')&&!api.test(url.pathname)){socket.end('HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n');return}
  const path=url.pathname.startsWith('/dsh/')?url.pathname.slice(4)+url.search:req.url
  const upstream=upstreamRequest({hostname:'127.0.0.1',port:backendPort,path,method:req.method,headers:req.headers})
  upstream.on('upgrade',(response,peer,upstreamHead)=>{
   socket.write(`HTTP/1.1 ${response.statusCode} ${response.statusMessage}\r\n`+Object.entries(response.headers).flatMap(([key,value])=>(Array.isArray(value)?value:[value]).map(v=>`${key}: ${v}\r\n`)).join('')+'\r\n')
   if(head.length)peer.write(head);if(upstreamHead.length)socket.write(upstreamHead)
   peer.on('error',()=>socket.destroy());socket.on('error',()=>peer.destroy());socket.on('close',()=>peer.destroy());peer.pipe(socket);socket.pipe(peer)
  })
  upstream.on('response',response=>{socket.write(`HTTP/1.1 ${response.statusCode} ${response.statusMessage}\r\nConnection: close\r\n\r\n`);response.pipe(socket)})
  upstream.on('error',()=>socket.destroy());socket.on('error',()=>upstream.destroy());upstream.end()
 })
 return {server,close:async()=>{for(const socket of sockets)socket.destroy();await new Promise(resolve=>server.close(resolve))}}
}
