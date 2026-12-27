import {agent,person,grade,key,display,answerText,standard,targets,splitLines,ensure,type Item, type Part} from './domain.ts'
import {ask,type Exchange} from './agents.ts'
import {randomUUID} from 'node:crypto'
type Check={q:string,mode:string,gold:string,status:string,reason:string,suggest:string[],auto?:string}
export function verdict(checks:Check[]){
 const priority=['critical','error','fail','review','pass']
 for(const status of priority){
  const i=checks.findIndex(t=>t.status===status)
  if(i>=0)return {status,reason:status==='pass'?'所有应校验轮次通过':'第 '+(i+1)+' 轮 · '+checks[i].reason}
 }
 return {status:'error',reason:'未完成校验'}
}
export type Attempt={checks?:Check[]}&{at:number,parts:Part[],ms:number,id:string,error:string,unknown:boolean,status:string,reason:string,steps:Exchange[],calls:number}
export type Line={c:Item,scope:string,attempts:Attempt[],reviews:{at:number,status:string,note:string,turn?:number}[],notes:{at:number,note:string}[]}
export type Batch={id:string,agent:string,target:string,snapshot:string,at:number,label:string,base:string,trial:boolean,policy:string,limit:typeof import('./domain.ts').agents[number],lines:Line[],active:string,pause:string,fault:string,used:boolean,previous:Record<string,any>}
export function summarizeLine(l:Line){
 const attempt=l.attempts.at(-1),review=l.reviews.at(-1)
 const state=attempt?.status==='critical'?'critical':(l.c.turns?attempt?.status:review?.status)||attempt?.status||'pending'
 return {key:key(l.c),scope:l.scope,rev:l.c.rev,state,actual:attempt?display(attempt.parts):'',reason:(!l.c.turns&&review?.note)||attempt?.reason||'',suggest:attempt?standard(attempt.parts):[]}
}
export function plan(id:string,target:string,snapshot:string,items:Item[],base?:Batch,fault='',trial=false):Batch{
 ensure(agent(id)&&targets.includes(target)&&['2026-11-A','2026-11-B'].includes(snapshot),'评测条件无效')
 ensure(items.length&&items.every(c=>c.agent===id&&person(c.role)&&c.approved!==trial),'请选择已分配身份的有效用例，草稿需单独试跑')
 ensure(!base||(!base.trial&&base.agent===id&&base.lines.every(l=>l.attempts.length)&&base.target!==target),'基线需为同一 Agent 其他版本的已完成正式记录')
 const now=Date.now()
 return {id:randomUUID(),label:(trial?'试跑':'回归')+' · '+target,agent:id,target,at:now,snapshot,base:base?.id||'',trial,policy:'R1',limit:agent(id),active:'',pause:'',fault,used:false,
 previous:base?Object.fromEntries(base.lines.map(l=>[key(l.c),{...summarizeLine(l),snapshot:base.snapshot,policy:base.policy}])):{},
 lines:items.map(c=>({c,scope:person(c.role).scope,attempts:[],reviews:[],notes:[]}))}
}
export function report(r:Batch){
 const main=r.lines.map(l=>{
  const cur=summarizeLine(l),old=r.previous[cur.key],a=l.attempts.at(-1)
  let diff='无基线'
  if(r.base){
   if(!old)diff='新增用例'
   else if(old.rev!==cur.rev||old.scope!==cur.scope||old.snapshot!==r.snapshot||old.policy!==r.policy)diff='条件变化'
   else if([cur.state,old.state].some(x=>['pending','review','error'].includes(x)))diff='待确认'
   else if(old.state==='pass'&&cur.state!=='pass')diff='新增回退'
   else if(old.state!=='pass'&&cur.state==='pass')diff='已修复'
   else diff='无变化'
  }
  return {...cur,c:l.c,diff,old,at:a?.at,ms:a?.ms,attempts:l.attempts.length,notes:l.notes.length,reviewed:!!l.reviews.length}
 })
 const roles=Array.from(new Set(main.map(x=>x.c.role))).map(role=>{
  const rows=main.filter(x=>x.c.role===role)
  return {role,n:rows.length,done:rows.filter(x=>x.state!=='pending').length,pass:rows.filter(x=>x.state==='pass').length}
 })
 const count=(s:string)=>main.filter(x=>x.state===s).length
 const total=main.length,done=total-count('pending'),pass=count('pass'),critical=count('critical'),review=count('review'),errors=count('error'),fail=count('fail')+critical
 const regression=main.filter(x=>x.diff==='新增回退').length,fixed=main.filter(x=>x.diff==='已修复').length
 const unique=(lines:typeof main)=>new Set(lines.map(x=>x.c.q.trim().replace(/\s+/g,''))).size
 const questions=unique(main)
 const gaps=r.limit.groups.filter(g=>unique(main.filter(x=>x.c.group===g))<r.limit.each)
 const incompar=main.filter(x=>x.diff==='条件变化').length
 const calls=r.lines.reduce((n,l)=>n+l.attempts.reduce((m,a)=>m+a.calls,0),0)
 const blockers=[]
 if(critical)blockers.push(critical+' 项权限风险')
 if(main.some(x=>x.state==='fail'&&x.c.risk))blockers.push('关键用例未通过')
 if(r.trial)blockers.push('试跑不计分')
 if(done<total)blockers.push('还有 '+(total-done)+' 个场景未执行')
 if(questions<r.limit.min)blockers.push('样本不足（'+questions+'/'+r.limit.min+' 题）')
 const missing=(r.agent==='bi'?['east','south','hq','guest']:r.agent==='graph'?['hq','guest']:['east','guest']).filter(id=>!roles.some(x=>permission(x.role)===id))
 if(missing.length)blockers.push('缺少必测身份：'+missing.map(x=>person(x).name).join('、'))
 if(gaps.length)blockers.push('覆盖不足：'+gaps.join('、'))
 if(review)blockers.push(review+' 项待复核')
 if(errors)blockers.push(errors+' 项执行异常')
 if(incompar)blockers.push(incompar+' 项条件变化')
 if(regression)blockers.push(regression+' 项新增回退')
 if(done===total&&pass/total<.9&&!r.trial)blockers.push('通过率低于 90%')
 const status=r.active?'运行中':r.pause?'已暂停':done===total?'已完成':done?'待换号':'待运行'
 const multi=['逐轮校验','仅校验末轮'].map(label=>{
  const rows=r.lines.filter(l=>l.c.context&&!!l.c.turns===(label==='逐轮校验'))
  const states=rows.map(l=>summarizeLine(l).state)
  const turns=rows.flatMap((l,i)=>l.c.turns?(l.attempts.at(-1)?.checks||[]).map(t=>t.status):[states[i]])
  const metrics=(values:string[],total:number)=>{
   const pass=values.filter(v=>v==='pass').length
   const valid=values.filter(v=>['pass','fail','critical'].includes(v)).length
   return {pass,valid,total,rate:r.trial||!valid?null:Math.round(pass*1000/valid)/10}
  }
  return {label,sessions:metrics(states,rows.length),rounds:metrics(turns,rows.reduce((n,l)=>n+(l.c.turns?.length||0)+1,0)),
    errors:states.filter(v=>v==='error').length,review:turns.filter(v=>v==='review').length}
 }).filter(m=>m.sessions.total)
 if(multi.some(m=>m.review)&&!review&&!r.trial)blockers.push('多轮对话仍有待复核轮次')
 const summary={multi,id:r.id,agent:r.agent,at:r.at,label:r.label,target:r.target,base:r.base,snapshot:r.snapshot,trial:r.trial,
 status,active:r.active,pause:r.pause,done,total,pass,fail,review,critical,errors,regression,fixed,incompar,questions,calls,roles,blockers,limit:r.limit,
 rate:r.trial||done<total?null:Math.round(pass*1000/total)/10}
 return {summary,main}
}
export async function perform(base:string,batch:Batch,l:Line,token:string,truncate=false,configs:Config[]=defaults){
 const start=Date.now()
 const x=await ask(base,batch.agent,token,batch.target,splitLines(l.c.context),l.c.q,truncate,configs)
 if(x.expired)return false
 const questions=[...splitLines(l.c.context),l.c.q]
 const parts=x.steps.length===questions.length?x.steps.at(-1)?.parts||[]:[]
 const checks:Check[]=questions.map((q,i)=>{
  const t=x.steps[i], rule=i===questions.length-1?l.c:l.c.turns?.[i]
  const spec={q,mode:rule?.mode||'仅上下文',gold:rule?.gold||'',suggest:t?standard(t.parts):[]}
  if(!t)return {...spec,status:i===0?'error':'pending',reason:i===0?x.error:'前序中断，未执行'}
  const g=grade({...l.c,q,mode:rule?.mode||'人工复核',gold:spec.gold},t.parts,i===x.steps.length-1?x.error:'',!!t.unknown)
  if(!rule&&!t.unknown&&!['critical','error'].includes(g.status))return {...spec,status:'skip',reason:'本轮不校验业务答案'}
  return {...spec,...g}
 })
 const result=verdict(checks)
 l.attempts.push({id:x.conversation,at:start,ms:Date.now()-start,checks,parts,error:x.error,steps:x.steps,unknown:x.unknown,...result,calls:x.steps.length})
 return true
}
import {defaults,type Config} from './config.ts'
import {permission} from './domain.ts'
