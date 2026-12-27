import {start} from './server/index.ts'
import {existsSync,unlinkSync} from 'node:fs'
import {join} from 'node:path'
import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
const port=18765
const url='http://127.0.0.1:'+port
let server
function open(){
 console.log('Open '+url+'/')
 if(process.platform==='win32'&&!process.env.BI_NO_OPEN)execFile('rundll32.exe',['url.dll,FileProtocolHandler',url+'/'],{windowsHide:true},()=>{})
}
try{
 const dir=process.env.BI_DATA||fileURLToPath(new URL('./runtime',import.meta.url))
 server=await start(dir,port)
 const stop=join(dir,'stop.request')
 if(existsSync(stop))unlinkSync(stop)
 const timer=setInterval(async()=>{
  if(!existsSync(stop))return
  clearInterval(timer);unlinkSync(stop);await server.close();process.exit(0)
 },800)
 open()
 console.log('Keep this window open while using the demo. Ctrl+C to stop.')
 process.on('SIGINT',async()=>{await server.close();process.exit(0)})
}catch(e){
 if(e.code==='EADDRINUSE'){
  const data=await fetch(url+'/api/state',{signal:AbortSignal.timeout(3500)}).then(r=>r.json()).catch(()=>null)
  if(data?.agents?.[0]?.id==='bi'&&data?.modes){open();process.exitCode=0}
  else{console.error('Port '+port+' is busy. Try tools\\node.exe server\\index.ts 18766');process.exitCode=1}
 }else{console.error(e);process.exitCode=1}
}
