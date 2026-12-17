const focus=require('../lib/audio-focus')
const progress=require('./progress')
const clip=(key,extra={})=>({src:'/phonics/audio/'+key+'.mp3',key,...extra})
function dispose(track){
  clearTimeout(track.timeout)
  const sound=track.sound
  track.sound=null
  if(sound){try{sound.stop()}catch{}try{sound.destroy()}catch{}}
}
function stop(page,reset=true){
  const track=page.track
  page.track=null
  if(track){dispose(track);focus.release(track)}
  if(reset&&page.visible)page.setData({playing:'',lit:-1,cursor:0,draggingNow:false})
}
function next(page,track){
  if(page.track!==track||!page.visible)return
  const step=track.queue.shift()
  if(!step){stop(page,!page.dragging);if(page.dragging)page.setData({playing:'',lit:-1});return}
  const active=()=>page.track===track&&track.sound===sound
  let sound=null
  const fail=()=>{
    if(!active())return
    page.dragging=null
    stop(page)
    wx.showToast?.({title:'播放失败，请再试一次',icon:'none'})
  }
  try{
    sound=track.sound=wx.createInnerAudioContext()
    sound.onError(fail)
    sound.onEnded(()=>{
      if(!active())return
      dispose(track)
      if(step.word)progress.mark(page,step.word)
      if(track.queue.length)track.timeout=setTimeout(()=>next(page,track),step.gap??100)
      else next(page,track)
    })
    const patch={playing:step.key,lit:step.lit??-1}
    if(step.cursor!=null&&!page.dragging)patch.cursor=step.cursor
    page.setData(patch)
    track.timeout=setTimeout(fail,step.key==='take'||step.src.startsWith('http')?12000:5500)
    sound.src=step.src
    sound.play()
  }catch{fail()}
}
function play(page,queue,append=false){
  if(!page.visible||page.data.recording||page.data.starting)return
  if(append&&page.track){page.track.queue.push(...queue);return}
  stop(page,false)
  const track=page.track={sound:null,queue:queue.slice(),stopAudio(){if(page.track===track)stop(page)}}
  focus.acquire(track)
  next(page,track)
}
function wordClip(page,w,extra={}){
  const row=page.scope?.byWord.get(w)
  return clip(w,{...(row?{src:row.src}:{}),...extra})
}
const word=(page,w)=>play(page,[wordClip(page,w,{word:w})])
function partClips(patch,extra={}){
  return (patch.clips||[patch.sound]).map(key=>clip(key,extra))
}
module.exports={clip,play,word,stop,wordClip,partClips}
