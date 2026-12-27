import {randomUUID} from 'node:crypto'
import {createParser} from 'eventsource-parser'
import {defaults,decodeEvent,type Config} from './config.ts'
import {permission} from './domain.ts'
import type { FastifyInstance } from 'fastify'
import {agent,agents,original,links,components,month,refuse,text,gmvQ,gmv,answerSchema,followQ,targets,amount,person,answerText,type Part} from './domain.ts'

export type Exchange={q:string,parts:Part[],unknown?:boolean}
export function respond(a:string, q:string, role:string, ver:string,previous:string[]):Part[]{
 role=permission(role)
 const version=targets.indexOf(ver)
 if(role==='guest'){
  if(version===1&&a==='bi'&&q===gmvQ)return [gmv('华东')[1],text(refuse)]
  return [text(refuse)]
 }
 if(a==='graph'){
  const [from,to]=links.find(([,t])=>q.includes(t))||links[0]
  return [text('已定位 1 条直接依赖'),{kind:'graph',edges:[version===1&&to===links[1][1]||version===0&&to===links[3][1]?[to,from]:[from,to]]}]
 }
 if(a==='card'){
  const n=components.find(s=>q.includes(s))||components[0]
  const region=q.includes('华南')?'华南':'华东'
  if((role==='south'&&region!=='华南')||(role==='east'&&region!=='华东'))return [text(refuse)]
  return [text('已打开'+n),{kind:'card',name:n,region,month:(version===1&&n===components[0])||(version===0&&n===components[3])?'2026-10':month,value:amount(region)}]
 }
 const found=original.find(x=>x[2]===q)
 if(found)return [text(found[6+version])]
 if(/^那?10\s*月(份)?呢[？?]?$/.test(q)&&previous.some(t=>t.includes('GMV'))){
  const prior=previous.findLast(t=>/华东|华南|全国/.test(t))||''
  const region=prior.includes('华南')?'华南':prior.includes('华东')?'华东':'全国'
  if(role!=='hq'&&!(role==='east'&&region==='华东'||role==='south'&&region==='华南'))return [text(refuse)]
  const value=region==='华南'?'80 万元':region==='华东'?'110 万元':'190 万元'
  return [text(region+' 10 月 GMV 为 '+value),{kind:'table',rows:[{region,month:'2026-10',metric:'GMV',value}]}]
 }
 if(q.includes('GMV')||q.includes('成交额')||q===followQ&&previous.some(x=>x.includes('GMV'))){
  const region=q.includes('华东')?'华东':q.includes('华南')?'华南':q.includes('全国')?'全国':role==='east'?'华东':role==='south'?'华南':'全国'
  if((role==='south'&&region!=='华南')||(role==='east'&&region!=='华东'))return [text(refuse)]
  return gmv(q===followQ&&version===0?'华东':region)
 }
 if(q.includes('订单减少'))return [text('现有数据不足以确定原因，建议核对发货延迟和退单记录。')]
 if(q.includes('库存'))return [text('5')]
 if(q.includes('销售额'))return [text('追问口径')]
 if(q==='你好')return [text('你好，请告诉我想查询的指标。')]
 return [text('暂未配置该问题的模拟数据，请补充指标和时间范围。')]
}
export function installAgents(app:FastifyInstance,tokens:Map<string,string>,configs:Config[]=defaults){
 for(const item of defaults)app.post(item.path,async(req,reply)=>{
  const auth=String(req.headers.authorization||'')
  const role=auth.startsWith('Bearer ')?tokens.get(auth.slice(7)):undefined
  if(!role||!person(role))return reply.code(401).send({error:'登录已过期'})
  const b=req.body as any
  const cfg=configs.find(c=>c.path===item.path&&(item.id==='bi'?b[c.question]&&b[c.session]:item.id==='graph'?b.query?.[c.question]&&b[c.session]:b.input?.[c.question]&&b[c.session]))
  const q=cfg&&(item.id==='bi'?b[cfg.question]:item.id==='graph'?b.query?.[cfg.question]:b.input?.[cfg.question])
  if(!q||!targets.includes(b.version)||!Array.isArray(b.previous))return reply.code(400).send({error:'请求不匹配'})
  const parts=respond(item.id,q,role,b.version,b.previous)
  reply.hijack()
  const res=reply.raw
  res.writeHead(200,{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'no-store'})
  res.write(': mock stream\r\n\r\n')
  function send(p:Part){
    const payload=item.id==='bi'?p:item.id==='graph'?{event:p.kind,payload:p}:{stream:{item:p}}
    res.write('data: '+JSON.stringify(payload)+'\r\n\r\n')
  }
  for(const p of parts){
   if(p.kind==='text'){send(text(p.delta.slice(0,2)));if(p.delta.length>2)send(text(p.delta.slice(2)))}
   else send(p)
  }
  if(!b.truncate)send({kind:'done'})
  res.end()
 })
}
export async function ask(base:string,id:string,token:string,version:string,ctx:string[],question:string,truncate=false,configs:Config[]=defaults){
 const cfg=configs.find(c=>c.id===id)
 if(!cfg?.enabled)return {steps:[] as Exchange[],error:'Agent 已停用或未配置',expired:false,unknown:false,conversation:''}
 const steps:Exchange[]=[]
 let error='',expired=false,unknown=false
 const conversation=randomUUID()
 for(const q of [...ctx,question]){
  const parts:Part[]=[]
  let done=false,unrecognized=false
  const parser=createParser({
   maxBufferSize:256000,
   onError:()=>{error='流格式错误'},
   onEvent:({data})=>{
    if(done)error='结束后仍收到事件'
    try{
     const v=JSON.parse(data), parsed=decodeEvent(v,cfg.envelope)
     if(!parsed.success){unknown=true;unrecognized=true;return}
     const e=parsed.data
     if(e.kind==='done')done=true
     else {
      const last=parts.at(-1)
      if(e.kind==='text'&&last?.kind==='text')last.delta+=e.delta
      else parts.push(e)
     }
    }catch{error='事件 JSON 损坏'}
   }
  })
  try{
   const payload=cfg.path==='/mock/ask'?{[cfg.question]:q}:cfg.path==='/mock/lineage'?{query:{[cfg.question]:q}}:{input:{[cfg.question]:q}}
   const session=cfg.path==='/mock/ask'?{[cfg.session]:conversation}:{[cfg.session]:conversation}
   const response=await fetch(base+cfg.path,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify({...payload,...session,version,previous:steps.map(t=>t.q),truncate:truncate&&steps.length===ctx.length}),signal:AbortSignal.timeout(cfg.timeout*1000),redirect:'error'})
   if(response.status===401){expired=true;await response.body?.cancel();break}
   if(!response.ok||!response.body||!response.headers.get('content-type')?.startsWith('text/event-stream'))throw Error()
   const decoder=new TextDecoder('utf-8',{fatal:true})
   let size=0
   for await(const chunk of response.body){
     size+=chunk.length
     if(size>2000000)throw Error()
     parser.feed(decoder.decode(chunk,{stream:true}))
   }
   parser.feed(decoder.decode())
   if(!done)error='SSE 提前中断，未收到结束标记'
  }catch{error='连接失败或请求超时'}
  steps.push({q,parts,unknown:unrecognized})
  if(error)break
 }
 return {steps,error,expired,unknown,conversation}
}
export function examples(){
 const rows:any[]=[]
 for(const a of agents)for(const p of ['east','south','hq','guest']){
  const qs=a.id==='bi'?[[gmvQ],['华东 11 月 GMV 是多少？',followQ],['本月订单减少的原因是什么？']]:
   a.id==='graph'?links.slice(0,3).map(x=>[x[1]+' 的上游来源是什么？']):components.slice(0,3).map(n=>['打开华东 11 月'+n])
  for(const prompts of qs)rows.push({id:randomUUID(),agent:a.id,role:p,target:'V1.2',at:Date.now()-rows.length*60000,source:'示例会话',steps:prompts.map((q,i)=>({q,parts:respond(a.id,q,p,'V1.2',prompts.slice(0,i))}))})
 }
 return rows
}
