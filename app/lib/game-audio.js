const personal=require('./personal')
const focus=require('./audio-focus')
let music=null,speech=null,active=null
function play(src,{volume=.9,loop=false}={}){
  if(!wx.createInnerAudioContext)return null
  const player=wx.createInnerAudioContext()
  player.src=src;player.loop=loop;player.volume=volume
  player.onError?.(()=>{if(music===player)music=null;if(speech===player)speech=null;player.destroy()})
  return player
}
function ambient(){
  if(!active||focus.busy()||speech||!personal.cache().background_music)return
  if(!music){
    music=play('/assets/personal/hangout.wav',{loop:true,volume:.19})
    music?.onEnded?.(()=>{})
  }
  music?.play()
}
function pause(){music?.pause?.()}
function enter(page){
  if(active&&active!==page)leave(active)
  active=page
  ambient()
}
function leave(page){
  if(active!==page)return
  active=null
  if(music){music.destroy();music=null}
  if(speech){speech.destroy();speech=null}
}
function cue(page,event,stage,{effect=true}={}){
  if(active!==page)return
  const p=personal.cache()
  if(event==='correct')page.audioStreak=(page.audioStreak||0)+1
  if(event==='incorrect')page.audioStreak=0
  const speaks=p.encouragement&&(event==='finish'||(event==='correct'&&page.audioStreak%3===0)||
    (event==='incorrect'&&Date.now()-(page.lastEncouragement||0)>21000))
  if(((!effect||!p.game_sound)&&!speaks)||focus.busy())return
  if(speech){speech.destroy();speech=null}
  pause()
  const mode=personal.voiceMode(p.voice_style,stage||p.school_stage), language=page.audioLanguage==='en'?'en':'zn'
  const clip=event==='finish'?'finish':event==='incorrect'?'retry':mode==='calm'?'calm':'win'
  const path=speaks?'/assets/personal/'+language+'-'+clip+'.wav':event==='incorrect'?'/assets/retry.wav':'/assets/match.wav'
  const player=speech=play(path)
  if(!player){ambient();return}
  if(speaks){page.audioLanguage=language==='en'?'zn':'en';page.lastEncouragement=Date.now()}
  player.onEnded?.(()=>{if(speech===player){speech=null;player.destroy();ambient()}})
  player.play()
}
function resetTutorials(){personal.hideGuidesReset()}
function tutorial(page,id,title,text){
  if(!page||!id||!wx.showModal)return
  const key='deci.guide.'+id
  if(wx.getStorageSync(key))return
  wx.setStorageSync(key,true)
  wx.showModal({title,content:text,showCancel:false,confirmText:'开始练习'})
}
focus.setListener(busy=>{
  if(busy){
    pause()
    if(speech){speech.destroy();speech=null}
  }else ambient()
})
module.exports={preferences:personal.cache,enter,leave,cue,tutorial,resetTutorials}

