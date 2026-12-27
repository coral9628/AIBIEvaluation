import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {start} from '../server/index.ts'
test('未分配问题可存草稿，候选答案须核准后使用',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'eval-import-'))
 const svc=await start(dir,0,0)
 let token=''
 async function api(path:string,body:any){
  const r=await fetch(svc.base+'/api/'+path,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body)})
  const data=await r.json() as any
  assert.ok(r.ok,JSON.stringify(data));return data
 }
 try{
  const draft={agent:'bi',code:'IMPORT01',q:'我有权查看的 11 月 GMV 合计是多少？',role:'unassigned',mode:'人工复核',gold:'',approved:false}
  await api('cases',{items:[draft],bulk:true})
  const login=await api('login',{id:'east'});token=login.token
  const [candidate]=await api('candidates',{agent:'bi',items:[{q:draft.q,role:'east'}]})
  assert.equal(candidate.error,'')
  assert.equal(candidate.suggest[0],'文字与表格')
  assert.ok(candidate.suggest[1].includes('125 万元'))
  await api('cases',{assignFrom:'bi~IMPORT01~unassigned',items:[{...draft,role:'east',mode:candidate.suggest[0],gold:candidate.suggest[1]}]})
 }finally{await svc.close();rmSync(dir,{recursive:true,force:true})}
})
