const {image}=require('./image-assets')
const api=require('./api')
const prefs={game_sound:true,background_music:true,encouragement:true,voice_style:'auto',daily_goal:10}
const voices=[{id:'auto',name:'自动按年级'},{id:'bright',name:'活泼童声'},{id:'calm',name:'温柔陪伴'}]
const avatars=[{id:'kingfisher',name:'小得',icon:'🐾'},{id:'owl',name:'猫头鹰',icon:'🦉'},{id:'otter',name:'水獭',icon:'🦦'},
  {id:'fox',name:'狐狸',icon:'🦊'},{id:'panda',name:'熊猫',icon:'🐼'},{id:'hamster',name:'仓鼠',icon:'🐹'}]
const storage='deci.ui.playback'
const cache=()=>({...prefs,...wx.getStorageSync(storage)})
const remember=(value,stage)=>{const copy={...prefs,...value,school_stage:stage===undefined?cache().school_stage:stage};wx.setStorageSync(storage,copy);return copy}
const voiceMode=(value,stage)=>value==='auto'?(stage==='junior'||stage==='senior'?'calm':'bright'):value
const voiceName=(value)=>voices.find(s=>s.id===value)?.name||voices[0].name
const avatar=(id)=>avatars.find(a=>a.id===id)||avatars[0]
const displayName=name=>name==='得词学习者'?'小得学习伙伴':name||'学习伙伴'
const account=(view)=>wx.navigateTo({url:'/pages/account/account?view='+view})
const signin=()=>require('./auth-sheet').openCurrent()
const share=()=>({title:'得词 · 闯词关 · 和我一起闯关记单词',path:'/pages/home/home',imageUrl:image('/assets/themes/green-day.jpg')})
function clearLocalCache(){
  const files=wx.getFileSystemManager?.()
  for(const key of wx.getStorageInfoSync?.().keys||[]){
    if(/^deci\.(catalog\.|cache\.)/.test(key))wx.removeStorageSync(key)
  }
  // Saved recording drafts and account/appearance preferences are not caches.
  if(files&&wx.env?.USER_DATA_PATH)files.readdir({dirPath:wx.env.USER_DATA_PATH,
    success:r=>r.files.filter(f=>/^deci-cache-[\w.-]+$/.test(f)).forEach(name=>files.unlink({filePath:wx.env.USER_DATA_PATH+'/'+name}))})
}
function hideGuidesReset(){
  for(const key of wx.getStorageInfoSync?.().keys||[]){
    if(key.startsWith('deci.guide.'))wx.removeStorageSync(key)
  }
}
function version(){
  const app=wx.getAccountInfoSync?.().miniProgram||{}
  return app.version?'v'+app.version:app.envVersion==='trial'?'体验版':'开发版'
}
module.exports={api,prefs,voices,avatars,storage,cache,remember,voiceMode,voiceName,avatar,displayName,account,signin,share,clearLocalCache,hideGuidesReset,version}

