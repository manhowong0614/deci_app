// Both wx.request and the audio player use the same server.
const defaultBase='http://127.0.0.1:9004/deci/v1'
function base(){
  const config=wx.getExtConfigSync?wx.getExtConfigSync():null
  return ((config&&config.apiBase)||defaultBase).replace(/\/+$/,'')
}
function resource(path){
  if(typeof path==='string' && /^https:\/\/[^/\s]+\//i.test(path))return path
  if(typeof path!=='string'||!path.startsWith('/deci/'))throw new Error('音频地址无效')
  return base().replace(/\/deci\/v1$/,'')+path
}
function query(params){
  return Object.entries(params).filter(([,v])=>v!==null&&v!==undefined&&v!=='')
    .map(([k,v])=>encodeURIComponent(k)+'='+encodeURIComponent(v)).join('&')
}
const labels={CONFIRM_COUNT:"可练词量已更新",UNIT_LOCKED:"请先掌握前置单元的词汇",CONTENT_UNPUBLISHED:"本单元题库待发布",EMPTY_POOL:"当前条件下暂无可练题目",GROUP_UNAVAILABLE:"原组题面暂不可用，请重新选择",REVIEW_CHANGED:"复测清单已更新，请重新选择",NOT_DUE:"当前没有到期的复测项目",AUDIO_NOT_PLAYED:"请先播放本题录音",WRONG_STATE:"本局状态已更新，请重新查看",WECHAT_UNCONFIGURED:'服务端尚未配置小程序登录凭据',WECHAT_UNAVAILABLE:'服务端暂时无法连接微信',DATABASE_UNAVAILABLE:'数据库暂不可用',INVALID_LOGIN_CODE:'微信登录码无效，请重新登录',DAY_CHANGED:'学习日已更新，请刷新后领取',OFFER_CHANGED:'当前报价已更新，请重新查看',INVALID_ACTION:'提交内容与当前题目不匹配'}
function request(options){
  return new Promise((resolve,reject)=>wx.request({...options,timeout:12000,
    success(res){
      if(res.statusCode>=200&&res.statusCode<300){resolve(res.data);return}
      let body=res.data
      if(!body || typeof body!=='object')body={}
      const err=new Error(labels[body.code]||body.message||('学习服务请求失败（'+res.statusCode+'）'))
      reject(Object.assign(err,body,{message:err.message,status:res.statusCode}))
    },fail:()=>reject(Object.assign(new Error('无法连接学习服务，请检查网络和服务地址'),{network:true}))}))
}
let session,loggingIn
async function token(){
  if(session && session.expires_at*1000>Date.now()+15000)return session.access_token
  if(!loggingIn){
    loggingIn=(async()=>{
      const login=await new Promise((resolve,reject)=>wx.login({success:resolve,fail:()=>reject(new Error('微信登录失败，请重试'))}))
      if(!login.code)throw new Error('微信未返回登录码，请重试')
      session=await request({url:base()+'/sessions',method:'POST',data:{code:login.code}})
      if(!session.access_token)throw new Error('服务未返回登录凭据')
      return session.access_token
    })().finally(()=>{loggingIn=null})
  }
  return loggingIn
}
function developmentLoginAvailable(){
  const device=wx.getDeviceInfo?wx.getDeviceInfo():wx.getSystemInfoSync()
  return device.platform==='devtools' && /^http:\/\/(127\.0\.0\.1|localhost):\d+\/deci\/v1$/.test(base())
}
async function useDevelopmentToken(value){
  if(!developmentLoginAvailable())throw new Error('此入口仅供本机开发者工具联调')
  const access=value.trim()
  if(!access)throw new Error('请填写后端签发的学习者令牌')
  await request({method:'GET',url:base()+'/me',header:{Authorization:'Bearer '+access}})
  // Kept only in memory. The server enforces the actual expiry on every call.
  session={access_token:access,expires_at:Infinity}
}
const pending=new Map()
function newKey(){return 'deci-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2)}
async function call(method,path,data,options={}){
  const write=method!=='GET'
  const signature=write && JSON.stringify([method,path,data])
  const key=write && (pending.get(signature)||newKey())
  if(write)pending.set(signature,key)
  let renewed=false,retried=false
  while(true){
    const auth=await token()
    const header={Authorization:'Bearer '+auth}
    if(write)header['Idempotency-Key']=key
    try{
      const result=await request({url:base()+path,method,header,data,...options})
      if(write)pending.delete(signature)
      return result
    }catch(e){
      if(e.status===401&&!renewed){renewed=true;if(session&&session.access_token===auth)session=null;continue}
      if(e.network&&!retried&&!(write&&path.startsWith('/training/rounds'))){retried=true;continue}
      if(write && e.status && e.status<500)pending.delete(signature)
      throw e
    }
  }
}
const get=(path,params={})=>{const qs=query(params);return call('GET',path+(qs?'?'+qs:''))}
const post=(path,body={})=>call('POST',path,body)
const put=(path,body)=>call('PUT',path,body)
async function all(path,params={},field='items'){
  const items=[]
  let cursor
  do{
    const page=await get(path,{...params,cursor})
    items.push(...page[field])
    cursor=page.next_cursor
  }while(cursor)
  return items
}
// Staff requests have their own credentials and retry keys, scoped to this page session.
function staffWriter(credential){
  const auth=credential.trim()
  if(!auth)throw new Error('请输入后端签发的运营令牌')
  const root=base()
  if(!/^https:\/\//.test(root) && !developmentLoginAvailable())throw new Error('运营操作需要 HTTPS 服务')
  let pending
  return async function(method,path,body){
    if(!path.startsWith('/admin/'))throw new Error('运营请求路径无效')
    const signature=JSON.stringify([method,path,body])
    if(pending?.signature!==signature)pending={signature,key:newKey()}
    try{
      const result=await request({url:root+path,method,data:body,header:{
        Authorization:'Bearer '+auth,'Idempotency-Key':pending.key,'Content-Type':'application/json'}})
      pending=null
      return result
    }catch(e){
      if(e.status && e.status<500)pending=null
      throw e
    }
  }
}
function roundUrl(input){return '/pages/play/play?'+query(input)}
async function audio(path){
  if(!/^\/deci\/v1\/rounds\/[\w-]+\/audio\/[\w-]+$/.test(path))throw new Error('发音地址无效')
  return call('GET',path.slice('/deci/v1'.length),undefined,{responseType:'arraybuffer'})
}
module.exports={staffWriter,query,developmentLoginAvailable,useDevelopmentToken,base,resource,get,post,put,all,roundUrl,audio}
