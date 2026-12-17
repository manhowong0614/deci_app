const {register,open}=require('../page')
const focus=require('../../lib/audio-focus')
const recorder=require('../../lib/local-recorder')
const sound=require('../audio')

function release(page){
  clearInterval(page.countdown)
  focus.release(page)
}
function reset(page){
  page.takeVersion=(page.takeVersion||0)+1
  recorder.discard(page)
  release(page)
  recorder.removeClip(page.take)
  page.take=''
  if(!page.disposed)page.setData({starting:false,recording:false,canReplay:false,notice:'',denied:false})
}
register('speak',{
  data:{starting:false,recording:false,canReplay:false,seconds:8,notice:'',denied:false},
  hide(){reset(this)},
  stopAudio(){reset(this)},
  async record(){
    if(this.data.recording){recorder.stop(this);return}
    if(this.data.starting||!this.visible)return
    const version=this.takeVersion=(this.takeVersion||0)+1
    const current=()=>this.visible&&!this.disposed&&version===this.takeVersion
    const failed=(message,denied=false)=>{
      if(!current())return
      release(this)
      this.setData({starting:false,recording:false,notice:message,denied})
    }
    sound.stop(this)
    this.setData({starting:true,notice:'',denied:false})
    try{
      await new Promise((success,fail)=>wx.authorize({scope:'scope.record',success,fail}))
    }catch{
      failed('麦克风未开启，可先听范读。',true)
      return
    }
    if(!current())return
    focus.acquire(this)
    try{
      recorder.start(this,{
        startedCallback:()=>{
          if(!current())return
          this.setData({recording:true,starting:false,seconds:8})
          this.countdown=setInterval(()=>{
            if(!current()||!this.data.recording)return
            if(this.data.seconds<=1)recorder.stop(this)
            else this.setData({seconds:this.data.seconds-1})
          },1000)
        },
        finish:clip=>{
          if(!current()){recorder.removeClip(clip?.tempFilePath);return}
          if(!clip?.tempFilePath||clip.duration<350){
            recorder.removeClip(clip?.tempFilePath)
            failed('录音太短了，读完再点停止吧。')
            return
          }
          release(this)
          recorder.removeClip(this.take)
          this.take=clip.tempFilePath
          this.setData({starting:false,recording:false,canReplay:true,notice:'录好了，听听自己的声音。'})
        },
        fail:e=>failed(e.message||'录音失败，请重试。')
      },8000)
    }catch(e){failed(e.message||'暂时无法录音。')}
  },
  microphoneSettings(){wx.openSetting?.({success:r=>{
    if(this.visible&&r.authSetting?.['scope.record'])this.setData({denied:false,notice:''})
  }})},
  replay(){
    if(!this.take||this.data.starting||this.data.recording)return
    sound.play(this,[{key:'take',src:this.take,word:this.data.item.word}])
  },
  toBlend(){
    open(this,'blend',{v:this.data.course.id,i:this.data.item.index},true)
  }
})
