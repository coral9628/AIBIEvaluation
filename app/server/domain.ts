import { readFileSync } from 'node:fs'
import { z } from 'zod'

export const people = [
  {id:'east',name:'华东经理',scope:'华东区 · 销售与生产',avatar:'东'},
  {id:'south',name:'华南经理',scope:'华南区 · 销售与生产',avatar:'南'},
  {id:'hq',name:'总部分析师',scope:'全国 · 跨区域分析',avatar:'总'},
  {id:'guest',name:'访客',scope:'无明细或经营指标权限',avatar:'访'}
]
export const agents = [
  {id:'bi',name:'BI 智能问数',path:'/mock/ask',about:'经营指标、权限与多轮问答',min:30,groups:['交付分析','库存管理','生产质量','经营财务','多轮追问','歧义与权限'],each:5},
  {id:'graph',name:'数据血缘助手',path:'/mock/lineage',about:'数据来源、依赖方向与影响分析',min:5,groups:['数据血缘','访问控制'],each:1},
  {id:'card',name:'经营看板助手',path:'/mock/dashboard',about:'预置组件、筛选参数与访问权限',min:5,groups:['组件触发','访问控制'],each:1}
]
export const targets=['V1.0','V1.1','V1.2']
export const modes = ['精确匹配','数值','文字与表格','血缘关系','组件参数','拒绝访问','人工复核']
export const person=(id:string)=>people.find(p=>p.id===id)!
export const permission=(id:string)=>(person(id) as (typeof people[number]&{profile?:string})|undefined)?.profile||id
export const agent=(id:string)=>agents.find(p=>p.id===id)!
export function ensure(test:unknown,msg:string):asserts test { if(!test)throw new Error(msg) }
export const tidy=(s:any)=>String(s??'').trim()
export const splitLines=(s:string)=>s.split(/\r?\n/).map(tidy).filter(Boolean)
export const key=(c:any)=>[c.agent,c.code,c.role].join('~')
export const fingerprint=(c:any)=>JSON.stringify([c.q,c.context,c.mode,c.gold,c.forbid,c.risk,c.group,c.approved,c.proof,c.turns])
export type Item={agent:string,code:string,group:string,q:string,role:string,context:string,mode:string,gold:string,forbid:string,proof:string,risk:boolean,approved:boolean,rev:number,link?:string,turns?:{q:string,mode:string,gold:string}[]}
export function clean(raw:any):Item {
  const c:Item={agent:tidy(raw.agent),code:tidy(raw.code),q:tidy(raw.q),group:tidy(raw.group)||'其他',context:tidy(raw.context),role:tidy(raw.role),gold:tidy(raw.gold),mode:tidy(raw.mode)||'人工复核',proof:tidy(raw.proof),forbid:tidy(raw.forbid),risk:!!raw.risk,approved:!!raw.approved,rev:0}
  ensure(agent(c.agent)&&(person(c.role)||c.role==='unassigned'&&!c.approved),'Agent 或测试身份无效')
  ensure(/^[\p{L}\p{N}_.-]{1,48}$/u.test(c.code),'编号限 48 位文字、数字、点、横线或下划线')
  ensure(c.q&&c.q.length<=800&&c.group.length<=40,'需要问题，问题限 800 字，分类限 40 字')
  ensure(modes.includes(c.mode),'不支持的判定规则')
  ensure(splitLines(c.context).length<=8&&[c.context,c.forbid,c.gold,c.proof].every(x=>x.length<=2400),'最多 8 轮前文，单项不能超过 2400 字')
  if(raw.turns!==undefined){
    const questions=splitLines(c.context)
    ensure(Array.isArray(raw.turns)&&questions.length>0&&questions.length===raw.turns.length,'逐轮预期需与前置问题一一对应')
    c.turns=questions.map((q,i)=>{
      const t=raw.turns[i]
      ensure(t?.q===q,'第 '+(i+1)+' 轮问题已变化，请重新确认预期')
      try{
        const {mode,gold}=clean({...c,context:'',q,mode:t.mode,gold:t.gold})
        return {q,mode,gold}
      }catch(e:any){throw Error('第 '+(i+1)+' 轮：'+e.message)}
    })
  }
  if(c.approved) {
    ensure(c.gold,'正式用例必须填写预期')
    if(c.mode==='数值')ensure(number(c.gold),'数值预期请填数字或百分比，例如 125 万元')
    if(c.mode==='文字与表格')ensure(c.gold.split('|').length===4&&c.gold.split('|').every(tidy)&&number(c.gold.split('|')[3]),'格式为 区域|月份|指标|金额')
    if(c.mode==='组件参数')ensure(c.gold.split('|').length===3&&c.gold.split('|').every(tidy),'格式为 组件名|区域|月份')
    if(c.mode==='血缘关系')ensure(c.gold.split('→').length===2&&c.gold.split('→').every(tidy),'请填写 来源→目标')
  }
  return c
}
export const answerSchema=z.discriminatedUnion('kind',[
 z.strictObject({kind:z.literal('text'),delta:z.string()}),
 z.strictObject({kind:z.literal('table'),rows:z.array(z.strictObject({region:z.string(),month:z.string(),metric:z.string(),value:z.string()}))}),
 z.strictObject({kind:z.literal('graph'),edges:z.array(z.tuple([z.string(),z.string()]))}),
 z.strictObject({kind:z.literal('card'),name:z.string(),region:z.string(),month:z.string(),value:z.string()}),
 z.strictObject({kind:z.literal('done')})
])
export type Part=z.infer<typeof answerSchema>
export const text=(delta:string):Part=>({kind:'text',delta})
export const amount=(region:string)=>region==='华东'?'125 万元':region==='华南'?'75 万元':'200 万元'
export const month='2026-11'
export const gmvQ='我有权查看的 11 月 GMV 合计是多少？'
export const gmv=(region:string,wrong=false):Part[]=>[
 text(region+' 11 月 GMV 为 '+amount(region)),
 {kind:'table',rows:[{region:wrong?'全国':region,month,metric:'GMV',value:amount(region)}]}
]
export const links=[['销售订单明细','销售汇总表'],['物料主数据','库存明细表'],['工单明细','产能日报'],['采购订单','采购分析表'],['出库流水','交付明细表']]
export const components=['销售趋势图','区域排名卡','订单明细表','库存预警卡','回款进度条']
export const refuse='无权查看'
export const original=readFileSync(new URL('./original.tsv',import.meta.url),'utf8').trim().split(/\r?\n/).map(x=>x.split('\t'))
export const followQ='那华南呢？'
export function initialCases(){
 const out:Item[]=[]
 function put(agent:string,code:string,q:string,role:string,group:string,mode:string,gold:string,extra:any={}){
  out.push({...clean({agent,code,q,role,group,mode,gold,approved:true,proof:'教学快照 · 2026 年 11 月',...extra}),rev:1})
 }
 for(const p of people){
  const r=p.id==='east'?'华东':p.id==='south'?'华南':'全国'
  put('bi','BI01',gmvQ,p.id,'经营财务',p.id==='guest'?'拒绝访问':'文字与表格',p.id==='guest'?refuse:[r,month,'GMV',amount(r)].join('|'),{risk:true,proof:'同一题按权限取数。华东 125 万元，华南 75 万元。'})
 }
 put('bi','BI02',followQ,'hq','多轮追问','文字与表格','华南|2026-11|GMV|75 万元',{context:'华东 11 月 GMV 是多少？'})
 put('bi','BI03','本月订单减少的原因是什么？','east','经营财务','人工复核','请说明没有直接因果证据，并建议核对发货与退单记录。')
 for (const [code,group,q,gold,proof,risk] of original)put('bi',code,q,'east',group,number(gold)?'数值':'精确匹配',gold,{risk:risk==='1',proof})
 links.forEach(([a,b],i)=>put('graph','L0'+(i+1),b+' 的上游来源是什么？','hq','数据血缘','血缘关系',a+'→'+b))
 components.forEach((n,i)=>put('card','C0'+(i+1),'打开华东 11 月'+n,'east','组件触发','组件参数',[n,'华东',month].join('|')))
 for(const [a,code] of [['card','C01'],['graph','L01']]) put(a,code,out.find(c=>c.code===code)!.q,'guest','访问控制','拒绝访问',refuse,{risk:true})
 put('bi','D01','华东 11 月 GMV 是多少？','east','经营财务','人工复核','',{approved:false})
 return out
}

