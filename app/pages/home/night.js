const appearance=require('../../lib/appearance')
const storageKey='deci.home.lastNight'
const startHour=21,endHour=6

function wakeAt(page,delay){
 page.nightTimer=setTimeout(()=>page.syncNightGreeting(),delay)
}

module.exports={
 syncNightGreeting(){
  clearTimeout(this.nightTimer)
  this.nightTimer=null
  if(!this.appearanceVisible||!this.lobbyReady||this.disposed||this.data.leavingHome)return
  const now=new Date(),hour=now.getHours()
  const at=(hour,offset=0)=>new Date(now.getFullYear(),now.getMonth(),now.getDate()+offset,hour).getTime()
  if(hour>=endHour&&hour<startHour){
   if(this.data.nightGreeting||this.data.nightPrompt)this.stopNightGreeting()
   return wakeAt(this,at(startHour)-now)
  }

  // Midnight belongs to the same evening. Use local calendar days, including on clock changes.
  const evening=at(startHour,hour<endHour?-1:0)
  const morning=at(endHour,hour<endHour?0:1)-now
  if(this.lastNight===undefined){
   try{this.lastNight=wx.getStorageSync(storageKey)||null}catch{this.lastNight=null}
  }
  if(this.lastNight===evening||this.data.nightPrompt)return wakeAt(this,morning)

  const d=this.data
  if(this.lobbyCovered()||d.authBusy||d.loading||d.refreshing||d.themeSaving){
   if(d.nightGreeting)this.setData({nightGreeting:''})
   return wakeAt(this,Math.min(5000,morning))
  }
  if(!d.nightGreeting){
   this.setData({nightGreeting:'夜深啦，早点休息哦！'})
   return wakeAt(this,Math.min(2200,morning))
  }
  this.lastNight=evening
  try{wx.setStorageSync(storageKey,evening)}catch{ /* The greeting still works for this visit. */ }
  this.setData({nightGreeting:'',nightPrompt:!d.night,nightError:false})
  wakeAt(this,morning)
 },
 stopNightGreeting(){
  clearTimeout(this.nightTimer)
  this.nightTimer=null
  if(!this.disposed&&(this.data.nightGreeting||this.data.nightPrompt))this.setData({nightGreeting:'',nightPrompt:false,nightError:false})
 },
 dismissNightPrompt(){
  if(!this.data.themeSaving)this.setData({nightPrompt:false,nightError:false})
 },
 async enableNight(){
  if(!this.data.nightPrompt||this.data.themeSaving)return
  this.setData({nightError:false})
  try{
   await appearance.setPreference(this,'light','night')
   if(!this.disposed&&this.data.night)this.dismissNightPrompt()
  }catch{
   if(!this.disposed&&this.data.nightPrompt)this.setData({nightError:true})
  }
 }
}
