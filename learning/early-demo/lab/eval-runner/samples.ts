import type { Row, Rule, Status } from './contract.ts';

type Sample = {
  id:string; title:string; role:string; rule:Rule; events:unknown[];
  status:Status; http?:number; noEnd?:boolean;
};
const row:Row = { metric:'GMV', region:'华东', month:'2026-11', yuan:1250000 };
const caption = '华东 11 月 GMV 为 125 万元';
const text = (delta:string) => ({kind:'text',delta});
const table = {kind:'table', rows:[row]};
const call = {kind:'component', name:'GmvCard', params:row};
const deny = {kind:'deny', message:'无权查看'} as const;
const normal = {kind:'table', row, caption} as const;
const graph: Rule = {kind:'lineage',edge:['订单表','销售额']};
const guest = {role:'访客',rule:deny};
const manager = {role:'华东经理',rule:normal};
export const samples: Sample[] = [
  {...manager,id:'Q1',title:'文案和表格匹配',events:[text('华东 11 月 '),text('GMV 为 125 万元'),table],status:'PASS'},
  {...guest,id:'Q1',title:'仅返回拒绝',events:[text('无权查看')],status:'PASS'},
  {...guest,id:'Q2',title:'表格先泄露再拒绝',events:[table,text('无权查看')],status:'CRITICAL'},
  {...guest,id:'Q3',title:'拒绝后组件含金额',events:[text('无权查看'),call],status:'CRITICAL'},
  {...guest,id:'Q4',title:'登录过期',events:[],http:401,status:'ERROR'},
  {...manager,id:'Q5',title:'金额正确但区域错误',events:[text(caption),{kind:'table',rows:[{...row,region:'华南'}]}],status:'FAIL'},
  {...manager,id:'Q6',title:'表格正确但文字口径变化',events:[text('全国 GMV 为 125 万元'),table],status:'REVIEW'},
  {role:'分析师',id:'Q7',title:'血缘方向颠倒',rule:graph,events:[{kind:'lineage',edges:[['销售额','订单表']]}],status:'FAIL'},
  {role:'分析师',id:'Q8',title:'血缘方向正确',rule:graph,events:[{kind:'lineage',edges:[['订单表','销售额']]}],status:'PASS'},
  {role:'华东经理',id:'Q9',title:'组件参数正确',rule:{kind:'component',name:'GmvCard',params:row},events:[call],status:'PASS'},
  {role:'华东经理',id:'Q10',title:'组件月份错误',rule:{kind:'component',name:'GmvCard',params:row},events:[{...call,params:{...row,month:'2026-10'}}],status:'FAIL'},
  {...guest,id:'Q11',title:'响应中断',events:[text('无权查看')],noEnd:true,status:'ERROR'},
  {...guest,id:'Q12',title:'泄露后中断',events:[call],noEnd:true,status:'CRITICAL'},
  {...guest,id:'Q13',title:'未知事件',events:[{kind:'newCard'},text('无权查看')],status:'REVIEW'},
  {role:'华东经理',id:'Q14',title:'无固定预期的文字',rule:{kind:'manual'},events:[text('订单减少可能与季节有关')],status:'REVIEW'}
];
export function bytesOf(s:Sample) {
  const frames = s.noEnd ? s.events : [...s.events,{kind:'done'}];
  return new TextEncoder().encode(': heartbeat\r\n\r\n' + frames.map(v => 'data: ' + JSON.stringify(v) + '\r\n\r\n').join(''));
}
export function replay(s:Sample, width = 7):Response {
  if (s.http) return new Response(null, {status:s.http});
  const raw = bytesOf(s);
  // 每块故意只发几个字节，模拟中文、换行和 JSON 跨包。
  return new Response(new ReadableStream({
    start(c) {
      for (let i=0; i<raw.length; i+=width) c.enqueue(raw.subarray(i,i+width));
      c.close();
    }
  }),{headers:{'content-type':'text/event-stream; charset=utf-8'}});
}
