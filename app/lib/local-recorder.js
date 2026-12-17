// RecorderManager is a singleton. Attach one listener set and give each local take a page owner.
let manager,active

function removeClip(path){
  if(typeof path==='string'&&path)wx.getFileSystemManager?.().unlink({filePath:path,fail(){}})
}

function finish(result,error){
  const take=active
  active=null
  if(!take||take.cancelled){removeClip(result?.tempFilePath);return}
  if(error)take.fail(error)
  else take.finish(result)
}

function init(){
  if(manager)return manager
  if(!wx.getRecorderManager)throw new Error('当前环境不支持录音。')
  manager=wx.getRecorderManager()
  manager.onStart?.(()=>{
    if(!active)return
    active.started=true
    if(active.cancelled)stop(active.owner)
    else active.startedCallback()
  })
  manager.onStop(result=>finish(result))
  manager.onError(()=>finish(null,new Error('录音没成功，请再试一次。')))
  manager.onInterruptionBegin?.(()=>{
    if(!active)return
    const take=active
    take.cancelled=true
    take.fail(new Error('录音被打断了，请重新录。'))
    stop(take.owner)
  })
  return manager
}

function start(owner,callbacks,duration=12000){
  const recorder=init()
  if(active)throw new Error('上一段录音还在结束，请稍后重试。')
  active={owner,...callbacks,started:false,cancelled:false,stopping:false}
  try{
    recorder.start({duration,sampleRate:16000,numberOfChannels:1,encodeBitRate:32000,format:'mp3'})
    if(!recorder.onStart&&active){active.started=true;callbacks.startedCallback()}
  }catch(error){active=null;throw error}
}

function stop(owner){
  if(active?.owner!==owner||!active.started||active.stopping)return
  active.stopping=true
  try{manager.stop()}catch(error){finish(null,error)}
}

function discard(owner){
  if(active?.owner!==owner)return
  active.cancelled=true
  stop(owner)
}

module.exports={start,stop,discard,removeClip}
