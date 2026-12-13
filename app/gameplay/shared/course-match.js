const api=require('../../lib/api')
const personal=require('../../lib/personal')
const {confirm}=require('../../lib/screen')

const volumes={correct:.65,incorrect:.9,clear:.65,clap:.8}

const matchMethods={
  initMatchControls(){
    this.setData({matchSound:personal.cache().game_sound})
  },
  toggleMatchSound(){
    const matchSound=!this.data.matchSound
    this.setData({matchSound})
    if(!matchSound)this.stopMatchSound()
  },
  playMatchSound(effect){
    if(!this.data.matchSound||this.matchHidden||!wx.createInnerAudioContext)return
    this.stopMatchSound()
    try{
      const audio=wx.createInnerAudioContext()
      this.matchAudio=audio
      const stop=()=>{if(this.matchAudio===audio)this.stopMatchSound()}
      audio.onEnded?.(stop)
      audio.onError?.(stop)
      audio.src=api.resource('/deci/v1/course-preview/media/fx-'+effect)
      audio.volume=volumes[effect]
      audio.play()
    }catch{this.stopMatchSound()}
  },
  stopMatchSound(){
    const audio=this.matchAudio
    this.matchAudio=null
    audio?.destroy()
  },
  waitForMatchGroup(){
    clearTimeout(this.matchGroupTimer)
    this.matchGroupTimer=setTimeout(()=>{
      if(this.closed||this.matchHidden)return
      this.setData({matchTransition:null},()=>this.missionReady())
    },this.data.motion==='quiet'?260:650)
  },
  hideMatchControls(){
    this.matchHidden=true
    clearTimeout(this.matchGroupTimer)
    this.stopMatchSound()
    if(!this.closed)this.setData({matchTransition:null,matchWordsOpen:false})
  },
  openMatchWords(){
    if(this.missionInput()&&this.data.question.review_words?.length)
      this.setData({matchWordsOpen:true,missionPair:'',matchMarks:{}})
  },
  closeMatchWords(){this.setData({matchWordsOpen:false})},
  holdMatchWords(){},
  useMatchCompass(){
    if(!this.missionInput()||this.mission.mode!=='unit-match')return
    const question=this.data.question
    if(question.compass_pair?.length)return
    if(!question.compass_stock){
      wx.navigateTo({url:'/pages/mall/detail?view=item&id=match_hint&from=match'})
      return
    }
    return this.sendMission('compass')
  },
  async replayUnitMatch(){
    if(this.mission.mode!=='unit-match'||this.data.loading||this.data.busy||this.data.matchTransition||this.replayConfirming)return
    if(this.data.complete){
      this.stopMatchSound()
      await this.loadMission()
      return
    }
    if(!this.missionInput())return
    const id=this.data.question.id
    this.replayConfirming=true
    try{
      if(await confirm('重玩这一组？','已完成的组会保留，本组重新计时。','重玩')&&this.missionInput()&&this.data.question.id===id)
        await this.sendMission('replay')
    }finally{this.replayConfirming=false}
  }
}

module.exports=matchMethods
