import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {start} from '../server/index.ts'
test('新增账号与 Agent，连接测试和持久化',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'eval-config-'))
 let svc=await start(dir,0,0),token=''
 async function api(path:string,body?:unknown){
  const r=await fetch(svc.base+'/api/'+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined})
  const data=await r.json() as any
  assert.ok(r.ok,JSON.stringify(data));return data
 }
 try{
  await api('accounts',{id:'east_test',name:'华东测试员',profile:'east',enabled:true})
  token=(await api('login',{id:'east_test'})).token
  const cfg={id:'new_bi',name:'新问数',path:'/mock/ask',question:'question',session:'conversation',envelope:'direct',enabled:true,timeout:7,about:'测试'}
  await api('configs',cfg)
  const result=await api('probe',{config:cfg,question:'我有权查看的 11 月 GMV 合计是多少？'})
  assert.equal(result.done,true);assert.equal(result.unknown,false)
  assert.ok(result.parts.some((p:any)=>p.kind==='table'&&p.rows[0].region==='华东'))
  const state=await api('state?agent=new_bi')
  assert.equal(state.cases.length,1)
  await svc.close();svc=await start(dir,0,0)
  assert.ok((await api('configs')).some((x:any)=>x.id==='new_bi'))
  token=(await api('login',{id:'east_test'})).token
  assert.ok(token)
 }finally{await svc.close();rmSync(dir,{recursive:true,force:true})}
})
