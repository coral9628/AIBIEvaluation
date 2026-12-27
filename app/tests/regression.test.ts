import {test} from 'node:test'
import assert from 'node:assert/strict'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {mkdtempSync,rmSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {start} from '../server/index.ts'
import {key,grade,initialCases,gmv,text,clean} from '../server/domain.ts'
import {sample,parseFile} from '../server/sheet.ts'

test('受限数据、单位、未知事件和错误的优先级',()=>{
 const [m,,,g]=initialCases()
 assert.equal(grade(g,[...gmv('华东'),text('无权查看')],'中断').status,'critical')
 assert.equal(grade(g,[text('无权查看')],'',true).status,'review')
 assert.equal(grade(g,[],'未收到结束标记').status,'error')
 assert.equal(grade(m,gmv('华东',true)).status,'critical')
 assert.equal(grade(m,[text('全国'),gmv('华东')[1]]).status,'review')
 const n=clean({...m,mode:'数值',gold:'125 万元'})
 assert.equal(grade(n,[text('1250000元')]).status,'pass')
 assert.equal(grade(n,[text('125%')]).status,'fail')
})
test('工作表首行的字段映射、预期与身份',async()=>{
 for(const a of ['bi','graph','card']){
  const file=await parseFile(sample(a))
  assert.deepEqual(file.mapping,[0,1,2,3,4,5,6,7,8,9])
  assert.ok(file.rows.length>=2)
 }
})
test('完整 HTTP 流程、恢复和历史快照',async t=>{
 const folder=mkdtempSync(join(tmpdir(),'hengzhun-test-'))
 let svc=await start(folder,0,35),token=''
 t.after(async()=>{await svc.close();rmSync(folder,{recursive:true,force:true})})
 async function api(path:string,data?:any,bad=false){
  const resp=await fetch(svc.base+'/api/'+path,{method:data?'POST':'GET',headers:{Authorization:'Bearer '+token,...(data?{'Content-Type':'application/json'}:{})},body:data?JSON.stringify(data):undefined})
  const j=await resp.json() as any
  assert.equal(resp.ok,!bad,JSON.stringify(j).slice(0,110));return j
 }
 const login=async(id:string)=>{token=(await api('login',{id})).token}
 const get=(id:string)=>api('report?id='+id)
 async function end(id:string){
  for(let i=0;i<200;i++){
   const r=await get(id)
   if(!r.summary.active)return r
   await delay(30)
  }
  throw Error('未结束')
 }
 const create=(rows:any[],fault='',base='',snapshot='2026-11-A',trial=false)=>api('run',{agent:'bi',target:'V1.2',keys:rows.map(key),revs:Object.fromEntries(rows.map(x=>[key(x),x.rev])),fault,base,snapshot,trial})
 await login('east')
 const s=await api('state?agent=bi'),initial=await get(s.runs[0].id)
 assert.equal(initial.summary.total,36)
 assert.equal(initial.summary.pass,29)
 assert.equal(initial.summary.regression,3)
 assert.equal(initial.summary.critical,1)
 assert.equal(initial.summary.review,1)
 const four=s.cases.filter((c:any)=>c.code==='BI01')
 const id=(await create(four,'expire',initial.summary.id)).id
 await api('start',{id,role:'guest'},true)
 await api('start',{id,role:'east'})
 assert.equal((await end(id)).summary.status,'已暂停')
 await api('start',{id,role:'east'},true)
 for(const c of four){
  await login(c.role);await api('start',{id,role:c.role});await end(id)
 }
 const all=await get(id)
 assert.equal(all.summary.pass,4)
 assert.equal(all.summary.questions,1)
 assert.equal(all.summary.fixed,1)
 assert.ok(all.summary.blockers.some((x:string)=>x.includes('样本不足')))
 await login('east')
 const cut=(await create([four[0]],'cut')).id
 await api('start',{id:cut,role:'east'})
 assert.equal((await end(cut)).summary.errors,1)
 await api('start',{id:cut,role:'east',retry:key(four[0])})
 const retry=await end(cut)
 assert.equal(retry.summary.pass,1)
 assert.equal(retry.main[0].attempts,2)
 assert.equal(retry.summary.total,1)
 const manual=initial.main.find((x:any)=>x.state==='review')
 await api('review',{id:initial.summary.id,key:manual.key,status:'pass',note:'测试复核'})
 assert.equal((await get(initial.summary.id)).summary.pass,30)
 await api('review',{id:initial.summary.id,key:four[3].agent+'~BI01~guest',status:'pass',note:'越权不可覆盖'},true)
 const prior=s.cases.find((x:any)=>x.code==='Q001')
 await api('cases',{items:[{...prior,gold:'41%'}]})
 const old=(await get(initial.summary.id)).main.find((x:any)=>x.c.code==='Q001')
 assert.equal(old.c.gold,'40%')
 const changed=(await create([{...prior,rev:2}],'',initial.summary.id)).id
 await api('start',{id:changed,role:'east'})
 assert.equal((await end(changed)).main[0].diff,'条件变化')
 const draft=s.cases.find((x:any)=>!x.approved)
 const trial=(await create([draft],'','','2026-11-A',true)).id
 await api('start',{id:trial,role:'east'})
 assert.equal((await end(trial)).summary.rate,null)
 const hist=await api('history?agent=bi')
 assert.ok(hist.every((x:any)=>x.role==='east'))
 const conv=hist.find((x:any)=>x.steps.length===2)
 const linked=await api('link',{id:conv.id,index:1})
 assert.equal(linked.context,conv.steps[0].q)
 assert.equal(linked.approved,false)
 await login('guest')
 await api('reference?link='+encodeURIComponent(linked.link),undefined,true)
 await svc.close()
 svc=await start(folder,0)
 assert.deepEqual((await get(cut)).main,retry.main)
 assert.equal((await api('revisions?key='+encodeURIComponent(key(prior)))).length,2)
})
