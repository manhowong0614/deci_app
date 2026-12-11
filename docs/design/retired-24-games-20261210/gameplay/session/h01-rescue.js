const {image}=require('../../lib/image-assets')
const sprite=image('/gameplay/assets/lili-rescue.png')
function viewFor(round,d){
  const solved=item=>!!item.completed&&item.status!=='revealed'
  const done=round.items.filter(solved).length,phase=d.item?.phase||0
  return {sprite,done,total:round.actual_count,phase,position:round.current_form_id?round.items.findIndex(item=>item.form_id===round.current_form_id)+1:round.actual_count,heroX:0,
    stages:[{id:0,label:'寻找信号',lit:phase>0},{id:1,label:'校准回声',lit:false}],
    route:round.items.map((item,i)=>({id:item.form_id,index:i+1,lit:solved(item),skipped:item.status==='revealed',current:item.form_id===round.current_form_id})),
    choices:d.choices.map((choice,i)=>({...choice,number:String(i+1).padStart(2,'0'),left:(i+.5)/d.choices.length*100})),
    message:phase?'换一段回声，再带我找一次。':'听清声音，点洞口，或拖我过去。'}
}
function enhance(page){
  const present=page.present,action=page.action,hide=page.onHide,unload=page.onUnload,help=page.showGuide
  function cancel(p,auto=true){clearTimeout(p.rescueEnterTimer);if(auto){clearTimeout(p.rescueAutoTimer);p.rescueAudioToken=(p.rescueAudioToken||0)+1}p.rescueIntent=(p.rescueIntent||0)+1}
  function active(p){return !p.disposed&&p.visible!==false&&!p.data.guideOpen&&p.data.round?.game==='H01'&&p.data.round.state==='active'}
  function metrics(p){const width=(wx.getWindowInfo?.()||wx.getSystemInfoSync?.())?.windowWidth||375;return {width,hero:width*136/750}}
  function xFor(p,left){const {width,hero}=metrics(p);return Math.max(0,Math.min(width-hero,width*left/100-hero/2))}
  function select(p,choice,x){
    cancel(p,false)
    p.setData({pendingChoice:choice.id,rescueSelected:choice.label,rescueMiss:'',rescueMotion:'',rescueQueued:false,mood:'idle','rescue.heroX':x??xFor(p,choice.left)})
  }
  page.present=function(round){
    const d=present.call(this,round)
    if(round.game==='H01'){
      d.rescue=viewFor(round,d)
      d.rescue.heroX=this.data.rescue?.heroX??xFor(this,18)
      d.gameTransition=null;d.rescueMotion='';d.rescueQueued=false;d.rescueDragging=!!this.rescueDragging
      d.rescueAuto=this.data.rescueAuto!==false
      d.rescueLearned=this.data.rescueLearned||null
      d.rescueNote=this.data.rescueNote||null
      if(round.state==='settled')d.experience.resultTitle='声波救援完成 · 修复了 '+d.rescue.done+' 座信标'
    }
    return d
  }
  page.action=function(type,fields){
    if(this.data.round?.game==='H01'&&type==='answer')this.rescueAnswerLabel=this.data.choices.find(c=>c.id===fields?.answer?.choice_id)?.label||''
    return action.call(this,type,fields)
  }
  page.rescueQueueEnter=function(delay=220){
    clearTimeout(this.rescueEnterTimer)
    if(!active(this)||this.rescueDragging||!this.data.pendingChoice||this.data.mediaPending||this.data.retryPending||this.data.sending)return
    const intent=this.rescueIntent,form=this.data.item?.form_id,phase=this.data.item?.phase,choice=this.data.pendingChoice
    this.setData({rescueQueued:true})
    const enter=()=>{
      if(!active(this)||this.rescueDragging||intent!==this.rescueIntent||form!==this.data.item?.form_id||phase!==this.data.item?.phase||choice!==this.data.pendingChoice||this.data.mediaPending||this.data.retryPending||this.data.sending)return
      if(this.data.playing)this.stopAudio()
      if(this.working||this.pendingAction){this.rescueEnterTimer=setTimeout(enter,20);return}
      this.setData({rescueQueued:false,rescueMotion:'enter'})
      Promise.resolve(this.choose({currentTarget:{dataset:{id:choice}}})).then(()=>{
        if(active(this)&&this.data.retryPending)this.setData({rescueMotion:'',rescueQueued:false})
      })
    }
    this.rescueEnterTimer=setTimeout(enter,delay)
  }
  page.rescueChoose=function(e){
    if(!active(this)||this.data.sending||this.data.retryPending)return
    const choice=this.data.rescue.choices.find(c=>c.id===e.currentTarget.dataset.id)
    if(!choice)return
    select(this,choice)
    this.rescueQueueEnter()
  }
  page.rescueDragStart=function(){
    if(!active(this)||this.data.sending||this.data.retryPending)return
    cancel(this,false);this.rescueDragging=true;this.setData({rescueQueued:false,rescueDragging:true})
  }
  page.rescueDrag=function(e){
    if(e.detail.source!=='touch'||!active(this)||this.data.sending||this.data.retryPending)return
    const {width,hero}=metrics(this),x=Math.max(0,Math.min(width-hero,Number(e.detail.x)))
    if(!Number.isFinite(x))return
    const left=(x+hero/2)/width*100
    const choice=this.data.rescue.choices.reduce((best,c)=>!best||Math.abs(c.left-left)<Math.abs(best.left-left)?c:best,null)
    if(choice)select(this,choice,x)
  }
  page.rescueDragEnd=function(e){
    this.rescueDragging=false
    this.setData({rescueDragging:false})
    if(e?.type==='touchcancel'){cancel(this);this.setData({pendingChoice:'',rescueSelected:'',rescueQueued:false});return}
    this.rescueQueueEnter(100)
  }
  page.rescueListen=async function(){
    if(!active(this)||this.data.sending||this.data.retryPending)return
    if(this.data.playing){cancel(this);this.stopAudio();this.setData({rescueQueued:false});return}
    if(this.working)return
    const track=this.data.media[0]
    if(!track)return
    this.rescueStarted=true
    const playback=this.rescueAudioToken=(this.rescueAudioToken||0)+1
    await this.listen({currentTarget:{dataset:{key:track.key}}})
    if(playback===this.rescueAudioToken)this.rescueQueueEnter()
  }
  page.rescueToggleAuto=function(){
    const enabled=!this.data.rescueAuto
    this.setData({rescueAuto:enabled})
    clearTimeout(this.rescueAutoTimer)
    if(!enabled&&this.data.playing){cancel(this);this.stopAudio();this.setData({rescueQueued:false})}
    if(enabled)this.rescueAutoplay()
  }
  page.rescueAutoplay=function(){
    if(!this.rescueStarted||!this.data.rescueAuto)return
    clearTimeout(this.rescueAutoTimer)
    const form=this.data.item?.form_id,phase=this.data.item?.phase
    const play=()=>{
      if(!active(this)||!this.data.rescueAuto||form!==this.data.item?.form_id||phase!==this.data.item?.phase||this.data.retryPending||!this.data.mediaPending||this.data.playing)return
      if(this.working||this.data.sending){this.rescueAutoTimer=setTimeout(play,25);return}
      this.rescueListen()
    }
    this.rescueAutoTimer=setTimeout(play,80)
  }
  page.afterGameAction=function(res,before,body){
    if(res.round.game!=='H01')return
    const choice=this.data.rescue.choices.find(c=>c.id===this.data.pendingChoice)
    if(choice)this.setData({rescueSelected:choice.label})
    if(body.action==='play')return this.rescueQueueEnter()
    if(body.action==='reveal'){cancel(this);return this.rescueAutoplay()}
    if(body.action!=='answer')return
    cancel(this)
    const verdict=res.feedback.verdict,label=this.rescueAnswerLabel||''
    if(verdict==='incorrect'){
      this.setData({rescueMiss:body.answer.choice_id,rescueMotion:'retreat',rescueNote:null,rescueQueued:false,'rescue.message':'这条路没有匹配的回声。换个洞口试试，也可以再听。'})
    }else if(['stage_completed','correct'].includes(verdict)){
      const checkpoint=verdict==='stage_completed'
      this.setData({rescueMiss:'',rescueSelected:'',rescueMotion:'success',rescueQueued:false,
        rescueNote:{title:checkpoint?'信号找到了 · 接着听回声':'信标亮了 · 继续探索',key:body.submission_id},
        ...(!checkpoint?{rescueLearned:{word:label,copy:res.feedback.explanation||'两站都认准了，回家的路又亮了一段。'}}:{})})
      clearTimeout(this.rescueNoteTimer)
      this.rescueNoteTimer=setTimeout(()=>{if(active(this))this.setData({rescueNote:null,rescueMotion:''})},1300)
      if(wx.vibrateShort&&this.data.motion!=='quiet')wx.vibrateShort({type:'light'})
      this.rescueAutoplay()
    }
  }
  page.showGuide=function(){if(this.data.round?.game==='H01')cancel(this);return help.call(this)}
  page.onHide=function(){cancel(this);this.rescueDragging=false;return hide.call(this)}
  page.onUnload=function(){cancel(this);clearTimeout(this.rescueNoteTimer);return unload.call(this)}
  return page
}
module.exports={enhance,viewFor}
