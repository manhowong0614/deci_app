const {register,api}=require('../../lib/screen')
const {games,path,url,start,gateRows}=require('../../lib/training')
const {catalog,levelAvailability}=require('../../lib/game-catalog')
const status=require('../../lib/training-status')
const levelOrder=['medium','low','high']
function options(unit,game,level,count,cold=false,autoLevel=false){
  const selected=games.find(g=>g.id===game)||games[0]
  const entry=unit.games.find(g=>g.id===selected.id)
  const instant=entry?.level_counts||{}, independent=entry?.cold_level_counts||{}
  const courses=unit.levels||[]
  const enabled=id=>!!(instant[id]||independent[id])
  let selectionNote=''
  if(autoLevel&&!enabled(level)){
    const possible=levelOrder.find(enabled)
    if(possible){level=possible;selectionNote='本玩法当前可从'+courses.find(p=>p.id===level)?.label+'难度开始。'}
  }
  if(selected.id!=='W03')cold=false
  if(selected.id==='W03'&&!(cold?independent:instant)[level]&&(cold?instant:independent)[level]){
    cold=!cold
    selectionNote+='已切换到同一难度的'+(cold?'独立冷题。':'即时练习。')
  }
  const profile=courses.find(p=>p.id===level)
  const available=Number((cold?independent:instant)[level])||0
  const levelOptions=courses.map(p=>({...p,count:Number((cold?independent:instant)[p.id])||0,enabled:enabled(p.id),
    otherCount:Number((cold?instant:independent)[p.id])||0}))
  const alternatives=unit.games.filter(g=>g.id!==selected.id&&levelOrder.some(id=>g.level_counts?.[id]||g.cold_level_counts?.[id])).map(g=>games.find(item=>item.id===g.id)).filter(Boolean).slice(0,4)
  return {selected,game:selected.id,level,count,cold,available,gameHasQuestions:levelAvailability(entry).length>0,instantAvailable:Number(instant[level])||0,coldAvailable:Number(independent[level])||0,levelOptions,selectionNote,alternatives,
    difficulty:profile?.difficulty,wordTier:profile?.word_tier,scoring:entry?.scoring,exploration:entry?.exploration,
    actual:Math.min(available,count||available),difficultyGuide:entry?.difficulty_profiles?.[profile?.difficulty]||''}
}
register({
  data:{sizes:[5,10,20,0],games,selected:games[0],level:'medium',game:'H01',count:5,cold:false,levelOptions:[],...catalog(),optionsOpen:false,launching:false},
  async fetchView(){
    const q=this.query
    if(q.view==='reviews'){
      const review=await api.get('/training/reviews')
      const groups=review.units.map(u=>({...u,breakdown:u.modes.map(m=>(games.find(g=>g.id===m.game)?.name||m.game)+' '+m.count+' 题').join(' · ')}))
      return {view:'reviews',review,groups}
    }
    if(!q.book)return {view:'map',map:{units:[]},notice:'可先浏览全部玩法；选择教材后，进入有可用题目的单元开始挑战。'}
    let map
    try{map=await api.get(path(q.book))}
    catch(e){
      if(e.code!=='NOT_FOUND')throw e
      return {view:'map',map:{units:[]},notice:'当前教材暂无挑战题库，可先浏览全部玩法，或更换教材。'}
    }
    if(!q.unit)q.unit=map.units.find(u=>u.unit_id===map.current_unit&&u.published&&u.unlocked)?.unit_id||map.units.find(u=>u.published&&u.unlocked)?.unit_id
    const node=map.units.find(u=>u.unit_id===q.unit)
    if(!node?.unlocked)return {view:'map',map,notice:q.unit?(node?.published?'请先完成前置单元':'单元题库待发布'):''}
    let unit,review
    try{[unit,review]=await Promise.all([api.get(path(q.book,q.unit)),status.reviews(api)])}
    catch(e){
      if(!['UNIT_LOCKED','CONTENT_UNPUBLISHED'].includes(e.code))throw e
      return {view:'map',map:await api.get(path(q.book)),notice:e.message}
    }
    return {view:'unit',notice:'',node,unit,map,review,gates:gateRows(unit.gates),progressHint:status.progressHint(unit,node),coverageNotice:(unit.stars?.stars||0)<2?status.coverageNotice(unit.mastery_coverage):'',studyStatus:status.studyStatus(unit.recommendation,review,q.book,q.unit),preview:unit.words.map(w=>({en:w.headword,zh:w.gloss_zh,audio_url:w.audio_url||null,source_word_id:w.source_word_id||null})),
      ...catalog(this.data.catalogCategory,this.data.catalogSearch,unit.games),...options(unit,this.data.game,this.data.level,this.data.count,this.data.cold,!this.levelChosen)}
  },
  onLoad(q){const selected=games.find(g=>g.id===q.game);if(selected){this.autoStart=q.start==='1';this.setData({game:q.game,selected,...catalog(selected.category),optionsOpen:true})}},
  async onShow(){
    if(!this.autoStart)return
    this.autoStart=false
    if(this.data.view==='unit'&&this.data.available)await this.launch()
  },
  filterGames(e){this.setData(catalog(e.currentTarget.dataset.category,this.data.catalogSearch,this.data.view==='unit'?this.data.unit?.games:null))},
  searchGames(e){this.setData(catalog(this.data.catalogCategory,e.detail.value,this.data.view==='unit'?this.data.unit?.games:null))},
  clearSearch(){this.setData(catalog(this.data.catalogCategory,'',this.data.view==='unit'?this.data.unit?.games:null))},
  trainingGame(e){this.choose({currentTarget:{dataset:{field:'game',value:e.currentTarget.dataset.game}}});this.setData({optionsOpen:true})},
  closeOptions(){this.setData({optionsOpen:false})},
  pickUnit(e){return this.selectUnit({currentTarget:{dataset:{i:Number(e.detail.value)}}})},
  words(){wx.navigateTo({url:url('dictionary',{book:this.query.book,unit:this.query.unit})})},
  async selectUnit(e){const unit=this.data.map.units[e.currentTarget.dataset.i]
    if(!unit)return
    if(!unit.published){
      this.setData({notice:'本单元的挑战题库待发布，可先浏览下方 24 款玩法，或查看教材词表。'})
      return
    }
    if(!unit.unlocked){
      const prev=this.data.map.units.find(n=>n.unit_id===unit.prerequisite)
      const gaps=gateRows(unit.unlock_gap).map(g=>g.title+' '+g.label).join('；')
      const next=status.studyStatus(unit.recommendation,this.data.review,this.query.book,unit.recommendation?.unit_id)
      wx.showModal({title:'单元待解锁',content:['请先完成 '+(prev?.title||unit.prerequisite),gaps,status.coverageNotice(unit.unlock_coverage),next.title,next.detail,next.upcoming,next.absent].filter(Boolean).join('。'),
        showCancel:!!unit.recommendation?.unit_id,confirmText:unit.recommendation?.unit_id?'查看前置单元':'知道了',success:r=>{
          if(r.confirm&&unit.recommendation?.unit_id){this.query.unit=unit.recommendation.unit_id;this.reload()}
        }});return
    }
    const startGame=this.data.optionsOpen
    this.levelChosen=false;this.query.unit=unit.unit_id;await this.reload()
    if(startGame&&!this.disposed&&!this.data.pageError&&!this.data.refreshError&&this.data.view==='unit'&&this.data.unit.unit_id===unit.unit_id&&this.data.available)return this.launchRound()
  },
  map(){wx.navigateTo({url:url('route',{view:'material',book:this.query.book})})},
  resume(){const round=this.data.map.active;if(round)wx.navigateTo({url:url('session',{id:round.round_id})})},
  async mapPractice(e){
    const {unit}=this.data,source=e.currentTarget.dataset.source
    if(source==='map'&&!this.data.studyStatus?.canPractice)return
    const round=await start({source,book_id:unit.book_id,unit_id:unit.unit_id})
    if(round)wx.navigateTo({url:url('session',{id:round.id})})
  },
  async practiceNext(){
    const {unit,studyStatus:next}=this.data
    if(!next?.canPractice)return
    try{
      const round=await start({source:next.source,book_id:unit.book_id,unit_id:unit.unit_id,...(next.source==='review'?{revision:next.revision}:{})})
      if(round)wx.navigateTo({url:url('session',{id:round.id})})
    }catch(error){if(['NOT_DUE','REVIEW_CHANGED','EMPTY_POOL'].includes(error.code))await this.reload();throw error}
  },
  settings(){
    const game=this.data.optionsOpen?this.data.game:''
    wx.navigateTo({url:url('settings',{view:'material',training:1,game}),events:{materialSaved:({book_id,unit_id})=>{
      if(this.disposed||!book_id)return
      this.query.book=book_id;this.query.unit=unit_id;this.levelChosen=false;this.autoStart=!!game
      this.setData({optionsOpen:!!game})
    }}})
  },
  choose(e){const {field,value}=e.currentTarget.dataset
    if(this.data.view!=='unit'){
      if(field==='game')this.setData({game:value,selected:games.find(g=>g.id===value)})
      return
    }
    if(field==='level'){
      if(!this.data.levelOptions.some(option=>option.id===value&&option.enabled))return
      this.levelChosen=true
    }else if(field==='game'){
      if(value!==this.data.game)this.levelChosen=false
    }else if(field==='cold'){
      const switching=value==='true'
      if(!(switching?this.data.coldAvailable:this.data.instantAvailable))return
    }else if(field!=='count')return
    const next={...this.data,[field]:field==='count'?Number(value):field==='cold'?value==='true':value}
    this.setData(options(next.unit,next.game,next.level,next.count,next.game==='W03'&&next.cold,field==='game'&&!this.levelChosen))
  },
  launch(e){return this.launchRound(e)},
  async launchRound(e){
    if(this.data.launching)return
    let body
    if(this.data.view==='reviews'){
      const group=this.data.groups[e?.currentTarget?.dataset?.i]
      body={source:'review',revision:this.data.review.revision}
      if(group)Object.assign(body,{book_id:group.book_id,unit_id:group.unit_id})
    }else{
      const {unit,game,level,count,cold}=this.data
      if(!unit||!this.data.available)throw new Error('当前玩法和难度暂无可练题目，请选择有题数的难度、其他玩法或单元。')
      body={source:'unit',book_id:unit.book_id,unit_id:unit.unit_id,game,level,count}
      if(game==='W03')body.cold=cold
    }
    this.setData({launching:true})
    try{const round=await start(body);if(round&&!this.disposed)wx.navigateTo({url:url('session',{id:round.id}),fail:()=>wx.showModal({title:'场景暂未打开',content:'本局已保留，请返回首页点击“继续学习”恢复。',showCancel:false})})}
    catch(e){if(['NOT_DUE','REVIEW_CHANGED','UNIT_LOCKED','CONTENT_UNPUBLISHED','EMPTY_POOL'].includes(e.code))await this.reload();throw e}
    finally{if(!this.disposed)this.setData({launching:false})}
  },
  dictionary(e){wx.navigateTo({url:url('dictionary',{id:e.detail.id})})},
  textbookWords(e){wx.navigateTo({url:url('dictionary',{book:this.query.book,unit:e.currentTarget.dataset.unit||this.query.unit})})}
},['launch','selectUnit','map','mapPractice','practiceNext'])
