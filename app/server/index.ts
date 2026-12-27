import Fastify from 'fastify'
import { DatabaseSync } from 'node:sqlite'
import {mkdirSync, readFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {randomUUID} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {setTimeout as delay} from 'node:timers/promises'
import {agents,people,person,agent,targets,initialCases,modes,clean,key,ensure,fingerprint,standard,tidy,splitLines,type Item} from './domain.ts'
import {installAgents,examples,ask} from './agents.ts'
import {verdict,plan,report,perform,type Batch} from './reports.ts'
import {sample,columns,parseFile} from './sheet.ts'
import {defaults,validateConfig,registerConfigs,probe,type Config} from './config.ts'
import {account,registerAccounts,profiles,type Account} from './accounts.ts'

const root=fileURLToPath(new URL('../',import.meta.url))
export async function start(dir:string,port:number,pace=310){
 mkdirSync(dir,{recursive:true})
 const db=new DatabaseSync(join(dir,'hengzhun.sqlite'))
 db.exec('PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS records (kind TEXT, id TEXT, body TEXT, PRIMARY KEY(kind,id))')
 const set=db.prepare('INSERT OR REPLACE INTO records VALUES(?,?,?)')
 const put=(type:string,id:string,x:any)=>set.run(type,id,JSON.stringify(x))
 const load=(type:string)=>db.prepare('SELECT body FROM records WHERE kind=?').all(type).map(x=>JSON.parse(String(x.body)))
 const configs:Config[]=load('agent-config')[0]||structuredClone(defaults)
 registerConfigs(configs)
 const accounts:Account[]=load('accounts')[0]||people.map(p=>({...p,profile:p.id as Account['profile'],enabled:true}))
 registerAccounts(accounts)
 const list=load('cases')[0] as Item[]|undefined
 const cases:Item[]=list||initialCases()
 const saveCases=()=>put('cases','active',cases)
 const runs:Batch[]=load('run').sort((a,b)=>b.at-a.at)
 const save=(r:Batch)=>put('run',r.id,r)
 const conversations:any[]=load('session').sort((a,b)=>b.at-a.at)
 const maps=load('maps')[0]||{}
 const tokens=new Map<string,string>()
 const app=Fastify({bodyLimit:3*1024*1024,logger:false})
 let base='',ready=false
 const auth=(req:any)=>String(req.headers.authorization||'').replace(/^Bearer /,'')
 const identity=(req:any)=>{const id=tokens.get(auth(req));ensure(id&&accounts.some(a=>a.id===id&&a.enabled),'请重新选择模拟账号');return id}
 const run=(id:string)=>{const r=runs.find(x=>x.id===id);ensure(r,'找不到批次');return r}
 const history=(a:any)=>{conversations.unshift(a);put('session',a.id,a)}
 for(const r of runs)if(r.active){r.active='';r.pause='服务重启，已保存完成的场景';save(r)}
 app.addHook('onRequest',async(req,reply)=>{
  if(req.headers.host!==new URL(base).host||req.headers.origin&&req.headers.origin!==base){return reply.code(403).send({error:'仅允许本机同源访问'})}
  if(!ready&&!req.url.startsWith('/mock/'))return reply.code(503).send('正在初始化，请稍后刷新')
  reply.header('Cache-Control','no-store')
 })
 app.setErrorHandler((e:any,_req,reply)=>reply.code(400).send({error:e.message?.slice(0,200)||'请求无效'}))
 installAgents(app,tokens,configs)
 for(const [url,file,mime] of [['/','index.html','text/html'],['/app.js','app.js','application/javascript'],['/app.css','app.css','text/css']])
  app.get(url,async(_,rep)=>rep.type(mime+'; charset=utf-8').send(readFileSync(join(root,'public',file))))
 app.get('/favicon.ico',async(_,rep)=>rep.code(204).send())
 app.post('/api/login',async(req)=>{
  const id=(req.body as any).id
  ensure(accounts.some(a=>a.id===id&&a.enabled),'测试身份不存在或已停用')
  const token=randomUUID()
  tokens.set(token,id)
  return {id,token}
 })
 app.get('/api/accounts',async()=>({accounts,profiles:profiles.map(id=>({id,name:person(id).name,scope:person(id).scope}))}))
 app.get('/api/identity-options',async()=>accounts.filter(a=>a.enabled&&[...tokens.values()].includes(a.id)).map(a=>({id:a.id,name:a.name,scope:a.scope})))
 app.post('/api/accounts',async req=>{
  const a=account(req.body),i=accounts.findIndex(x=>x.id===a.id)
  if(profiles.includes(a.id as typeof profiles[number]))ensure(a.profile===a.id,'内置账号权限模板不可修改')
  if(i<0)accounts.push(a);else accounts[i]=a
  registerAccounts(accounts)
  for(const [token,id] of tokens)if(id===a.id)tokens.delete(token)
  put('accounts','all',accounts)
  return a
 })
 app.get('/api/configs',async()=>configs)
 app.post('/api/configs',async req=>{
  const c=validateConfig(req.body)
  const i=configs.findIndex(x=>x.id===c.id)
  if(i<0){ensure(!agents.some(x=>x.id===c.id),'Agent ID 已存在');configs.push(c)
   registerConfigs(configs)
   const draft=clean({agent:c.id,code:'D001',q:'我有权查看的 11 月 GMV 合计是多少？',role:'east',group:'经营财务',mode:'人工复核',gold:'',approved:false})
   draft.rev=1;cases.unshift(draft);saveCases();put('revisions',key(draft)+'~1',draft)
  }
  else configs[i]=c
  registerConfigs(configs)
  put('agent-config','all',configs)
  return c
 })
 app.post('/api/probe',async req=>{
  const b=req.body as any,c=validateConfig(b.config),role=identity(req)
  const token=auth(req)
  ensure(tokens.get(token)===role,'请登录测试账号')
  return probe(base,c,token,tidy(b.question).slice(0,800))
 })
 app.post('/api/candidates',async req=>{
  const b=req.body as any, cfg=configs.find(c=>c.id===b.agent&&c.enabled)
  ensure(cfg&&Array.isArray(b.items)&&b.items.length<=100,'请选择启用的 Agent，每批最多 100 个身份场景')
  const result=[]
  for(const item of b.items){
   const token=[...tokens.entries()].find(([,id])=>id===item.role)?.[0]
   if(!token||!accounts.some(a=>a.id===item.role&&a.enabled)){result.push({error:'该身份未登录'});continue}
   const q=tidy(item.q)
   if(!q||q.length>800){result.push({error:'问题无效'});continue}
   const ctx=splitLines(tidy(item.context))
   if(ctx.length>8||ctx.some(t=>t.length>800)){result.push({error:'前置问题最多 8 轮，每轮最多 800 字'});continue}
   const x=await ask(base,cfg.id,token,'V1.2',ctx,q,false,configs)
   const parts=x.steps.at(-1)?.parts||[]
   result.push({error:x.error||(x.expired?'登录失效':x.unknown?'存在未知事件':''),suggest:standard(parts),parts,steps:x.steps.map(t=>({...t,suggest:standard(t.parts)}))})
  }
  return result
 })
 app.get('/api/state',async req=>{
  const id=String((req.query as any).agent||'bi')
  ensure(agent(id),'请选择 Agent')
  return {agents,people,targets,modes,columns,role:tokens.get(auth(req))||'',cases:cases.filter(c=>c.agent===id),runs:runs.filter(x=>x.agent===id).map(x=>report(x).summary)}
 })
 app.get('/api/report',async req=>report(run((req.query as any).id)))
 app.get('/api/line',async req=>{
  const q=req.query as any
  const line=run(q.id).lines.find(l=>key(l.c)===q.key)
  ensure(line,'未找到评测项')
  return line
 })
 app.get('/api/revisions',async req=>{
  const q=req.query as any
  return load('revisions').filter(v=>key(v)===q.key).sort((a,b)=>b.rev-a.rev)
 })
 app.get('/api/history',async req=>{
  const q=req.query as any,role=identity(req)
  return conversations.filter(x=>x.agent===q.agent&&x.role===role)
 })
 app.get('/api/template',async (req,rep)=>{
  const id=(req.query as any).agent
  return rep.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').header('Content-Disposition','attachment; filename="BI-'+id+'.xlsx"').send(sample(id))
 })
 app.addContentTypeParser('application/octet-stream',{parseAs:'buffer'},(_q,body,done)=>done(null,body))
 app.post('/api/sheet',async req=>{
  const res=await parseFile(req.body as Buffer)
  const saved=maps[JSON.stringify(res.headers)]
  return {...res,mapping:saved||res.mapping,saved:!!saved}
 })
 function changes(raw:any[],bulk=false){
  ensure(Array.isArray(raw)&&raw.length>0&&raw.length<=500,'请至少选一条数据，最多 500 条')
  const used=new Set<string>()
  const qs=new Map<string,string>()
  return raw.map((v,i)=>{
   try{
    let code=tidy(v.code)
    const matches=cases.filter(c=>c.agent===v.agent&&c.q===tidy(v.q)&&c.context===tidy(v.context))
    const inferred=!code&&matches.length>0
    code=code||matches[0]?.code||raw.slice(0,i).find(x=>x.q===v.q&&x.context===v.context)?.code||('T'+randomUUID().slice(0,8))
    v.code=code
    const c=clean(v),k=key(c)
    ensure(!used.has(k),'同一题号和身份重复')
    used.add(k)
    const group=c.agent+'~'+c.code
    const related=cases.find(x=>x.agent===c.agent&&x.code===c.code&&x.role!==c.role&&!raw.some(y=>y.code===c.code&&y.role===x.role))
    const parent=related?.q||qs.get(group)
    ensure(!parent||parent===c.q,'同一编号的各身份问题须一致，请修改编号')
    qs.set(group,c.q)
    const old=cases.find(x=>key(x)===k)
    ensure(!bulk||!old?.turns,'该编号已配置逐轮标准，请在用例库编辑或更换编号')
    const status=!old?'新增':fingerprint(old)===fingerprint(c)?'跳过':'修订'
    if(!bulk&&old&&status==='修订')ensure(v.rev===old.rev,'编号已存在或用例已更新，请从列表编辑')
    c.rev=(old?.rev||0)+(status==='跳过'?0:1)
    if(old?.link)c.link=old.link
    return {c,status,old,inferred,error:''}
   }catch(e:any){return {status:'错误',error:e.message,c:v as Item,inferred:false,old:undefined}}
  })
 }
 function commit(rows:ReturnType<typeof changes>){
  const err=rows.find(x=>x.error)
  ensure(!err,err?.error||'请检查数据')
  for(const r of rows){
   if(r.status==='跳过')continue
   if(r.old)cases.splice(cases.indexOf(r.old),1,r.c)
   else cases.unshift(r.c)
   put('revisions',key(r.c)+'~'+r.c.rev,r.c)
  }
  saveCases()
  return {n:rows.filter(x=>x.status!=='跳过').length,skipped:rows.filter(x=>x.status==='跳过').length}
 }
 app.post('/api/cases',async req=>{
  const b=req.body as any
  const rows=changes(b.items,!!b.bulk)
  if(b.assignFrom){
   const old=cases.find(c=>key(c)===b.assignFrom&&c.role==='unassigned'&&!c.approved)
   ensure(old&&rows.every(r=>r.c.agent===old.agent&&r.c.code===old.code&&r.c.role!=='unassigned'&&!r.old&&!r.error),'草稿已变化或目标身份已有用例')
   const result=commit(rows)
   cases.splice(cases.indexOf(old),1);saveCases()
   return result
  }
  if(b.preview)return rows
  if(b.bulk){
   ensure(rows.every((r,i)=>(r.old?.rev||0)===(b.items[i].oldRev||0)),'数据发生变化，请重新预览')
   if(Array.isArray(b.headers)&&Array.isArray(b.mapping)){
    maps[JSON.stringify(b.headers)]=b.mapping;put('maps','all',maps)
   }
  }
  return commit(rows)
 })
 app.post('/api/link',async req=>{
  const b=req.body as any
  const h=conversations.find(x=>x.id===b.id&&x.role===identity(req))
  ensure(h&&h.steps[b.index],'会话不存在或当前账号无权查看')
  const last=h.steps[b.index],context=h.steps.slice(0,b.index).map((x:any)=>x.q).join('\n')
  const link=h.id+'#'+b.index
  if(b.key){
   const c=cases.find(x=>key(x)===b.key)
   ensure(c&&c.agent===h.agent&&c.role===h.role&&c.q===last.q,'仅可关联同 Agent、身份、问题的用例')
   if(c.context!==context){
    ensure(b.useContext,'请先确认是否替换前置问题')
    ensure(!c.turns,'逐轮用例的前置问题不同，请另存草稿以保留原标准')
    c.context=context;c.rev++
   }
   c.link=link
   put('revisions',key(c)+'~'+c.rev,c);saveCases()
   return c
  }
  const already=cases.find(c=>c.link===link&&!c.approved&&c.context===context)
  if(already)return already
  const [mode,gold]=standard(last.parts)
  const c=clean({agent:h.agent,role:h.role,code:'H'+randomUUID().slice(0,8),q:last.q,context,group:'历史会话',mode,gold,proof:'历史回答仅作参考，请核准'})
  c.rev=1;c.link=link;cases.unshift(c);saveCases()
  return c
 })
 app.get('/api/reference',async req=>{
  const q=req.query as any
  const [id,index]=String(q.link).split('#')
  const h=conversations.find(x=>x.id===id&&x.role===identity(req))
  ensure(h,'切换到对应测试账号后查看')
  return h.steps.slice(0,Number(index)+1)
 })
 const tasks=new Set<Promise<void>>()
 const stops=new Set<string>()
 async function worker(r:Batch,role:string,token:string,speed:number,retry=''){
  try{
   let n=0
   for(const l of r.lines){
    if(l.c.role!==role||(retry?key(l.c)!==retry:l.attempts.length))continue
    if(stops.has(r.id)){r.pause='已手动暂停，完成项已保存';break}
    if(speed)await delay(speed)
    if(stops.has(r.id)){r.pause='已手动暂停，完成项已保存';break}
    if(r.fault==='expire'&&!r.used&&n===Math.min(2,r.lines.filter(x=>x.c.role===role&&!x.attempts.length).length+n-1)){
     r.used=true;tokens.delete(token)
    }
    const cut=r.fault==='cut'&&!r.used
    if(cut)r.used=true
    if(!await perform(base,r,l,token,cut,configs)){r.pause=person(role).name+'登录过期，请重新登录后续跑';break}
    const a=l.attempts.at(-1)!
    history({id:a.id,agent:r.agent,role,target:r.target,at:a.at,source:r.trial?'草稿试跑':'评测记录',steps:a.steps,issue:a.error})
    n++;save(r)
   }
  }catch{r.pause='执行中断，请重试'}
  finally{r.active='';stops.delete(r.id);save(r)}
 }
 app.post('/api/run',async req=>{
  const b=req.body as any
  ensure(configs.some(c=>c.id===b.agent&&c.enabled),'Agent 已停用')
  const selected=cases.filter(c=>c.agent===b.agent&&b.keys?.includes(key(c)))
  ensure(selected.length===b.keys?.length&&selected.every(c=>b.revs?.[key(c)]===c.rev),'用例已变化，请刷新后重新建批')
  const r=plan(b.agent,b.target,b.snapshot,structuredClone(selected),b.base?run(b.base):undefined,b.fault,!!b.trial)
  runs.unshift(r);save(r)
  return {id:r.id}
 })
 app.post('/api/start',async req=>{
  const b=req.body as any,r=run(b.id),role=identity(req)
  ensure(b.role===role,'当前登录身份与所选任务不一致')
  if(r.active===role)return {ok:true,running:true}
  ensure(!r.active,'已有身份运行中')
  ensure(r.lines.some(x=>x.c.role===role&&(b.retry?key(x.c)===b.retry&&x.attempts.at(-1)?.status==='error':!x.attempts.length)),'当前账号没有待运行任务')
  r.active=role;r.pause='';save(r)
  const task=worker(r,role,auth(req),pace,b.retry)
  tasks.add(task);void task.finally(()=>tasks.delete(task))
  return {ok:true}
 })
 app.post('/api/pause',async req=>{
  const r=run((req.body as any).id)
  if(!r.active)return {ok:true,done:true}
  ensure(r.active===identity(req),'请使用当前运行账号暂停')
  stops.add(r.id)
  return {ok:true}
 })
 app.post('/api/review',async req=>{
  const b=req.body as any,r=run(b.id),l=r.lines.find(x=>key(x.c)===b.key)
  const note=tidy(b.note)
  ensure(l&&note&&note.length<=800,'请填写复核说明或跟进备注，最多 800 字')
  if(!b.status)l.notes.push({at:Date.now(),note})
  else if(l.c.turns){
   const attempt=l.attempts.at(-1),checks=attempt?.checks,t=checks?.[b.turn]
   ensure(!r.trial&&attempt&&checks&&Number.isInteger(b.turn)&&t?.status==='review'&&['pass','fail'].includes(b.status),'仅允许复核待确认的轮次')
   t.auto=t.reason;t.status=b.status;t.reason='人工复核 · '+note
   Object.assign(attempt,verdict(checks))
   l.reviews.push({at:Date.now(),note,status:b.status,turn:b.turn})
  }
  else {
   ensure(!r.trial&&l.attempts.at(-1)?.status==='review'&&['pass','fail'].includes(b.status),'该项不能手动改判')
   l.reviews.push({at:Date.now(),note,status:b.status})
  }
  save(r);return {ok:true}
 })
 base=await app.listen({port,host:'127.0.0.1'})
 if(!list){
  for(const c of cases)put('revisions',key(c)+'~1',c)
  for(const x of examples())history(x)
  for(const a of agents){
   let prior:Batch|undefined
   for(const v of targets.slice(0,2)){
    const r=plan(a.id,v,'2026-11-A',cases.filter(c=>c.agent===a.id&&c.approved),prior)
    r.at-=v==='V1.0'?86400000:90000
    for(const role of [...new Set(r.lines.map(x=>x.c.role))]){
     const tk=randomUUID();tokens.set(tk,role)
     for(const l of r.lines.filter(x=>x.c.role===role)){
      await perform(base,r,l,tk)
      l.attempts[0].at=r.at
     }
     tokens.delete(tk)
    }
    save(r);runs.unshift(r);prior=r
   }
  }
  saveCases()
 }
 ready=true
 return {base,close:async()=>{await Promise.allSettled([...tasks]);await app.close();db.close()}}
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const instance=await start(process.env.BI_DATA||join(root,'runtime'),Number(process.argv[2]||18765))
 console.log('READY '+instance.base)
}
