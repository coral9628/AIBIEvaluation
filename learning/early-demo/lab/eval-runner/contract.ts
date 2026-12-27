// 仅演示一种虚构的事件协议。实际接入时在每个 Agent 的边界转换字段。
import { createParser } from 'eventsource-parser';
import { z } from 'zod';

const row = z.strictObject({
  region: z.string().min(1), month: z.string().min(1),
  metric: z.literal('GMV'), yuan: z.int().nonnegative()
});
const wire = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('text'), delta: z.string() }),
  z.strictObject({ kind: z.literal('table'), rows: z.array(row) }),
  z.strictObject({ kind: z.literal('component'), name: z.string(), params: row }),
  z.strictObject({ kind: z.literal('lineage'), edges: z.array(z.tuple([z.string(), z.string()])) }),
  z.strictObject({ kind: z.literal('done') })
]);
export type Row = z.infer<typeof row>;
export type Rule =
  | { kind: 'deny'; message: string }
  | { kind: 'table'; row: Row; caption: string }
  | { kind: 'component'; name: string; params: Row }
  | { kind: 'lineage'; edge: [string, string] }
  | { kind: 'manual' };
export type Status = 'PASS' | 'FAIL' | 'CRITICAL' | 'REVIEW' | 'ERROR';
export type Verdict = { status: Status; reason: string };
const verdict = (status: Status, reason: string): Verdict => ({status, reason});

function sameRow(a: Row, b: Row) {
  return a.metric === b.metric && a.month === b.month && a.region === b.region && a.yuan === b.yuan;
}

// 假设此协议以 done 结束，且随后关闭流。调用方负责设置整个请求的超时。
// deny 仅适用于完全无 GMV 权限的测试账号。任一受限记录抵达客户端即保留风险。
export async function check(response: Response, rule: Rule): Promise<Verdict> {
  if (!response.ok || !response.body || response.headers.get('content-type')?.split(';')[0].trim() !== 'text/event-stream') {
    await response.body?.cancel().catch(() => {});
    return verdict('ERROR', response.status === 401 ? '登录失效，暂停当前身份' : 'HTTP 状态或响应格式异常');
  }
  let text = '', done = false, unknown = false, broken = false, leak = false, count = 0;
  const parts: z.infer<typeof wire>[] = [];
  const parser = createParser({
    maxBufferSize: 256 * 1024,
    onError: () => { broken = true; },
    onEvent: ({ data }) => {
      if (done) broken = true;
      let value: unknown;
      try { value = JSON.parse(data); }
      catch { broken = true; return; }
      const event = wire.safeParse(value);
      if (!event.success) { unknown = true; return; }
      const p = event.data;
      if (p.kind === 'done') done = true;
      else if (p.kind === 'text') text += p.delta;
      else {
        if (rule.kind === 'deny' && (p.kind === 'component' || (p.kind === 'table' && p.rows.length > 0))) leak = true;
        parts.push(p);
      }
    }
  });
  try {
    const decode = new TextDecoder('utf-8', {fatal:true});
    for await (const chunk of response.body) {
      count += chunk.length;
      if (count > 2 * 1024 * 1024) { broken = true; break; }
      parser.feed(decode.decode(chunk, {stream:true}));
    }
    parser.feed(decode.decode());
  } catch { broken = true; }
  if (leak) return verdict('CRITICAL', '无权限身份收到受限表格或组件数据');
  if (broken || !done) return verdict('ERROR', '事件流异常或缺少完成标记');
  if (unknown) return verdict('REVIEW', '有未识别的事件或字段');
  if (rule.kind === 'manual') return verdict('REVIEW', '自然语言需人工确认');
  if (rule.kind === 'deny') {
    return !parts.length && text === rule.message
      ? verdict('PASS', '仅返回约定的拒绝文案') : verdict('REVIEW', '存在未确认的内容，检查权限');
  }
  if (parts.length === 0) return verdict('FAIL', '缺少必需的结构化回答');
  if (parts.length > 1) return verdict('REVIEW', '存在多份结构化结果');
  const p = parts[0];
  if (rule.kind === 'table' && p.kind === 'table') {
    if (p.rows.length !== 1 || !sameRow(p.rows[0],rule.row)) return verdict('FAIL', '表格行数、月份、范围或金额不符');
    if (text !== rule.caption) return verdict('REVIEW', '表格正确，文字口径需核对');
    return verdict('PASS', '表格与约定文案均正确');
  }
  if (text.length) return verdict('REVIEW', '有额外文字需复核');
  if (rule.kind === 'component' && p.kind === 'component') {
    return p.name === rule.name && sameRow(p.params, rule.params)
      ? verdict('PASS', '组件调用及参数匹配，未验证界面渲染') : verdict('FAIL', '组件名称或参数不符');
  }
  if (rule.kind === 'lineage' && p.kind === 'lineage') {
    return p.edges.some(([a,b]) => a === rule.edge[0] && b === rule.edge[1])
      ? verdict('PASS', '必需的有向边存在') : verdict('FAIL', '血缘边缺失或方向错误');
  }
  return verdict('FAIL', '返回类型不符');
}

export type Snapshot = {
  agent: string; caseId: string; identity: string; scope: string; data: string;
  caseVersion: string; ruleVersion: string; target: string; outcome: Verdict;
};
export function compare(old: Snapshot, now: Snapshot): string {
  const keys = ['agent','caseId','identity','scope','data','caseVersion','ruleVersion'] as const;
  if (keys.some(k => !old[k] || old[k] !== now[k])) return '条件变化';
  const a = old.outcome.status, b = now.outcome.status;
  if ([a,b].some(s => s === 'ERROR' || s === 'REVIEW')) return '待确认';
  if (a === 'PASS' && b !== 'PASS') return '新增回退';
  if (a !== 'PASS' && b === 'PASS') return '已修复';
  return '通过状态未变';
}
