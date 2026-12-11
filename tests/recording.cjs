const test=require('node:test')
const assert=require('node:assert/strict')
let definition
global.Page=value=>{definition=value}
require('../app/pages/session/session')

test('recording rejects silence, writes playable WAV and requires full playback',async()=>{
  const toasts=[],files=new Map(),pcm=new Int16Array(16000).fill(1200)
  let silent=false,failPlayback=false
  const recorder={
    onStop(fn){this.stopped=fn},offStop(){},onError(){},offError(){},
    onFrameRecorded(fn){this.frame=fn},offFrameRecorded(){},
    start(options){assert.equal(options.format,'PCM');if(!silent)this.frame({frameBuffer:pcm.buffer})},
    stop(){this.stopped({duration:1000,tempFilePath:'/tmp/raw.pcm'})}
  }
  global.wx={env:{USER_DATA_PATH:'/local'},authorize({success}){success()},
    getRecorderManager:()=>recorder,showToast:value=>toasts.push(value.title),
    getFileSystemManager:()=>({readFile({success}){success({data:pcm.buffer})},writeFile({filePath,data,success}){files.set(filePath,data);success()}}),
    createInnerAudioContext:()=>({onEnded(fn){this.ended=fn},onError(fn){this.error=fn},destroy(){},play(){queueMicrotask(()=>failPlayback?this.error():this.ended())}})
  }
  const page={...definition,data:{game:{id:'S02'},round:{scoring:'completion'},clipList:[]},setData(patch){Object.assign(this.data,patch)}}
  await page.record();assert.equal(page.data.recording,true)
  await page.record();assert.equal(page.data.recording,false);assert.equal(page.data.draft.checked,false)
  const wav=files.get(page.data.draft.path),bytes=new Uint8Array(wav),view=new DataView(wav)
  assert.equal(Buffer.from(bytes.slice(0,4)).toString(),'RIFF')
  assert.equal(view.getUint32(24,true),16000)
  assert.equal(view.getUint32(40,true),pcm.byteLength)
  await page.playback({currentTarget:{dataset:{}}});assert.equal(page.data.draft.checked,true)
  failPlayback=true
  await assert.rejects(page.playAudio('/bad.wav'),/播放失败/)
  silent=true
  await page.record();await page.record()
  assert.equal(page.data.draft,null);assert(toasts.some(t=>t.includes('有效声音')))
})
