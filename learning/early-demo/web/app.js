const {createApp,ref,computed,reactive}=Vue
const icons={
  home:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  bank:'M3 6l9-4 9 4-9 4z M3 11l9 4 9-4 M3 16l9 5 9-5',
  time:'M3 5v5h5 M3 10a9 9 0 1 1 2 8 M12 7v6l4 2',
  flag:'M5 22V4q4-3 8 0t8 0v10q-4 3-8 0t-8 0',
  book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  plus:'M5 12h14 M12 5v14',download:'M12 3v12m-5-5 5 5 5-5 M4 16v5h16v-5',
  close:'M6 6l12 12 M6 18 18 6',search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
  right:'M9 5l7 7-7 7',warn:'M12 3 2 21h20z M12 10v4m0 3v.2',
  check:'M21 12a9 9 0 1 1-9-9m-4 9 4 4 9-11',
  trend:'M3 17l6-7 4 4 8-9m-7 0h7v7',down:'M3 6l6 7 4-4 8 9m-7 0h7v-7',
  bars:'M4 20V10m8 10V4m8 16v-7',list:'M5 4h14v16H5z M9 9h6m-6 5h6'
}
const app=createApp({
 setup(){
  const pages=['评测概览','评测集','失败跟进','运行历史']
  const names={A:'V1.0',B:'V1.1',C:'V1.2'}
  const desc={A:'基础问数',B:'口径增强',C:'回归修订'}
  const colors=['#5270ee','#13ad92','#ef7659','#edb446']
  const changes=['稳定通过','已修复','新增回退','持续失败']
  // Teaching policy for this specific question bank. Repeated runs never add coverage.
  const policy={
    groups:['交付分析','库存管理','生产质量','经营财务','多轮追问','歧义与权限'],
    minQuestions:30,
    perGroup:5
  }
  function distinctQuestions(list){
    const keys=list.map(row=>row.question.normalize('NFKC').trim().replace(/\s+/g,' ').replace(/[?。]+$/u,''))
    return new Set(keys.filter(Boolean)).size
  }
  const page=ref(0),modal=ref(''),error=ref(''),busy=ref(false),toast=ref('')
  const search=ref(''),group=ref('全部'),change=ref('全部'),selected=ref({})
  const state=reactive({cases:[],history:[],report:{meta:{},rows:[]}})
  const task=reactive({a:'A',b:'B',scope:'全部'}),form=ref({}),review=ref({})
  const meta=computed(()=>state.report.meta)
  const groups=computed(()=>[...new Set(state.cases.map(x=>x.group))])
  const rows=computed(()=>state.report.rows.map(x=>({...x,type:(x.aPass==='true'?0:1)+(x.bPass==='true'?0:2)})))
  const current=computed(()=>page.value===1?state.cases:rows.value.filter(x=>page.value!==2||x.type>=2))
  const filtered=computed(()=>current.value.filter(x=>(group.value==='全部'||x.group===group.value)
    && (change.value==='全部'||changes[x.type]===change.value)
    && (x.key+x.question).toLowerCase().includes(search.value.trim().toLowerCase())))
  function score(list,side){return list.filter(x=>x[side+'Pass']==='true').length}
  const pct=n=>Number(n.toFixed(1))
  const rate=(list,side)=>pct(100*score(list,side)/(list.length||1))
  const counts=computed(()=>changes.map((_,i)=>rows.value.filter(x=>x.type===i).length))
  const fail=computed(()=>counts.value[2]+counts.value[3])
  const critical=computed(()=>rows.value.filter(x=>x.type>=2&&x.risk==='1').length)
  const delta=computed(()=>pct((counts.value[1]-counts.value[2])*100/(rows.value.length||1)))
  const selectedCases=computed(()=>state.cases.filter(x=>
    task.scope==='全部'||x.group===task.scope||task.scope==='单题 · '+x.key))
  const chart=computed(()=>[...new Set(rows.value.map(x=>x.group))].map(g=>{
    const list=rows.value.filter(x=>x.group===g)
    return {g,list,count:distinctQuestions(list)}
  }))
  const sample=computed(()=>{
    const count=distinctQuestions(rows.value)
    const short=policy.groups.filter(g=>
      (chart.value.find(item=>item.g===g)?.count||0)<policy.perGroup)
    return {count,short,covered:policy.groups.length-short.length}
  })
  const ring=computed(()=>{
    let pos=0
    return 'conic-gradient('+counts.value.map((n,i)=>{
      let start=pos;pos+=n*100/(rows.value.length||1)
      return colors[i]+' '+start+'% '+pos+'%'
    }).join(',')+')'
  })
  const decision=computed(()=>{
    const {count,short}=sample.value
    const risks=[]
    if(critical.value)risks.push(critical.value+' 道关键题失败')
    if(counts.value[2])risks.push(counts.value[2]+' 道题发生回退')
    const riskText=risks.length?' 本轮发现 '+risks.join('，')+'。':''
    if(count<policy.minQuestions){
      return ['样本不足','仅覆盖 '+count+' 道不同问题，不能代表 Agent 整体准确率。'+riskText]
    }
    if(meta.value.scope!=='全部'||short.length){
      return ['覆盖不足','请全量评测，每个必测场景至少 '+policy.perGroup+' 题。'+riskText]
    }
    if(count<rows.value.length)return ['需核对重复题','请先合并重复问题或补充区分条件，再作版本判断。'+riskText]
    let reasons=[]
    if(score(rows.value,'b')*10<rows.value.length*9)reasons.push('通过率低于 90%')
    reasons.push(...risks)
    return reasons.length?['暂缓发布',reasons.join('，')]:['进入人工复核','本轮满足演示门槛，仅反映当前回归集。']
  })
  const time=id=>new Date(Number(id)).toLocaleString('zh-CN',{hour12:false})
  let timer
  function notify(s){toast.value=s;clearTimeout(timer);timer=setTimeout(()=>toast.value='',2500)}
  async function call(path,body,done){
    if(busy.value)return
    busy.value=true;error.value=''
    try{
      let r=await fetch('/api/'+path,body?{method:'POST',headers:{'X-BI':'demo'},body:new URLSearchParams(body)}:{})
      let data=await r.json()
      if(!r.ok)throw Error(data.error)
      done(data)
    }catch(e){error.value=e.message||'请求失败'}finally{busy.value=false}
  }
  function load(){call('state',null,d=>Object.assign(state,d))}
  function reset(){search.value='';group.value=change.value='全部'}
  function close(){if(!busy.value){modal.value='';error.value=''}}
  function go(i){page.value=i;modal.value='';reset();window.scrollTo(0,0)}
  function show(k){error.value='';modal.value=k}
  function detail(x){selected.value=x;review.value={status:x.status||'待分析',note:x.note||''};show('用例详情')}
  function openRun(){Object.assign(task,{a:meta.value.b==='B'?'B':'A',b:'C',scope:'全部'});show('新建评测')}
  function run(){call('run',task,d=>{Object.assign(state,d);go(0);notify('评测完成，已保存独立报告')})}
  function history(id){call('report?id='+id,null,d=>{state.report=d;go(0)})}
  function newCase(){form.value={group:groups.value[0],risk:'0'};show('新增用例')}
  function saveCase(){call('case',form.value,d=>{
    state.cases=d.cases;go(1);search.value=d.cases.at(-1).key;notify('已加入题集，新建评测后生效')
  })}
  function saveNote(){call('note',{id:meta.value.id,key:selected.value.key,...review.value},d=>{state.report=d;modal.value='';notify('跟进记录已保存')})}
  function pick(g,c='全部'){
    reset();group.value=g;change.value=c
    Vue.nextTick(()=>document.querySelector('#results').scrollIntoView({behavior:'smooth'}))
  }
  function exportCsv(){
    const summary=[meta.value.scope,String(sample.value.count),sample.value.covered+' / '+policy.groups.length+' 类',
      score(rows.value,'b')+' / '+rows.value.length+' 条',...decision.value]
    let all=[['运行时间','编号','场景','问题','标准','依据','关键题',names[meta.value.a],names[meta.value.b],'变化','跟进','备注','评测范围','不同问题数','达标题型','本轮候选通过数','评审状态','说明'],
      ...rows.value.map(x=>[time(meta.value.id),x.key,x.group,x.question,x.gold,x.proof,x.risk,x.a,x.b,changes[x.type],x.status||(x.type>=2?'待分析':''),x.note||'',...summary])]
    const cell=s=>'"'+(/^[=+@-]/.test(s)&&!/^-[0-9.]+%?$/.test(s)?"'":"")+s.replaceAll('"','""')+'"'
    let link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob(['\ufeff'+all.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
    link.download='BI评测-'+meta.value.id+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1000)
  }
  window.addEventListener('keydown',e=>{if(e.key==='Escape'&&modal.value)close()})
  load()
  return {pages,names,desc,colors,changes,page,modal,error,busy,toast,search,group,change,selected,state,task,form,review,meta,groups,rows,current,filtered,score,rate,counts,fail,critical,delta,chart,ring,decision,policy,sample,selectedCases,time,load,reset,close,go,show,detail,openRun,run,history,newCase,saveCase,saveNote,pick,exportCsv}
 }
})
app.component('ico',{props:['n'],setup(){return {icons}},template:'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path :d="icons[n]"/></svg>'})
app.mount('#app')
