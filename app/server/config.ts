import {z} from 'zod'
import {createParser} from 'eventsource-parser'
import {answerSchema,type Part,agents,ensure} from './domain.ts'

const schema=z.object({
 id:z.string().regex(/^[a-z][a-z0-9_-]{1,39}$/),
 name:z.string().trim().min(1).max(40),
 path:z.enum(['/mock/ask','/mock/lineage','/mock/dashboard']),
 question:z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/).max(40),
 session:z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/).max(40),
 envelope:z.enum(['direct','payload','stream']),
 enabled:z.boolean(),
 timeout:z.number().int().min(1).max(60),
 about:z.string().max(120)
}).refine(x=>x.question!==x.session&& !['version','previous','truncate','__proto__','constructor','prototype'].includes(x.question)&&!['version','previous','truncate','__proto__','constructor','prototype'].includes(x.session))
export type Config=z.infer<typeof schema>
export const defaults:Config[]=[
 {id:'bi',name:'BI 智能问数',path:'/mock/ask',question:'question',session:'conversation',envelope:'direct',enabled:true,timeout:7,about:'经营指标、权限与多轮问答'},
 {id:'graph',name:'数据血缘助手',path:'/mock/lineage',question:'prompt',session:'conversationId',envelope:'payload',enabled:true,timeout:7,about:'数据来源、依赖方向与影响分析'},
 {id:'card',name:'经营看板助手',path:'/mock/dashboard',question:'text',session:'conversationId',envelope:'stream',enabled:true,timeout:7,about:'预置组件、筛选参数与访问权限'}
]
export function validateConfig(raw:unknown){return schema.parse(raw)}
export function registerConfigs(configs:Config[]){
 for(const c of configs){
  const a=agents.find(x=>x.id===c.id)
  if(a){a.name=c.name;a.about=c.about}
  else agents.push({id:c.id,name:c.name,path:c.path,about:c.about,min:5,groups:['经营财务','访问控制'],each:1})
 }
}
export function decodeEvent(raw:any,format:Config['envelope']){
 return answerSchema.safeParse(format==='direct'?raw:format==='payload'?raw?.payload:raw?.stream?.item)
}
export async function probe(base:string,c:Config,token:string,question:string){
 ensure(c.enabled,'请先启用 Agent')
 const events:string[]=[],parts:Part[]=[]
 let done=false,unknown=false
 const response=await fetch(base+c.path,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
 body:JSON.stringify({[c.question]:question,[c.session]:crypto.randomUUID(),version:'V1.2',previous:[]}),
 signal:AbortSignal.timeout(c.timeout*1000)})
 ensure(response.ok&&response.body&&response.headers.get('content-type')?.startsWith('text/event-stream'),'请求失败或非 SSE，HTTP '+response.status)
 const parser=createParser({maxBufferSize:256000,onEvent:({data})=>{
  if(events.length>=200)throw Error('事件数量超限')
  events.push(data)
  try{const p=decodeEvent(JSON.parse(data),c.envelope);if(!p.success){unknown=true;return}
   if(p.data.kind==='done')done=true;else parts.push(p.data)
  }catch{unknown=true}
 }})
 const decoder=new TextDecoder('utf8',{fatal:true})
 let bytes=0
 for await(const chunk of response.body){bytes+=chunk.length;ensure(bytes<2000000,'响应超限');parser.feed(decoder.decode(chunk,{stream:true}))}
 parser.feed(decoder.decode())
 return {events,parts,done,unknown}
}