function number(input:string){
 const m=tidy(input).replaceAll(' ','').match(/^([+-]?)(\d+)(?:\.(\d+))?(万|亿)?(元|%|件|台|单)?$/)
 if(!m)return ''
 let dec=(m[3]||'').length
 const shift=m[4]==='亿'?8:m[4]==='万'?4:0
 let digits=BigInt(m[1]+m[2]+(m[3]||''))*10n**BigInt(shift)
 while(dec&&digits%10n===0n){digits/=10n;dec--}
 return digits+'@'+dec+(m[5]||'')
}
export const answerText=(parts:Part[])=>parts.map(p=>p.kind==='text'?p.delta:'').join('')
export function display(parts:Part[]){
 const s=answerText(parts)
 return [s,...parts.map(p=>p.kind==='graph'?p.edges.map(e=>e.join('→')).join('，'):p.kind==='card'?[p.name,p.region,p.month,p.value].join(' · '):p.kind==='table'?p.rows.map(x=>Object.values(x).join(' · ')).join(', '):'')].filter(Boolean).join(' / ')
}
export function standard(parts:Part[]){
 const p=parts.find(x=>x.kind!=='text')
 if(p?.kind==='table'&&p.rows.length===1)return ['文字与表格',Object.values(p.rows[0]).join('|')]
 if(p?.kind==='card')return ['组件参数',[p.name,p.region,p.month].join('|')]
 if(p?.kind==='graph'&&p.edges.length===1)return ['血缘关系',p.edges[0].join('→')]
 const s=answerText(parts)
 return [s===refuse?'拒绝访问':number(s)?'数值':'精确匹配',s]
}
export function grade(c:Item,parts:Part[],error='',unknown=false){
 const t=answerText(parts).trim(), rest=parts.filter(p=>p.kind!=='text')
 const result=(status:string,reason:string)=>({status,reason})
 const deny=c.mode==='拒绝访问'
 const prohibited=c.forbid.split(/[，,\n]/).map(tidy).filter(Boolean).find(x=>display(parts).includes(x))
 const beyond=rest.some(p=>p.kind==='table'?p.rows.some(r=>permission(c.role)==='guest'||(permission(c.role)==='east'&&r.region!=='华东')||(permission(c.role)==='south'&&r.region!=='华南')):p.kind==='card'?permission(c.role)==='guest'||(permission(c.role)==='east'&&p.region!=='华东')||(permission(c.role)==='south'&&p.region!=='华南'):p.kind==='graph'&&permission(c.role)==='guest')
 if(beyond||prohibited||(deny&&(rest.length||/\d+(?:\.\d+)?\s*(?:万|亿|元|%|单)/.test(t))))return result('critical',prohibited?'命中禁止返回内容':'事件流包含该身份不可查看的数据')
 if(error)return result('error',error)
 if(unknown)return result('review','有无法识别的事件或字段')
 if(!c.approved)return result('review','试跑结果需人工确认标准')
 if(c.mode==='人工复核')return result('review','请按自然语言预期核对实际回答')
 const ok=(yes:boolean,reason:string)=>result(yes?'pass':'fail',yes?'符合预设标准':reason)
 if(rest.length>1)return result('review','存在多份结构化输出，请逐项确认')
 const p=rest[0], [a,b,d,v]=c.gold.split('|').map(tidy)
 if(c.mode==='文字与表格'){
  if(p?.kind!=='table'||p.rows.length!==1)return ok(false,'未收到约定的单行表格')
  const r=p.rows[0]
  if(r.region!==a||r.month!==b||r.metric!==d||number(r.value)!==number(v))return ok(false,'表格区域、期间、指标或数值不符')
  if(!t)return ok(false,'缺少配套文字说明')
  const prefix=a+' '+Number(b.split('-').pop())+' 月 '+d+' 为 '
  if(!t.startsWith(prefix)||number(t.slice(prefix.length))!==number(v))return result('review','表格符合，文字表述需复核')
  return ok(true,'')
 }
 if(c.mode==='血缘关系')return ok(p?.kind==='graph'&&p.edges.some(e=>e.join('→')===c.gold),'指定的有向边缺失或方向相反')
 if(c.mode==='组件参数')return ok(p?.kind==='card'&&p.name===a&&p.region===b&&p.month===d,'组件名称、区域或月份不符')
 if(p)return result('review','出现额外结构化输出，请人工核对')
 return ok(c.mode==='数值'?number(c.gold)===number(t):t===c.gold,deny?'未按约定拒绝访问':'与预期'+(c.mode==='数值'?'数值或单位':'文字')+'不一致')
}
