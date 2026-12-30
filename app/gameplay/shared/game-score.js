// One loop per visible game. The learner's voice and textbook recordings always have priority.
const personal=require('../../lib/personal')
const voice=require('../../lib/answer-voice')
const {songs,track}=require('./score-assets')
function allowed(page){
  const d=page.data
  return !page.closed&&!page.disposed&&!page.matchHidden&&page.guideVisible!==false&&page.visible!==false&&
    !page.guideResolve&&!d.guideCard&&!d.recording&&!d.starting&&!d.playing&&!page.voiceBusy&&
    !d.complete&&!d.round?.complete&&(d.matchSound??d.sound)&&personal.cache().background_music
}
function cancelFade(page){clearInterval(page.musicFade);page.musicFade=null}
function close(page){
  cancelFade(page)
  const player=page.musicPlayer
  page.musicPlayer=null
  page.musicRunning=false
  try{player?.destroy()}catch{}
}
function start(page){
  const id=page.mode||page.guideId
  if(!songs[id]||!allowed(page)||page.musicRunning||page.musicFailed||!wx.createInnerAudioContext)return
  const target=songs[id].quiet ? .105 : .17
  try{
    if(!page.musicPlayer){
      const player=page.musicPlayer=wx.createInnerAudioContext()
      player.onError?.(()=>{
        if(player!==page.musicPlayer)return
        page.musicFailed=true
        close(page)
      })
      player.loop=true
      player.volume=0
      player.src=track(id,'music')
    }
    const player=page.musicPlayer
    player.volume=0
    page.musicRunning=true
    player.play()
    if(player!==page.musicPlayer)return
    let step=0
    cancelFade(page)
    page.musicFade=setInterval(()=>{
      if(page.musicPlayer!==player||!page.musicRunning){cancelFade(page);return}
      player.volume=target*(++step/10)
      if(step===10)cancelFade(page)
    },42)
    page.musicFade.unref?.()
  }catch{close(page)}
}
function silence(page){
  clearTimeout(page.musicResume)
  cancelFade(page)
  page.voiceBusy=true
  page.stopMatchSound?.()
  if(!page.musicRunning)return
  page.musicRunning=false
  try{
    page.musicPlayer.volume=0
    if(page.musicPlayer.pause)page.musicPlayer.pause()
    else close(page)
  }catch{close(page)}
}
function release(page){
  if(!page.voiceBusy)return
  clearTimeout(page.musicResume)
  page.musicResume=setTimeout(()=>{
    page.voiceBusy=false
    if(page.data.question||page.data.round)start(page)
  },440)
  page.musicResume.unref?.()
}
function leave(page){
  clearTimeout(page.musicResume)
  page.voiceBusy=false
  page.musicFailed=false
  close(page)
}
function speak(page,path,finished,options){
  if(page.data.playing)return false
  return voice.play(page,path,finished,{...options,focus:{acquire:silence,release}})
}
module.exports={start,silence,release,leave,close,track,speak,stopVoice:voice.stop}
