const studentNav=require('../../lib/student-nav')
const api=require('../../lib/api')
const books=require('../../lib/course-books')
const {image}=require('../../lib/image-assets')

const mascot=image('/assets/themes/xiaode-reading.png')
const comparisonGames=new Set(['radio','relay','picture-reporter','postcard'])
const isComparison=game=>comparisonGames.has(game)

function presentResult(run,start){
  const seconds=Number.isFinite(start)&&run.now>=start?Math.floor(run.now-start):null
  const elapsed=seconds===null?'':[Math.floor(seconds/60),seconds%60].map(n=>String(n).padStart(2,'0')).join(':')
  const result=run.result||{}
  const lesson=run.lesson
  const correct=result.answers_correct??run.correct
  const total=result.answers_total??run.total
  const accuracy=total?Math.round(correct*100/total):0
  const unit=result.unit_progress
  const unitLabel=result.unit_label||`Unit ${lesson.unit_no}`
  const certificate=!!(result.unit_complete&&result.lesson_passed&&result.unit_stars)
  const elapsedPractice=run.mode==='practice'||run.mode==='trial'||run.mode==='unit-match'
  const passed=run.status==='passed'
  const comparison=isComparison(run.game)
  // A rounded percentage, a corrected answer or a self-check is not a perfect first pass.
  const perfect=!!(result.lesson_passed&&passed&&!comparison&&total>0&&correct===total&&!result.corrected)
  const outcome=certificate?'unit':perfect?'perfect':result.lesson_passed?'first':
    comparison?'compare':elapsedPractice?'practice':passed?'passed':'retry'
  const title={unit:'整单元通关！',perfect:'完美通关！',first:'首次通关！',compare:'对照练习完成',
    practice:'本局练习完成',passed:'挑战完成',retry:'这次还差一点'}[outcome]
  const encouragement=outcome==='retry'?(result.hard_points<result.hard_needed?'先巩固重点题，再挑战一次。':'看看错题，再来一次吧。'):
    perfect?'每一题都一次答对了！':result.lesson_passed?'已解锁后续学习内容':''
  return {
    ...result,certificate,title,elapsed,mascot,correct,total,accuracy,comparison,perfect,outcome,encouragement,
    unitLabel,
    caption:run.mode==='unit-match'?unitLabel+' · 整单元复习':result.extension?'本册词汇 · 原创拓展':
      result.unit_practice?unitLabel+' · 本单元巩固':result.book_practice?'全册练习':`${unitLabel} · 第 ${lesson.lesson_no} ${result.lesson_label||'关'}`,
    unitPercent:unit?.total?Math.round(unit.done*100/unit.total):0,
    hasWords:!!result.words?.length,
    canContinueGame:!['unit-match','trial'].includes(run.mode),
    practice:elapsedPractice,
    nextLabel:result.book_complete?'再玩一局':result.next?'下一局':passed||elapsedPractice?'再玩一局':'再挑战一次',
    primary:result.book_complete||run.mode==='unit-match'?'返回教材地图':result.next?'换个游戏闯关':
      result.book_practice||result.unit_practice||isComparison(run.game)?'选择过关游戏':'返回游戏列表'
  }
}

function line(ctx,text,x,y,size,color,bold=false){
  ctx.fillStyle=color
  ctx.font=`${bold?'bold ':''}${size}px sans-serif`
  ctx.fillText(text,x,y,560)
}

function paintAward(canvas,view,{name,book}){
  canvas.width=720
  canvas.height=920
  const ctx=canvas.getContext('2d')
  const background=ctx.createLinearGradient(0,0,0,920)
  background.addColorStop(0,'#fff9e6')
  background.addColorStop(1,'#e9f3d4')
  ctx.fillStyle=background
  ctx.fillRect(0,0,720,920)
  ctx.lineWidth=3
  ctx.strokeStyle='#91a862'
  ctx.strokeRect(25,25,670,870)
  ctx.strokeStyle='#d2a94e'
  ctx.strokeRect(37,37,646,846)
  ctx.textAlign='center'
  line(ctx,'得词',360,110,32,'#4e713b',true)
  line(ctx,'学习奖状',360,205,70,'#284933',true)
  line(ctx,name||'得词学员',360,290,40,'#284933',true)
  line(ctx,book||'教材闯关',360,360,28,'#55734a')
  line(ctx,`${view.unitLabel} · ${view.unit_stars} 星通关`,360,433,44,'#795413',true)
  line(ctx,view.unit_progress?`完成 ${view.unit_progress.done} / ${view.unit_progress.total} 关`:'单元挑战完成',360,496,28,'#55734a')
  line(ctx,'小得与你一起进步',360,792,30,'#4e713b',true)
  line(ctx,view.completed_on||'',360,845,24,'#55734a')
  return new Promise(resolve=>{
    const art=canvas.createImage()
    const done=()=>{
      clearTimeout(timer)
      art.onload=null
      art.onerror=null
      resolve()
    }
    const timer=setTimeout(done,1500)
    art.onload=()=>{ctx.drawImage(art,266,545,188,212);done()}
    art.onerror=done
    art.src=mascot
  })
}

