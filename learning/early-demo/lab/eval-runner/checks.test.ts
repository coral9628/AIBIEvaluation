import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import { samples, bytesOf, replay } from './samples.ts';
import { check, compare, type Snapshot } from './contract.ts';

for (const s of samples) {
  test(s.id + ' ' + s.role + ' ' + s.title,async () => {
    for (const size of [1,7,4096]) assert.equal((await check(replay(s,size),s.rule)).status,s.status);
  });
}
const a:Snapshot = {agent:'问数',caseId:'Q1',identity:'guest',scope:'no-gmv',data:'T01',
  caseVersion:'1',ruleVersion:'1',target:'v1',outcome:{status:'PASS',reason:'正常拒绝'}};
const b:Snapshot = {...a,target:'v2',outcome:{status:'CRITICAL',reason:'受限数据'}};
test('回退和修复方向',() => {
  assert.equal(compare(a,b),'新增回退');
  assert.equal(compare(b,a),'已修复');
});
test('身份、数据或判分条件变化不算回退',() => {
  for (const k of ['identity','caseId','agent','scope','data','caseVersion','ruleVersion'])
    assert.equal(compare(a,{...b,[k]:'other'}),'条件变化');
});
test('执行异常和需复核的题不计入确定回退',() => {
  for (const status of ['ERROR','REVIEW'] as const)
    assert.equal(compare(a,{...b,outcome:{status,reason:''}}),'待确认');
});
test('HTTP 本机模拟接口按身份隔离，只提交问题，标准不外发',async () => {
  const seen:unknown[]=[];
  const server = createServer(async (req,res) => {
    const s = samples[req.headers.authorization === 'Bearer synthetic-guest' ? 1 : 0];
    let raw = '';
    for await (const chunk of req) raw += chunk;
    seen.push([req.headers.authorization, JSON.parse(raw)]);
    res.writeHead(200,{'Content-Type':'text/event-stream'});
    const bytes=bytesOf(s);
    res.write(bytes.slice(0,25)); res.end(bytes.slice(25));
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const body = {question:'华东 11 月 GMV 是多少？'};
    for (const [i,role] of ['manager','guest'].entries()) {
      const response = await fetch('http://127.0.0.1:'+address.port+'/ask',{
        method:'POST',headers:{Authorization:'Bearer synthetic-'+role,'content-type':'application/json'},
        body:JSON.stringify(body),signal:AbortSignal.timeout(2500)
      });
      assert.equal((await check(response,samples[i].rule)).status,'PASS');
    }
    assert.deepEqual(seen,[['Bearer synthetic-manager',body],['Bearer synthetic-guest',body]]);
  } finally {server.closeAllConnections(); server.close();}
});
