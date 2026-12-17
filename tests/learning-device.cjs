// Exercise real mini-program page handlers against a pytest-owned local Flask server.
const assert=require('node:assert/strict')
const {randomUUID}=require('node:crypto')
const {setTimeout:pause}=require('node:timers/promises')
const api=require('../app/lib/api')
const base=process.env.DECI_TEST_BASE
assert.equal(new URL(base).hostname,'127.0.0.1')
const storage=new Map()
let page
const device={target:'',approve:true,dialogs:[]}
const event=dataset=>({currentTarget:{dataset}})
async function request(path,body,token=process.env.DECI_TEST_TOKEN){
  const res=await fetch(base+path,{method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json','Idempotency-Key':randomUUID()}})
  const data=await res.json()
  assert.equal(res.status,200,path+' '+(data.code||''))
  return data
}
api.get=(path,query)=>request(path+(query?'?'+api.query(query):''))
api.post=(path,body)=>request(path,body||{})
global.wx={
  getExtConfigSync:()=>({apiBase:base}),getStorageSync:k=>storage.get(k),
  setStorageSync:(k,v)=>storage.set(k,v),removeStorageSync:k=>storage.delete(k),
  navigateTo:o=>{device.target=o.url},navigateBack:()=>{device.target='back'},
  showModal:o=>{assert.notEqual(o.showCancel,false,o.content);device.dialogs.push(o.content);o.success({confirm:device.approve})},
  showToast(){},pageScrollTo(){},createInnerAudioContext:()=>({onEnded(){},onError(){},stop(){},play(){},destroy(){}}),
  async request(opts){
    const data=await request(opts.url.slice(base.length),opts.data)
    opts.success({statusCode:200,data})
  }
}
global.Page=config=>{page={...config,data:structuredClone(config.data),setData(p,cb){Object.assign(this.data,p);cb?.()}}}
async function open(route,query={}){
  const path='../app/'+route
  delete require.cache[require.resolve(path)]
  require(path)
  page.route=route
  await page.onLoad?.(query)
  await page.onShow?.()
  assert(!page.data.pageError&&!page.data.error,page.data.pageError||page.data.error)
  return page
}
module.exports={api,event,open,request,device,pause}
