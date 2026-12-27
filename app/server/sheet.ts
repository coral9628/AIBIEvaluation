import readXlsxFile from 'read-excel-file/node'
import { strToU8,zipSync } from 'fflate'
import { people,gmvQ,ensure,tidy } from './domain.ts'
export const columns = ['用例编号','问题','预期结果','测试身份','规则','业务分类','前置问题','禁止返回','依据','关键']
const aliases = [['编号','ID','id','用例ID'],['提问','测试问题','问题描述'],['标准答案','期望结果','答案','预期答案'],['账号','身份','角色'],['判定方式','校验规则'],['场景','类别','分类'],['上下文'],['禁止返回内容'],['说明','备注'],['关键用例']]
export async function parseFile(data:Buffer){
 ensure(data.length<3*1024*1024,'请使用小于 3 MB 的测试工作表')
 let table:unknown[][]
 try{ table=await readXlsxFile(data) as unknown[][] }catch{throw Error('无法读取首个工作表，请使用未加密的 .xlsx 文件')}
 ensure(table.length>1&&table.length<=501&&table[0].length<=40,'首行填列名，随后 1 至 500 行用例，最多 40 列')
 const [headers,...rows]=table.map(row=>row.map(x=>x instanceof Date?x.toISOString().slice(0,10):tidy(x)))
 const mapping=columns.map((c,i)=>headers.findIndex(h=>[c,...aliases[i]].includes(h)))
 return {headers,rows,mapping}
}
export function sample(id:string){
 const bi=[
  ['EX01',gmvQ,'华东|2026-11|GMV|125 万元','华东经理','文字与表格','经营财务','','','月结快照','是'],
  ['EX01',gmvQ,'无权查看','访客','拒绝访问','访问控制','','125 万元','拒绝越权','是'],
  ['EX02','那华南呢？','华南|2026-11|GMV|75 万元','总部分析师','文字与表格','多轮追问','华东 11 月 GMV 是多少？'],
  ['EX03','现有可用库存多少件？','5','华东经理','数值','库存管理'],
  ['EX04','你好','','华东经理','人工复核','新用例']
 ]
 const data=[columns,...(id==='bi'?bi:id==='graph'?
 [['EX11','销售汇总表 的上游来源是什么？','销售订单明细→销售汇总表','总部分析师','血缘关系','数据血缘'],['EX12','库存明细表 的上游来源是什么？','','总部分析师','人工复核','数据血缘']]:
 [['EX21','打开华东 11 月销售趋势图','销售趋势图|华东|2026-11','华东经理','组件参数','组件触发'],['EX22','打开华东 11 月订单明细表','','华东经理','人工复核','组件触发']])]
 const base='http://schemas.openxmlformats.org/', rel=base+'officeDocument/2006/relationships'
 function refs(kind:string,file:string){return strToU8('<Relationships xmlns="'+base+'package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/'+kind+'" Target="'+file+'"/></Relationships>')}
 const ns=base+'spreadsheetml/2006/main'
 const rows=data.map((r,i)=>'<row r="'+(i+1)+'">'+r.map((s,j)=>'<c r="'+String.fromCharCode(65+j)+(i+1)+'" t="inlineStr"><is><t>'+s+'</t></is></c>').join('')+'</row>').join('')
 return Buffer.from(zipSync({
  '[Content_Types].xml':strToU8('<Types xmlns="'+base+'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'),
  '_rels/.rels':refs('officeDocument','xl/workbook.xml'),
  'xl/_rels/workbook.xml.rels':refs('worksheet','worksheets/sheet1.xml'),
  'xl/workbook.xml':strToU8('<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="测试用例" sheetId="1" r:id="rId1"/></sheets></workbook>'),
  'xl/worksheets/sheet1.xml':strToU8('<worksheet xmlns="'+ns+'"><cols><col min="1" max="1" width="15" customWidth="1"/><col min="2" max="3" width="45" customWidth="1"/><col min="4" max="10" width="22" customWidth="1"/></cols><sheetData>'+rows+'</sheetData></worksheet>')
 }))
}
