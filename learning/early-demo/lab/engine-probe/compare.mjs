// 用完全相同的合成输入验证开源执行引擎能否调用适配层。无真实模型或账号。
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { replay, samples } from '../eval-runner/samples.ts';
import { check } from '../eval-runner/contract.ts';
process.env.PROMPTFOO_DISABLE_TELEMETRY = '1';
process.env.PROMPTFOO_DISABLE_UPDATE = '1';
process.env.PROMPTFOO_CONFIG_DIR = resolve('.local');
process.env.PROMPTFOO_DISABLE_SHARE = 'true';
const {default:promptfoo} = await import('promptfoo');
const calls = new Map();
const provider = {
  id: () => 'local-bi-fixtures',
  async callApi(input) {
    const sample = samples[Number(input)];
    calls.set(input, (calls.get(input) ?? 0) + 1);
    const result = await check(replay(sample), sample.rule);
    // 用状态作为回放结果，避免把不可信的原始业务数据交给引擎。
    return {output:result.status};
  }
};
const run = await promptfoo.evaluate({
  prompts:['{{sampleIndex}}'], providers:[provider],
  tests:samples.map((s,i)=>({
    vars:{sampleIndex:String(i)},
    assert:[{type:'equals',value:'PASS'}]
  })),
  writeLatestResults:false, sharing:false
},{ cache:false, maxConcurrency:1, showProgressBar:false });
const {results} = await run.toEvaluateSummary();
assert.equal(results.length,samples.length);
assert.equal(calls.size,samples.length);
const counts = {};
for (const r of results) {
  const index = r.vars.sampleIndex;
  const expected = samples[Number(index)].status;
  assert.equal(calls.get(String(index)),1);
  assert.equal(r.response?.output,expected);
  assert.equal(r.success,expected==='PASS');
  counts[expected] = (counts[expected] || 0) + 1;
}
console.log('Promptfoo 回放数量', results.length, '判定分布', counts);
console.log('统一 PASS 断言通过', results.filter(r=>r.success).length, '条。其余需要保留各自的业务状态。');
