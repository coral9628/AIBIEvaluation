import { replay, samples } from './samples.ts';
import { check } from './contract.ts';

let matches = 0;
for (const s of samples) {
  const result = await check(replay(s), s.rule);
  console.log([s.id,s.role,s.title,result.status,result.reason].join(' | '));
  if (result.status === s.status) matches++;
}
console.log('程序判定与预设测试标签一致 ' + matches + '/' + samples.length + '。本次仅使用合成事件，不代表 Agent 通过率。');
if (matches !== samples.length) process.exitCode = 1;
