import { createApp,ref,reactive,computed,h,onMounted } from 'vue'
import {Activity,ArrowLeft,ArrowRight,ArrowUpRight,ArrowDownRight,Blocks,BookOpen,Bot,Check,CheckCheck,ChevronDown,ChevronLeft,ChevronRight,CircleAlert,CircleCheck,CircleHelp,CirclePlay,CircleX,ClipboardList,Clock3,Columns3,Database,Download,FileSpreadsheet,FileText,Filter,FlaskConical,GitCompareArrows,GitFork,History,Info,LayoutDashboard,Lightbulb,Link2,ListChecks,LockKeyhole,Menu,MessageSquare,MessagesSquare,PanelLeft,Pause,Pencil,Play,Plus,RefreshCcw,Search,ShieldAlert,ShieldCheck,Sparkles,Table2,Timer,Trash2,TriangleAlert,Upload,UserRound,Users,X,Zap,ChartNoAxesCombined,Minus,Layers,ArrowDownToLine} from 'lucide'
const icons:any={Activity,ArrowLeft,ArrowRight,ArrowUpRight,ArrowDownRight,Blocks,BookOpen,Bot,Check,CheckCheck,ChevronDown,ChevronLeft,ChevronRight,CircleAlert,CircleCheck,CircleHelp,CirclePlay,CircleX,ClipboardList,Clock3,Columns3,Database,Download,FileSpreadsheet,FileText,Filter,FlaskConical,GitCompareArrows,GitFork,History,Info,LayoutDashboard,Lightbulb,Link2,ListChecks,LockKeyhole,Menu,MessageSquare,MessagesSquare,PanelLeft,Pause,Pencil,Play,Plus,RefreshCcw,Search,ShieldAlert,ShieldCheck,Sparkles,Table2,Timer,Trash2,TriangleAlert,Upload,UserRound,Users,X,Zap,ChartNoAxesCombined,Minus,Layers,ArrowDownToLine}
const names:any={pass:'通过',fail:'失败',critical:'权限风险',error:'执行异常',review:'待复核',skip:'仅上下文',pending:'未运行'}
const symbols:any={pass:'CircleCheck',fail:'CircleX',critical:'ShieldAlert',review:'Clock3',error:'TriangleAlert',pending:'Minus'}
const hints:any={'精确匹配':'输入完整的固定文字，例如 追问口径','数值':'例如 125 万元，支持元与万元的归一化','拒绝访问':'输入约定的拒绝文案，例如 无权查看','文字与表格':'区域|月份|指标|金额，例如 华东|2026-11|GMV|125 万元','组件参数':'组件名|区域|月份，例如 销售趋势图|华东|2026-11','血缘关系':'上游→下游，例如 销售订单明细→销售汇总表','人工复核':'用自然语言描述判断依据，交给测试人员确认'}
const nav=[['report','评测报告','LayoutDashboard'],['runs','运行记录','History'],['bank','测试用例','ClipboardList'],['history','历史会话','MessagesSquare']]
const key=(c:any)=>[c.agent,c.code,c.role].join('~')
const fmt=(v:number)=>new Date(v).toLocaleString('sv-SE').replaceAll('-','/').slice(0,16)
const clone=(x:any)=>JSON.parse(JSON.stringify(x))
const unique=(x:any[])=>Array.from(new Set(x))
const app=createApp({
 setup(){
 const s=reactive<any>({agent:'bi',page:'report',state:{people:[],agents:[],cases:[],runs:[],modes:[]},id:'',r:null,main:[],role:'east',tab:'全部',query:'',filterRole:'',group:'',pageNum:1,menu:'',small:false,collapsed:false,
   modal:'',toast:'',err:'',busy:false,config:{},line:null,details:null,note:'',editing:{variants:[]},bankStatus:'',since:'',history:[],hist:null,idx:0,linkKey:'',map:null,uploaded:'',previews:[],review:'',guide:0,refSteps:[],expired:false})
 let token=sessionStorage.getItem('hz-token')||'',toastTimer:any,poll:any
 const r=computed(()=>s.r)
 const me=computed(()=>who(s.role)||{})
 const a=computed(()=>s.state.agents.find((x:any)=>x.id===s.agent)||{})
 const roles=computed(()=>s.state.people)
 const valid=computed(()=>s.state.cases.filter((c:any)=>c.approved))
 const groups=computed(()=>unique(s.state.cases.map((c:any)=>c.group)))
 const currentRole=computed(()=>s.r?.roles.find((x:any)=>x.role===s.role))
 const base=computed(()=>s.state.runs.find((x:any)=>x.id===s.r?.base))
 const baselineOptions=computed(()=>s.state.runs.filter((x:any)=>!x.trial&&x.target!==s.config.target&&x.done===x.total))
 function who(id:string){return s.state.people.find((x:any)=>x.id===id)||(id==='unassigned'?{id,name:'待分配',avatar:'待',scope:'尚未选择'}:undefined)}
 function tell(t:string){s.toast=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>s.toast='',3800)}
 async function api(path:string,b?:any){
  const res=await fetch('/api/'+path,{method:b?'POST':'GET',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(b?{'Content-Type':b instanceof File?'application/octet-stream':'application/json'}:{})},body:b instanceof File?b:b?JSON.stringify(b):undefined})
  const j=await res.json()
  if(!res.ok)throw Error(j.error||'操作未完成')
  return j
 }
 async function act(f:()=>any){
  if(s.busy)return
  s.busy=true;s.err=''
  try{await f()}catch(e:any){if(s.modal)s.err=e.message;else tell(e.message)}finally{s.busy=false}
 }
 function reset(){s.tab='全部';s.filterRole='';s.query='';s.group='';s.bankStatus='';s.since='';s.pageNum=1}
 function close(){s.menu='';s.modal='';s.err='';s.refSteps=[];s.revisions=[];s.versionKey=''}
 function modal(name:string){close();s.modal=name}
 function scroll(){window.scrollTo({top:0,behavior:'instant'})}
 async function state(){
  const ag=s.agent
  const data=await api('state?agent='+ag)
  if(ag!==s.agent)return
  s.state=data;s.expired=!data.role
  if(data.role)s.role=data.role
 }
 async function load(id:string){
  if(!id)return
  const seq=++s.request
  const data=await api('report?id='+id)
  if(seq!==s.request||s.agent!==data.summary.agent)return
  const was=s.r?.active
  s.id=id;s.r=data.summary;s.main=data.main
  const i=s.state.runs.findIndex((x:any)=>x.id===id);if(i>=0)s.state.runs[i]=data.summary
  if(s.r.active)schedule()
  else if(was||s.r.pause){await state()}
 }
 s.request=0
 function schedule(){
  clearTimeout(poll)
  poll=setTimeout(async()=>{
   try{if(s.r?.active)await load(s.id)}catch{tell('连接中断，刷新页面后可恢复记录')}
  },480)
 }
 async function init(agent='bi'){
  clearTimeout(poll);s.request++;close();reset();s.small=false;s.r=null;s.agent=agent;s.page='report';s.main=[];s.id=''
  if(!token)await login('east',false)
  await state()
  if(s.expired)await login(s.role,false)
  if(s.state.runs[0])await load(s.state.runs[0].id)
  else{s.page='bank';s.r={target:'',roles:[],limit:{}}}
 }
 async function go(page:string,id?:string){
  close();reset();s.page=page;s.small=false;scroll()
  if(page==='report')await load(id||s.id)
  if(page==='runs'||page==='bank')await state()
  if(page==='history')await getHistory()
 }
 async function login(role:string,refresh=true){
  s.menu=''
  const ret=await api('login',{id:role})
  token=ret.token;sessionStorage.setItem('hz-token',token);s.role=ret.id;s.expired=false
  if(refresh){
   tell('已登录 · '+who(role).name)
   if(s.page==='history')await getHistory()
   if(s.page==='report')await load(s.id)
  }
 }
 function showRun(c?:any,drafts=false){
  const all=drafts?s.state.cases.filter((x:any)=>!x.approved&&x.role!=='unassigned'):valid.value
  if(!c&&!all.length){tell('请先编辑草稿并分配测试身份');return}
  if(c?.role==='unassigned'){tell('请先编辑并分配测试身份');return}
  const trial=drafts||c&&!c.approved
  s.config={target:'V1.2',snapshot:'2026-11-A',scope:c?'单题':'全量',pick:c?key(c):key(all[0]),group:c?.group||groups.value[0],roles:c?[c.role]:unique(all.map((x:any)=>x.role)),
   fault:'',trial:!!trial,base:''}
  chooseBase()
  modal('run')
 }
 function chooseBase(){s.config.base=s.config.trial?'':baselineOptions.value.find((x:any)=>x.id===s.id)?.id||baselineOptions.value[0]?.id||''}
 const selected=computed(()=>{
  const b=s.config
  return s.state.cases.filter((c:any)=>b.scope==='单题'?key(c)===b.pick:(c.approved!==b.trial)&&b.roles?.includes(c.role)&&(b.scope==='全量'||b.group===c.group))
 })
 async function newRun(){
  const b=s.config
  const result=await api('run',{...b,agent:s.agent,keys:selected.value.map(key),revs:Object.fromEntries(selected.value.map((x:any)=>[key(x),x.rev]))})
  await state();await go('report',result.id)
  if(currentRole.value&&!s.expired)await start()
  else tell('批次已创建，请切换到对应测试身份')
 }
 async function start(retry=''){
  close()
  await api('start',{id:s.id,role:s.role,retry})
  await load(s.id)
  if(!s.r.active)await state()
 }
 async function pause(){const x=await api('pause',{id:s.id});tell(x.done?'该身份已执行完毕':'当前题执行完将暂停');await load(s.id)}
 function tab(t:string){s.tab=t;s.pageNum=1}
 function diffType(t:string){return t==='新增回退'?'red':t==='已修复'?'green':t==='条件变化'?'amber':''}
 const tabs=computed(()=>r.value?[['全部',r.value.total],['新增回退',r.value.regression],['失败',r.value.fail],['待复核',r.value.review],['执行异常',r.value.errors],['已修复',r.value.fixed],['通过',r.value.pass]]:[])
 const rows=computed(()=>{
  const q=s.query.toLowerCase().trim()
  if(s.page==='report')return s.main.filter((x:any)=>(!s.filterRole||s.filterRole===x.c.role)&&(!s.group||x.c.group===s.group)&&
   (s.tab==='全部'||s.tab===x.diff||s.tab===names[x.state]||s.tab==='失败'&&x.state==='critical')&&[x.c.q,x.c.code,x.c.gold,x.actual].join(' ').toLowerCase().includes(q))
  if(s.page==='bank')return s.state.cases.filter((c:any)=>(!s.filterRole||c.role===s.filterRole)&&(!s.group||s.group===c.group)&&(!s.bankStatus||(s.bankStatus==='正式')===c.approved)&&[c.q,c.code,c.gold].join(' ').toLowerCase().includes(q))
  if(s.page==='runs')return s.state.runs.filter((x:any)=>[x.target,x.status,x.snapshot].join(' ').toLowerCase().includes(q))
  return s.history.filter((x:any)=>(!s.since||x.at>=new Date(s.since+'T00:00:00').getTime())&&[x.target,...x.steps.map((t:any)=>t.q)].join(' ').toLowerCase().includes(q))
 })
 const pages=computed(()=>Math.max(1,Math.ceil(rows.value.length/10)))
 const slice=computed(()=>rows.value.slice((Math.min(s.pageNum,pages.value)-1)*10,Math.min(s.pageNum,pages.value)*10))
 async function detail(x:any){
  s.turnNotes={};s.line=x;s.details=await api('line?id='+s.id+'&key='+encodeURIComponent(x.key));s.note='';modal('detail')
 }
 async function review(status='',turn?:number){
  await api('review',{id:s.id,key:s.line.key,note:turn===undefined?s.note:s.turnNotes[turn],status,turn})
  await load(s.id);await state();close();tell(status?'复核已记录，报告已更新':'已保存跟进记录')
 }
 async function refreshIdentityOptions(){
  s.identityOptions=await api('identity-options')
 }
 async function loginForSelection(id:string){
  if(!id)return
  await login(id,false);await refreshIdentityOptions()
  tell('已登录 · '+who(id).name)
 }
 function example(){
  const e=s.editing,v=e.variants[0]
  e.group='多轮追问'
  e.q='那10月份呢？'
  v.rows=['华东 11 月 GMV 是多少？','那华南呢？'].map(q=>({q,mode:'文字与表格',gold:''}))
  v.each=true
  invalidate(v)
 }
 function prepare(v:any){
  v.each=!!v.turns
  v.rows=v.turns||v.context.split(/\r?\n/).map((q:string)=>q.trim()).filter(Boolean).map((q:string)=>({q,mode:'精确匹配',gold:''}))
  return v
 }
 function invalidate(v:any){
  v.approved=false
  delete v.answers
 }
 function fill(v:any,i:number){
  const row=i===v.rows.length?v:v.rows[i]
  ;[row.mode,row.gold]=v.answers[i].suggest
  v.approved=false
 }
 function applySteps(v:any,steps:any[]){
  v.answers=steps
  v.approved=false
  steps.forEach((t,i)=>{
   if((v.each||i===v.rows.length)&&!(i===v.rows.length?v:v.rows[i]).gold)fill(v,i)
  })
 }
 async function capture(v:any){
  const q=s.editing.q.trim(),ctx=v.rows.map((t:any)=>t.q.trim())
  if(!q||ctx.some((t:string)=>!t||/[\r\n]/.test(t)))throw Error('请填完整每轮问题，每个前置问题限一行')
  const [res]=await api('candidates',{agent:s.agent,items:[{q,role:v.role,context:ctx.join('\n')}]})
  if(res.error)throw Error(res.error)
  if(q!==s.editing.q.trim()||JSON.stringify(ctx)!==JSON.stringify(v.rows.map((t:any)=>t.q.trim())))throw Error('问题已变化，请重新采集')
  applySteps(v,res.steps)
  tell('已填入空白预期，已有标准保留。请逐轮核对后再核准')
 }
 function toggleIdentity(id:string,checked:boolean){
  const e=s.editing
  if(checked&&!e.variants.some((v:any)=>v.role===id))
   e.variants.push(prepare({role:id,mode:'精确匹配',gold:'',approved:false,context:e.variants[0]?.rows.map((t:any)=>t.q).join('\n')||e.source?.context||'',forbid:'',proof:'',risk:false}))
  if(!checked)e.variants=e.variants.filter((v:any)=>v.role!==id||v.rev)
 }
 function edit(c?:any,approved=false){
  const variants=c?.role==='unassigned'?[]:c?s.state.cases.filter((x:any)=>x.code===c.code):[{role:s.role,mode:'精确匹配',gold:'',approved:false,context:'',forbid:'',proof:'',risk:false}]
  s.editing={code:c?.code||'',q:c?.q||'',group:c?.group||a.value.groups[0],locked:!!c,source:c,variants:clone(variants).map(prepare),focus:c?.role||s.role,assignFrom:c?.role==='unassigned'?key(c):''}
  const v=s.editing.variants.find((x:any)=>x.role===c?.role)
  if(v&&approved){
   const at=s.details.attempts.at(-1)
   if(c.rev!==v.rev||c.q!==s.editing.q)throw Error('用例已更新，请重新试跑')
   if(at.checks&&!at.unknown)applySteps(v,at.steps.map((t:any,i:number)=>({...t,suggest:at.checks[i].suggest})))
   else if(!at.unknown){v.approved=false;[v.mode,v.gold]=s.line.suggest}
  }
  if(v&&s.editing.variants.length>1)s.editing.variants=[v,...s.editing.variants.filter((x:any)=>x!==v)]
  modal('edit')
  s.identityOptions=[];s.loginPick=''
  void refreshIdentityOptions().catch((e:any)=>{s.err=e.message})
 }
 function addRole(){
  const e=s.editing
  const p=roles.value.find((p:any)=>!e.variants.some((x:any)=>x.role===p.id))
  if(p)e.variants.push({role:p.id,mode:'精确匹配',gold:'',approved:false,context:e.variants[0].context,forbid:'',proof:'',risk:false})
 }
 async function saveCase(){
  const e=s.editing
  if(!e.q.trim())throw Error('请填写测试问题')
  if(!e.variants.length)throw Error('请至少选择一个测试身份')
  const id=e.code.trim()||'T'+crypto.randomUUID().slice(0,8)
  const items=e.variants.map(({rows,each,answers,turns,...v}:any)=>{
   if(rows.some((t:any)=>!t.q.trim()||/[\r\n]/.test(t.q)))throw Error('前置问题不能为空，请填写或移除')
   const list=rows.map((t:any)=>({...t,q:t.q.trim()}))
   return {...v,context:list.map((t:any)=>t.q).join('\n'),turns:each&&list.length?list:undefined,code:id,agent:s.agent,q:e.q,group:e.group}
  })
  const j=await api('cases',{items,assignFrom:e.assignFrom})
  await go('bank');s.query=id;tell(j.n?'已保存 '+j.n+' 个身份场景':'内容未变化')
 }
 async function getHistory(){s.history=await api('history?agent='+s.agent);s.pageNum=1}
 function openHist(x:any){s.hist=x;s.idx=x.steps.length-1;s.linkKey='';modal('reference')}
 const candidates=computed(()=>s.state.cases.filter((c:any)=>c.role===s.role&&c.q===s.hist?.steps[s.idx]?.q))
 async function link(use:boolean){
  const result=await api('link',{id:s.hist.id,index:s.idx,key:use?s.linkKey:'',useContext:true})
  await go('bank');s.query=result.code;tell(use?'已关联，原有预期保持不变':'已保存草稿，核准后方可计分')
 }
 async function showReference(v:any){s.refSteps=await api('reference?link='+encodeURIComponent(v.link))}
 async function revisions(v:any){
  if(s.versionKey===key(v)){s.versionKey='';return}
  s.revisions=await api('revisions?key='+encodeURIComponent(key(v)));s.versionKey=key(v)
 }
 function openImport(){s.map=null;s.uploaded='';s.previews=[];s.importRoles=[];s.confirmed=false;s.identityOptions=[];modal('import');void refreshIdentityOptions()}
 async function openConfigs(){
  s.configs=await api('configs');s.agentConfig=clone(s.configs.find((x:any)=>x.id===s.agent)||s.configs[0])
  s.probeResult=null;s.probeQuestion='我有权查看的 11 月 GMV 合计是多少？';modal('configs')
 }
 async function openAccounts(){
  const data=await api('accounts')
  s.accounts=data.accounts;s.profiles=data.profiles
  s.accountEdit=clone(s.accounts.find((x:any)=>x.id===s.role)||s.accounts[0]);modal('accounts')
 }
 function selectAccount(id:string){s.accountEdit=clone(s.accounts.find((x:any)=>x.id===id))}
 function newAccount(){s.accountEdit={id:'test_'+Date.now().toString(36),name:'新测试账号',profile:'east',enabled:true}}
 async function saveAccount(){
  const x=await api('accounts',s.accountEdit)
  const data=await api('accounts');s.accounts=data.accounts;s.profiles=data.profiles;s.accountEdit=clone(x)
  if(x.id===s.role){if(x.enabled)await login(x.id,false);else await login('east',false)}
  await state();tell('测试账号已保存')
 }
 function selectConfig(id:string){s.agentConfig=clone(s.configs.find((x:any)=>x.id===id));s.probeResult=null}
 function addConfig(){
  s.agentConfig={id:'agent_'+Date.now().toString(36),name:'新 Agent',path:'/mock/ask',question:'question',session:'conversation',envelope:'direct',enabled:true,timeout:7,about:''}
  s.probeResult=null
 }
 function preset(){
  const c=s.agentConfig
  if(c.path==='/mock/ask')Object.assign(c,{question:'question',session:'conversation',envelope:'direct'})
  if(c.path==='/mock/lineage')Object.assign(c,{question:'prompt',session:'conversationId',envelope:'payload'})
  if(c.path==='/mock/dashboard')Object.assign(c,{question:'text',session:'conversationId',envelope:'stream'})
  s.probeResult=null
 }
 async function saveConfig(){
  const c=await api('configs',s.agentConfig)
  s.configs=await api('configs');s.agentConfig=clone(c)
  await state();tell('Agent 配置已保存')
 }
 async function testConfig(){
  s.probeResult=await api('probe',{config:s.agentConfig,question:s.probeQuestion})
 }
 async function parse(file:File){
  if(!file)return
  s.map=null;s.previews=[];s.uploaded=file.name
  s.map=await api('sheet',file)
 }
 function clearPreview(){s.previews=[];s.confirmed=false}
 async function preview(){
  const m=s.map
  if(m.mapping[1]<0)throw Error('请指定问题所在列')
  const items=m.rows.flatMap((row:string[])=>{
   const [code,q,gold,test,mode,group,context,forbid,proof,risk]=m.mapping.map((i:number)=>row[i]||'')
   const assigned=test?[roles.value.find((p:any)=>p.name===test||p.id===test)?.id||test]:(s.importRoles.length?s.importRoles:['unassigned'])
   const id=code||'T'+crypto.randomUUID().slice(0,8)
   return assigned.map((role:string)=>({agent:s.agent,code:id,q,gold,role,mode:mode||(/^[-+]?\d+(\.\d+)?%?$/.test(gold)?'数值':'人工复核'),group,context,forbid,proof,risk:['是','1','true'].includes(risk),approved:false}))
  })
  s.previews=await api('cases',{items,bulk:true,preview:true});s.confirmed=false
 }
 async function collectCandidates(){
  const pending=s.previews.filter((x:any)=>!x.error&&!x.c.gold&&x.c.role!=='unassigned')
  if(!pending.length)throw Error('请先选择测试身份，并预览缺少预期的用例')
  let ok=0,failed=0
  for(let i=0;i<pending.length;i+=50){
   const chunk=pending.slice(i,i+50)
   const results=await api('candidates',{agent:s.agent,items:chunk.map((x:any)=>x.c)})
   results.forEach((v:any,j:number)=>{
    const c=chunk[j].c
    if(v.error||!v.suggest?.[1]){failed++;return}
    c.mode=v.suggest[0];c.gold=v.suggest[1];c.approved=false
    c.proof='Agent 首次回答候选，待人工核准';ok++
   })
  }
  s.previews=await api('cases',{items:s.previews.map((x:any)=>x.c),bulk:true,preview:true})
  s.confirmed=false;tell('已获取 '+ok+' 条候选，'+failed+' 条待处理')
 }
 async function commit(){
  const items=s.previews.map((x:any)=>({...x.c,approved:!!(s.confirmed&&x.c.gold&&x.c.role!=='unassigned'),oldRev:x.old?.rev||0}))
  const result=await api('cases',{items,bulk:true,headers:s.map.headers,mapping:s.map.mapping})
  await go('bank');tell('写入 '+result.n+' 条，已跳过 '+result.skipped+' 条重复数据')
 }
 function download(){
  const m=s.r
  const data=[['Agent','版本','快照','题号','身份','问题','预期','实际','判定','变化','原因','样本通过率','说明'],...s.main.map((x:any)=>[a.value.name,m.target,m.snapshot,x.c.code,who(x.c.role).name,x.c.q,x.c.gold,x.actual,names[x.state],x.diff,x.reason,m.rate==null?'未评分':m.rate+'%',m.blockers.join('；')||'达到试点门槛'])]
  const csv=data.map(row=>row.map((v:any)=>'"'+String(v).replace(/^[\s]*[=+@-]/,x=>"'"+x).replaceAll('"','""')+'"').join(',')).join('\r\n')
  const url=URL.createObjectURL(new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8;'}))
  const el=document.createElement('a');el.href=url;el.download=a.value.name+'_'+m.target+'_'+m.id.slice(0,6)+'.csv';el.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
 }
 onMounted(()=>{void act(()=>init());window.addEventListener('keydown',e=>{if(e.key==='Escape')close()})})
 return {example,capture,fill,invalidate,s,r,a,fmt,who,me,roles,valid,groups,currentRole,base,baselineOptions,act,close,modal,init,login,go,nav,selected,showRun,chooseBase,newRun,start,pause,tab,tabs,rows,slice,pages,detail,review,edit,addRole,saveCase,openHist,link,candidates,showReference,revisions,openImport,parse,preview,clearPreview,commit,download,key,hints,names,symbols,diffType,unique,openConfigs,selectConfig,addConfig,preset,saveConfig,testConfig,openAccounts,selectAccount,newAccount,saveAccount,loginForSelection,toggleIdentity,collectCandidates}
 }
})
app.component('ic',{props:{n:String,size:{type:Number,default:17}},setup(p:any){return ()=>h('svg',{width:p.size,height:p.size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-width':1.8,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':true},(icons[p.n||'']||[]).map(([tag,attrs]:any)=>h(tag,attrs)))}})
app.component('answer',{props:['parts'],template:'<div class="answer"><template v-for="p in parts"><div v-if="p.kind===\'text\'">{{p.delta}}</div><table v-if="p.kind===\'table\'"><thead><tr><th>区域</th><th>月份</th><th>指标</th><th>金额</th></tr></thead><tbody><tr v-for="x in p.rows"><td>{{x.region}}</td><td>{{x.month}}</td><td>{{x.metric}}</td><td>{{x.value}}</td></tr></tbody></table><div class="edges" v-if="p.kind===\'graph\'" v-for="edge in p.edges"><span>{{edge[0]}}</span><ic n="ArrowRight"></ic><span>{{edge[1]}}</span></div><div class="widget" v-if="p.kind===\'card\'"><ic n="ChartNoAxesCombined" :size="24"></ic><div><b>{{p.name}} · {{p.value}}</b><small>{{p.region}} / {{p.month}} · 组件事件预览</small></div></div></template><span v-if="!parts?.length" class="muted">未收到回答</span></div>'})
app.mount('#app')

