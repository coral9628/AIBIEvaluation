import {z} from 'zod'
import {people,ensure} from './domain.ts'
export const profiles=['east','south','hq','guest'] as const
export type Account={id:string,name:string,scope:string,avatar:string,profile:typeof profiles[number],enabled:boolean}
export const accountSchema=z.object({
 id:z.string().regex(/^[a-z][a-z0-9_-]{1,39}$/),
 name:z.string().trim().min(1).max(24),
 profile:z.enum(profiles),
 enabled:z.boolean()
})
export function profile(id:string){
 return (people.find(p=>p.id===id) as (typeof people[number]&{profile?:string})|undefined)?.profile||id
}
export function registerAccounts(rows:Account[]){
 for(const a of rows){
  const p=people.find(x=>x.id===a.id)
  if(p)Object.assign(p,a)
  else people.push(a)
 }
}
export function account(raw:unknown):Account{
 const a=accountSchema.parse(raw),p=people.find(x=>x.id===a.profile)
 ensure(p,'权限模板不存在')
 return {...a,scope:p.scope,avatar:a.name.slice(0,1)}
}
