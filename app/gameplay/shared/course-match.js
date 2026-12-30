const studentNav=require('../../lib/student-nav')
const api=require('../../lib/api')
const personal=require('../../lib/personal')
const {confirm}=require('../../lib/screen')
const score=require('./game-score')

const volumes={correct:.38,incorrect:.32,clear:.42,clap:.46}
const localCue=effect=>effect==='incorrect'?'/assets/retry.wav':'/assets/match.wav'

const matchMethods={
  initMatchControls(){
    const prefs=personal.cache()
    this.effectsEnabled=prefs.game_sound
    this.setData({matchSound:prefs.game_sound||prefs.background_music})
  },
  toggleMatchSound(){
    const matchSound=!this.data.matchSound
    this.setData({matchSound})
    if(!matchSound){score.stopVoice(this);this.stopMatchSound();score.close(this)}
    else{
      this.effectsEnabled=true
      this.musicFailed=false
      score.start(this)
    }
  },
  playMatchSound(effect,recording){
    if(!this.data.matchSound||this.effectsEnabled===false||this.closed||this.matchHidden||this.data.playing||
      this.data.recording||this.data.starting||!wx.createInnerAudioContext)return
    if(recording&&score.speak(this,recording,failed=>{
      if(failed||effect!=='correct')this.playMatchSound(effect)
    },{queue:this.data.matchMission}))return
    if(this.answerVoice)return
    this.stopMatchSound()
    try{
      const audio=wx.createInnerAudioContext()
      this.matchAudio=audio
      const stop=()=>{if(this.matchAudio===audio)this.stopMatchSound()}
      audio.onEnded?.(stop)
      audio.onError?.(()=>{
        if(this.matchAudio!==audio)return
        if(this.localEffects){stop();return}
        this.localEffects=true
        audio.src=localCue(effect)
        audio.play()
      })
      audio.src=this.localEffects?localCue(effect):score.track(this.mode,effect)||api.resource('/deci/v1/course-preview/media/fx-'+effect)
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
    score.stopVoice(this)
    score.leave(this)
    clearTimeout(this.matchGroupTimer)
    this.stopMatchSound()
    if(!this.closed)this.setData({matchTransition:null,matchWordsOpen:false})
  },
  openMatchWords(){
    if(this.missionInput()&&this.data.question.review_words?.length)
      this.setData({matchWordsOpen:true,missionPair:'',matchMarks:{},missionFeedback:''})
  },
  closeMatchWords(){this.setData({matchWordsOpen:false})},
  holdMatchWords(){},
  useMatchCompass(){
    if(!this.missionInput()||this.mission.mode!=='unit-match')return
    const question=this.data.question
    if(question.compass_pair?.length)return
    if(!question.compass_stock){
      studentNav.open(this,'/pages/mall/detail?view=item&id=match_hint&from=match')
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
