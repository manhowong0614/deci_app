const {publicUrl}=require('./image-assets')
const defaultBase='https://wenhao.ciyouji.cn/deci/v1'
function base(){
  const config=wx.getExtConfigSync?wx.getExtConfigSync():null
  if(config?.apiBase)return config.apiBase.replace(/\/+$/,'')
  if(wx.getDeviceInfo?.()?.platform==='devtools'&&wx.getAccountInfoSync?.()?.miniProgram?.envVersion==='develop'){
    return 'http://127.0.0.1:9004/deci/v1'
  }
  return defaultBase
}
function resource(path){
  if(typeof path==='string' && /^https:\/\/[^/\s]+\//i.test(path))return publicUrl(path)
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
    },fail(){
      // On a phone, loopback reaches the phone itself. Don't wait through a second timeout.
      const localDevice=/^https?:\/\/(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?\//i.test(options.url)&&
        ['ios','android','ohos'].includes(wx.getDeviceInfo?.()?.platform)
      const message=localDevice?'真机无法访问电脑本地服务，请配置可用的 HTTPS 服务地址':'无法连接学习服务，请检查网络和服务地址'
      reject(Object.assign(new Error(message),{network:true,localDevice}))
    }}))
}
Object.assign(labels,{NOT_ENROLLED:'请先报名本月赛事',DAILY_MAINTENANCE:'今日赛事暂未开放，不消耗机会',DAILY_ALREADY_STARTED:'今日已经开局，请恢复原局',DAILY_PACK_CHANGED:'题包已更新，请重新检查音频后开局',AUDIO_NOT_READY:'全部音频准备好后才能开始',GRADE_CAN_ONLY_RISE:'年级只能上调',GRADE_CHANGE_CLOSED:'本月年级调整已结束',FINAL_FORFEIT_CONFIRM:'此次调整会放弃决赛席位，请重新确认',CONFIRM_REQUIRED:'请先确认操作',KEY_REUSED:'提交标识冲突，请重新加载进度'})
Object.assign(labels,{STATION_ACTIVE:'小得还有一轮未完成，请先恢复原进度',STATION_ATTEMPTS:'今天的故事尝试已用完，下一个成长日再来',CONTENT_PAUSED:'内容暂时维护，已保留原进度',NO_ELIGIBLE_ITEM:'暂时没有匹配当前已学词义和本领的内容，可先回教材学习',DAY_ALREADY_COUNTED:'今天的这项机会已使用，原进度不变',SESSION_STALE:'进度已更新，请返回树屋重新查看'})
Object.assign(labels,{AGREEMENT_REQUIRED:'请先阅读并勾选用户协议和隐私政策',INVALID_NICKNAME:'昵称不能为空或包含控制字符',SUPPORT_MESSAGE_REQUIRED:'请至少填写 4 个字',SUPPORT_CONTACT_REQUIRED:'请留下便于联系的方式',SUPPORT_SLOW_DOWN:'提交过于频繁，请稍候再试',DUEL_NO_MATERIAL:'当前教材暂无可用的五道词义题，请选择已发布题目的教材',DUEL_EXPIRED:'好友邀请已过期，请重新发起对战',DUEL_FULL:'这场对战已有两位参与者',REMINDER_UNCONFIGURED:'微信学习提醒尚未配置',REMINDER_CHECKIN:'请先完成今天的签到'})
const agreement='deci-1'
Object.assign(labels,{INSUFFICIENT_COINS:'金币不足，可以先去学习赚金币',ENTITLEMENT_REQUIRED:'当前账号未拥有这项 PLUS 权益',NO_STOCK:'道具库存不足，请先兑换',NO_PRACTICE_WORDS:'暂无学过的词，本次没有消耗回想卡'})
const consentKey='deci.auth.consent'
Object.assign(labels,{EMPTY_BOOK:'本册暂无词条，请选择其他册次',EMPTY_UNIT:'本单元暂无词条，请选择其他单元'})
Object.assign(labels,{SUPPORT_IMAGE_INVALID:'只支持每张 1 MB 以内的 JPG 或 PNG 图片',SUPPORT_TERMS_REQUIRED:'请先确认年满 18 周岁并同意资料使用说明',SUPPORT_PARTNER_REQUIRED:'请填写称呼、微信号和主要推广渠道'})
Object.assign(labels,{USE_IN_GAME:'请在自由拼写中使用这张卡',TOOL_UNAVAILABLE:'当前题目不能使用提示卡，未扣库存'})
Object.assign(labels,{OFFER_UNAVAILABLE:'商品已下架，未扣金币',GARDEN_NEEDS_WORDS:'先选教材或练几个不同的词，再来种植',GARDEN_PLOT_UNAVAILABLE:'这块地的状态已改变，请刷新',GARDEN_NEEDS_SEEDS:'种子用完了，接着练新词就能领取',GARDEN_NOT_READY:'词苗还没有成熟',GARDEN_WATER_USED:'今天的浇水机会已用完或这株今天已经浇过'})
let session,loggingIn,authRevision=0
let referralCode=''
function rememberReferral(code){
  if(/^[a-f0-9]{32}$/.test(code||''))referralCode=code
}
function consent(){
  const saved=wx.getStorageSync(consentKey)
  return saved?.version===agreement && saved.base===base()?saved:null
}
// Expose only the current learner ID, never a bearer token or a previous login.
function learner(){
  return session?.learner_id|| (consent()?'pending':null)
}
function loginRequired(){return Object.assign(new Error('请先登录得词'),{code:'LOGIN_REQUIRED',status:401})}
function wxCode(){
  return new Promise((resolve,reject)=>wx.login({success:r=>r.code?resolve(r.code):reject(new Error('微信未返回登录码，请重试')),
    fail:()=>reject(new Error('授权登录失败，请重试'))}))
}
function clearAccountCache(){
  for(const key of ['deci.ui.playback','deci.ui.appearance']){
    if(wx.removeStorageSync)wx.removeStorageSync(key)
    else wx.setStorageSync(key,null)
  }
  if(typeof getApp==='function'){
    const data=getApp().globalData
    if(data){data.selectedChapter=null;delete data.libraryTab}
  }
}
async function revoke(active){
  if(!active)return
  await request({url:base()+'/me/session/revoke',method:'POST',data:{},header:{
    Authorization:'Bearer '+active.access_token,'Idempotency-Key':newKey()}})
}
async function authenticate(grant){
  if(!loggingIn){
    const revision=authRevision
    const attempt=(async()=>{
      const response=await request({url:base()+'/sessions',method:'POST',data:{code:await wxCode(),agreement,device_id:grant.device,...(referralCode?{referral_code:referralCode}:{})}})
      if(revision!==authRevision){
        await revoke(response).catch(()=>{})
        throw loginRequired()
      }
      if(!response.access_token)throw new Error('服务未返回登录凭据')
      clearAccountCache()
      referralCode=''
      session=response
      return session.access_token
    })().finally(()=>{if(loggingIn===attempt)loggingIn=null})
    loggingIn=attempt
  }
  return loggingIn
}
async function signIn(accepted){
  if(!accepted)throw Object.assign(new Error('请先阅读并勾选用户协议和隐私政策'),{code:'AGREEMENT_REQUIRED'})
  const revision=authRevision
  const grant=consent()||{version:agreement,base:base(),device:newKey().replace(/-/g,'')+'a123'}
  const token=await authenticate(grant)
  if(revision!==authRevision)throw loginRequired()
  wx.setStorageSync(consentKey,grant)
  return token
}
async function token(){
  if(session&&session.expires_at*1000>Date.now()+15000)return session.access_token
  const grant=consent()
  if(!grant)throw loginRequired()
  return authenticate(grant)
}
async function signOut(){
  const active=session
  authRevision++
  session=null
  loggingIn=null
  for(const key of [consentKey,'deci.ui.gameGuides']){
    if(wx.removeStorageSync)wx.removeStorageSync(key)
    else wx.setStorageSync(key,null)
  }
  clearAccountCache()
  pending.clear()
  reads.clear()
  if(active&&active.expires_at*1000>Date.now()){
    try{
      await revoke(active)
    }catch(e){if(e.status!==401)throw e}
  }
}
function isLocalDevelopment(){
  const device=wx.getDeviceInfo?wx.getDeviceInfo():wx.getSystemInfoSync()
  return device.platform==='devtools' && /^http:\/\/(127\.0\.0\.1|localhost):\d+\/deci\/v1$/.test(base())
}
const pending=new Map()
const reads=new Map()
function newKey(){return 'deci-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2)}
async function call(method,path,data,options={},requestKey){
  const revision=authRevision
  const write=method!=='GET'
  if(write)reads.clear()
  const signature=write && JSON.stringify([method,path,data,requestKey])
  const key=write && (requestKey||pending.get(signature)||newKey())
  if(write)pending.set(signature,key)
  let renewed=false,retried=false
  while(true){
    const auth=await token()
    if(revision!==authRevision)throw loginRequired()
    const header={Authorization:'Bearer '+auth}
    if(write)header['Idempotency-Key']=key
    try{
      const result=await request({url:base()+path,method,header,data,...options})
      if(revision!==authRevision)throw loginRequired()
      if((path==='/me'||path==='/me/phonics'||path.startsWith('/me/phonics/'))&&session?.access_token===auth&&result?.learner_id)session.learner_id=result.learner_id
      if(write){pending.delete(signature);reads.clear()}
      return result
    }catch(e){
      if(e.status===401&&!renewed){
        renewed=true
        if(session&&session.access_token===auth)session=null
        if(!consent())throw loginRequired()
        continue
      }
      if(e.network&&!e.localDevice&&!retried&&!(write&&path.startsWith('/training/rounds'))){retried=true;continue}
      if(write && e.status && e.status<500)pending.delete(signature)
      throw e
    }
  }
}
// Share only simultaneous reads. Never reuse a settled response or cross a write/login boundary.
function homeScenes(period){
  return request({url:base()+'/home/scenes?'+query({period}),method:'GET'})
}
function get(path,params={}){
  const qs=query(params),url=path+(qs?'?'+qs:'')
  return shareRead(JSON.stringify([base(),authRevision,url]),()=>call('GET',url))
}
function shareRead(key,load){
  if(reads.has(key))return reads.get(key).then(data=>data&&typeof data==='object'?JSON.parse(JSON.stringify(data)):data)
  const read=load().finally(()=>{if(reads.get(key)===read)reads.delete(key)})
  reads.set(key,read)
  return read
}
function postOnce(path,body,key){return call('POST',path,body,{},key)}
function post(path,body={},params={}){
  const qs=query(params)
  return call('POST',path+(qs?'?'+qs:''),body)
}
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
  if(!/^https:\/\//.test(root) && !isLocalDevelopment())throw new Error('运营操作需要 HTTPS 服务')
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
function coursePreviewEnabled(){
  const config=wx.getExtConfigSync?wx.getExtConfigSync():null
  return config?.coursePreview===true||/^http:\/\/(127\.0\.0\.1|localhost):\d+\/deci\/v1$/.test(base())
}
async function coursePreview(method,path,data){
  const isMap=method==='GET'&&/^\/course-map(?:\?book=[\w-]{1,120})?$/.test(path)
  const isContent=method==='GET'&&/^\/book-content\?book=[\w-]{1,120}(?:&unit=[0-9]{1,3}(?:&lesson=[0-9]{1,3})?|&section=[a-z_]{1,64})?$/.test(path)
  const isPhonics=method==='GET'&&/^\/phonics\?book=[a-z0-9-]{1,120}$/.test(path)
  if(!isPhonics&&!isMap&&!isContent&&!/^\/(lessons|lesson(?:\?lesson=[0-9]{1,2})?|(?:(?:practice|maze|sorting)\/)?rounds(?:\/[\w-]{16,96}(?:\/actions)?)?)$/.test(path))throw new Error('无效的教材试练地址')
  const url=base()+'/course-preview'+path
  const options={url,method,data}
  if(isMap||isContent||isPhonics)return shareRead('preview:'+url,()=>previewRequest(options))
  const response=await previewRequest(options)
  // Restored preview rounds can still contain previous authored character labels.
  return path.startsWith('/practice/rounds')?require('./companion-copy').labels(response):response
}
async function previewRequest(options){
  let response
  try{response=await request(options)}catch(e){
    if(!e.network||e.localDevice)throw e
    response=await request(options)
  }
  return response
}
async function audio(path){
  if(!/^\/deci\/v1\/rounds\/[\w-]+\/audio\/[\w-]+$/.test(path))throw new Error('发音地址无效')
  return call('GET',path.slice('/deci/v1'.length),undefined,{responseType:'arraybuffer'})
}
const writingBooks = () => request({url:base()+'/writing/books',method:'GET'})
const writingRound = (mode,book,level) => request({url:base()+'/writing/round?'+query({mode,book,level}),method:'GET'})
const writingCheck = (ticket,answer) => request({url:base()+'/writing/check',method:'POST',data:{ticket,answer}})
const textbookRound = (game,book,level) => request({url:base()+'/writing/game-round?'+query({game,book,level}),method:'GET'})
const textbookCheck = (ticket,answer,limited=false) => limited
  ? post('/free-practice/check',{ticket,answer})
  : request({url:base()+'/writing/game-check',method:'POST',data:{ticket,answer}})
const matchBooks = () => request({url:base()+'/writing/match-books',method:'GET'})
const newMatchBoard = book => request({url:base()+'/writing/match-board?'+query({book}),method:'GET'})
const updateMatchBoard = (token,ids) => request({url:base()+'/writing/match-board',method:'POST',data:ids?{token,ids}:{token}})
const continueMatchBoard = (token,action) => request({url:base()+'/writing/match-board',method:'POST',data:{token,action}})
module.exports={homeScenes,postOnce,newKey,rememberReferral,signIn,signOut,wxCode,agreement,staffWriter,query,base,resource,get,post,put,all,roundUrl,audio,coursePreview,coursePreviewEnabled,writingBooks,writingRound,writingCheck,textbookRound,textbookCheck,matchBooks,newMatchBoard,updateMatchBoard,continueMatchBoard,learner}
