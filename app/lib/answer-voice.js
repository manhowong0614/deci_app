// Answer playback never marks a listening prompt as heard or holds up scoring.
const api=require('./api')
const audioFocus=require('./audio-focus')

function stop(page){
  const voice=page.answerVoice
  if(!voice)return
  page.answerVoice=null
  clearTimeout(voice.timer)
  try{voice.player?.destroy()}catch{}
  voice.focus.release(page)
}

function play(page,path,finished,{queue=false,focus=audioFocus}={}){
  if(!path||!wx.createInnerAudioContext||page.closed||page.disposed||page.matchHidden||
    page.visible===false||page.guideVisible===false||page.data.guideCard||
    page.data.starting||page.data.recording)return false
  // Consecutive pairs may be confirmed faster than the recordings finish.
  if(queue&&page.answerVoice){
    page.answerVoice.pending.push({path,finished})
    return true
  }
  stop(page)
  focus.acquire(page)
  const voice=page.answerVoice={pending:[],focus}
  function start({path,finished}){
    const end=failed=>{
      if(page.answerVoice!==voice||voice.current!==end)return
      voice.current=null
      clearTimeout(voice.timer)
      try{voice.player?.destroy()}catch{}
      voice.player=null
      if(voice.pending.length)return start(voice.pending.shift())
      stop(page)
      finished?.(failed)
    }
    voice.current=end
    try{
      const src=api.resource(path)
      const player=voice.player=wx.createInnerAudioContext()
      player.onEnded(()=>end(false))
      player.onError(()=>end(true))
      // Recover if the platform never reports an error on a stalled download.
      voice.timer=setTimeout(()=>end(true),15000)
      voice.timer.unref?.()
      player.volume=.9
      player.src=src
      player.play()
    }catch{end(true)}
  }
  start({path,finished})
  return true
}

module.exports={play,stop}