const methods={
  resultHome(){
    if(!this.data.openingRound&&!this.data.busy)wx.switchTab({url:'/pages/home/home'})
  },
  openMemberOffer(){studentNav.membership(this,this.data.missionRound.mode)},
  async nextCourseRound(){
    const {resultView,missionRound,openingRound,busy}=this.data
    if(this.closed||this.matchHidden||!resultView?.canContinueGame||openingRound||busy)return
    this.setData({openingRound:true,roundNotice:'',memberOffer:false})
    try{
      // Re-read the account frontier after settlement, including a changed unit or a completed book.
      const root=books.root(this.mission.book)+'/mission'
      const menu=await api.get(root,{context:'catalogue'})
      if(this.closed||this.matchHidden)return
      const game=missionRound.game
      const skill=menu.groups.find(group=>group.games.some(item=>item.id===game))
      const option=books.gameOption(menu,skill,skill?.games.find(item=>item.id===game),game)
      if(menu.legacy_active||books.activeRun(menu)&&!option.active){
        this.setData({roundNotice:'已有其他游戏进行中，请回到游戏列表继续。'})
        return
      }
      if(!option.allowed||option.quotaBlocked){
        this.setData({roundNotice:option.label,memberOffer:option.memberOffer})
        return
      }
      const body={lesson_id:menu.lesson.id,game,mode:option.mode,replace:false}
      const {run}=await api.post(root+'/rounds',body,{compact:1})
      if(this.closed)return
      if(!run?.item||run.game!==game||run.status!=='active'||run.id===missionRound.id){
        this.setData({roundNotice:'未能取得新题，请重试或返回游戏列表。'})
        return
      }
      this.mission={...this.mission,...body,mode:run.mode,lesson_id:run.lesson.id}
      this.setData({plus:!!menu.plus})
      this.stopMatchSound()
      this.applyMission(run)
      if(!this.matchHidden)wx.pageScrollTo?.({scrollTop:0,duration:0})
    }catch(error){
      if(!this.closed)this.setData({roundNotice:error.message||'暂时无法开始下一局，请重试。',memberOffer:error.code==='MISSION_PRACTICE_DONE'&&!this.data.plus})
    }finally{
      if(!this.closed)this.setData({openingRound:false})
    }
  },
  toggleResultWords(){this.setData({resultWordsOpen:!this.data.resultWordsOpen})},
  openBattleReport(){
    const report=this.data.resultView?.report_id
    if(report)wx.navigateTo({url:'/pages/desk-pk/desk-pk?'+api.query({report})})
  },
  openCertificate(){
    if(this.data.resultView?.certificate)this.setData({certificateOpen:true})
  },
  closeCertificate(){if(!this.data.certificateBusy)this.setData({certificateOpen:false})},
  async loadCertificateName(){
    try{
      const profile=await api.get('/me')
      if(!this.closed)this.setData({certificateName:profile.nickname})
    }catch{}
  },
  courseResultNext(){
    const {resultView}=this.data
    const book=this.mission.book
    if(resultView?.book_complete||this.mission.mode==='unit-match'){
      const url=books.mapPage+'&'+api.query({book})
      const previous=getCurrentPages().slice(-2,-1)[0]
      if(previous?.route==='pages/course-route/course-route')studentNav.leave(this,url)
      else wx.redirectTo({url})
    }else if(this.mission.mode==='trial'){
      this.backToMission()
    }else{
      this.courseResultGames()
    }
  },
  courseResultGames(){
    const previous=getCurrentPages().slice(-2,-1)[0]
    const url=books.gamesPage+'?'+api.query({book:this.mission.book})
    if(previous?.route==='pages/course-games/course-games'){
      previous.focusRequired=true
      studentNav.leave(this,url)
      return
    }
    wx.redirectTo({url})
  },
  resultUnitMatch(){
    const lesson=this.data.missionRound.lesson
    wx.navigateTo({url:books.unitMatchPage(this.mission.book,lesson.unit_id,lesson.id)})
  },
  async exportCertificate(event){
    if(this.data.certificateBusy||!this.data.resultView?.certificate)return
    const share=event.currentTarget.dataset.action==='share'
    if(share&&!wx.showShareImageMenu){
      wx.showToast({title:'请保存奖状后分享',icon:'none'})
      return
    }
    this.setData({certificateBusy:true})
    try{
      const canvas=await new Promise(resolve=>wx.createSelectorQuery().select('#course-award-canvas').fields({node:true}).exec(rows=>resolve(rows?.[0]?.node)))
      if(!canvas)throw new Error('奖状暂时无法生成')
      await paintAward(canvas,this.data.resultView,{name:this.data.certificateName,book:this.data.bookTitle})
      const file=await new Promise((resolve,reject)=>wx.canvasToTempFilePath({
        canvas,width:canvas.width,height:canvas.height,destWidth:canvas.width,destHeight:canvas.height,
        success:response=>resolve(response.tempFilePath),fail:reject
      }))
      if(share){
        await new Promise((resolve,reject)=>wx.showShareImageMenu({path:file,success:resolve,fail:reject}))
      }else{
        await new Promise((resolve,reject)=>wx.saveImageToPhotosAlbum({filePath:file,success:resolve,fail:reject}))
        wx.showToast({title:'奖状已保存'})
      }
    }catch(error){
      if(!/cancel/i.test(error.errMsg||'')){
        wx.showToast({title:/auth|authorize|permission/i.test(error.errMsg||'')?'请在微信设置中允许保存照片':'暂时无法导出奖状，请重试',icon:'none'})
      }
    }finally{
      if(!this.closed)this.setData({certificateBusy:false})
    }
  }
}

module.exports={methods,presentResult,isComparison}
