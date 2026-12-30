const {register,api,confirm}=require('../../lib/screen')
const appearance=require('../../lib/appearance')
const personal=require('../../lib/personal')
const playback=require('../../lib/game-audio')
const training=require('../../lib/training')
const contentPreview=require('../../lib/content-preview')
const studentNav=require('../../lib/student-nav')
const courseBooks=require('../../lib/course-books')
const soundOptions=[
  {id:'game_sound',title:'游戏音效',description:'答对、答错与通关音效'},
  {id:'background_music',title:'背景音乐',description:'游戏中轻柔播放，离开游戏自动停止'},
  {id:'encouragement',title:'鼓励语音',description:'连击、通关及答错时的中英双语鼓励'}
]
const goals=[5,10,15,20,30,50]
function selected(options){return new Promise(resolve=>wx.showActionSheet({
  itemList:options,success:r=>resolve(r.tapIndex),fail:()=>resolve(-1)}))}
function message(title,content){require('../../lib/learning-dialog').show({title,content,showCancel:false})}
const {catalogGoals,catalogMaterials,school,sourceMaterial,textbookMaterial,selection,selectionView,materialScroll,coverError}=require('../../lib/materials')
register({
  data:{themes:appearance.themes,soundOptions,moreSettingsOpen:false,materialPreviewOpen:false,contentRows:[],contentLoading:false,contentError:'',contentCursor:null},
  onLoad(q){const view=['material','appearance'].includes(q.view)?q.view:'';this.setData({view,appearanceOpen:view==='appearance',trainingMaterial:view==='material'&&q.training==='1',trainingGame:training.games.find(g=>g.id===q.game)||null,trainingFree:q.mode==='free'})
    if(view)wx.setNavigationBarTitle?.({title:view==='appearance'?'外观与动效':'当前教材'})
  },
  async fetchView(){
    if(!this.data.view)return this.accountSettings()
    if(this.data.view==='appearance'){
      const [me,stock]=await Promise.all([api.get('/me'),api.get('/shop/goods').catch(()=>null)])
      const ownedThemes=(stock?.items||[]).filter(item=>item.category==='theme'&&item.usable)
        .map(item=>({id:item.id,title:item.title,art:item.image_url?api.resource(item.image_url):''}))
      return {me,ownedThemes,themeLoadFailed:!stock}
    }
    let sourceError=''
    const [me,books,dictionary]=await Promise.all([api.get('/me'),api.get('/books',{scope:'all',study:1}),
      api.get('/dictionary/categories',{study:1}).catch(e=>{sourceError=e.message;return {items:[]}})])
    this.catalog=[...books.items.map(textbookMaterial),...catalogMaterials(dictionary)]
    const pending=this.data.materialPreviewOpen&&this.data.material
    if(pending&&!this.catalog.some(r=>r.id===pending.id&&r.kind===pending.kind))this.catalog.push(pending)
    const current=me.source_book?sourceMaterial(me.source_book):this.catalog.find(r=>r.kind==='textbook'&&r.id===me.book_id)
    const draft=this.data.materialPreviewOpen&&this.catalog.find(r=>r.id===this.data.material?.id&&r.kind===this.data.material?.kind)
    const requested=!this.materialAutoPreviewOpened&&this.query.preview==='1'?this.catalog.find(r=>r.id===this.query.book&&r.kind==='textbook'):null
    const saved=draft||requested||current
    const goal=saved?.goal||me.stage||'primary'
    const materialGoals=catalogGoals(this.catalog,true).map(g=>({...g,label:{primary:'小学',junior:'初中',senior:'高中'}[g.id]||g.name}))
    const savedTitle=current?.kind==='textbook'?[current.group,current.title].join(' · '):current?.title
    return {me,materialGoals,savedTitle:savedTitle||'',sourceError,...selection(this.catalog,goal,{...saved,unit:draft?this.data.unit?.id:requested?.id!==current?.id&&requested?requested.units[0]?.id:me.unit_id})}
  },
  onShow(){if(this.data.view==='material'&&this.query.preview==='1'&&!this.materialAutoPreviewOpened&&this.data.material){this.materialAutoPreviewOpened=true;return this.openMaterialPreview()}},
  async accountSettings(){
    let me
    try{me=await api.get('/me')}catch(e){if(e.code!=='LOGIN_REQUIRED')throw e}
    const prefs=me?personal.remember(me.preferences):personal.cache()
    let savedTitle='',courseBook=null,reminder={available:false}
    if(me){
      const [books,config,current]=await Promise.all([me.book_id?api.get('/books').catch(()=>({items:[]})):null,
        api.get('/me/reminder').catch(e=>({available:false,error:e.message})),courseBooks.current().catch(()=>null)])
      const book=books?.items.find(b=>b.id===me.book_id)
      savedTitle=me.source_book?.title_zh||(book?book.edition+' · '+book.volume:'')
      reminder=config
      courseBook=current
    }
    return {me:me||null,displayName:personal.displayName(me?.nickname),avatar:personal.avatar(me?.avatar),
      avatarArt:me?.avatar_url?api.resource(me.avatar_url):'',prefs,reminder,savedTitle,courseBook,version:personal.version(),
      voiceStyle:personal.voiceName(prefs.voice_style),voiceMode:personal.voiceName(personal.voiceMode(prefs.voice_style,me?.stage))}
  },
  toggleMoreSettings(){this.setData({moreSettingsOpen:!this.data.moreSettingsOpen})},
  requireAccount(){if(this.data.me)return true;this.openSignin();return false},
  material(){wx.navigateTo({url:courseBooks.pickerPage})},
  legacyMaterial(){if(this.requireAccount())wx.navigateTo({url:'/pages/settings/settings?view=material'})},
  appearanceSettings(){if(this.requireAccount())wx.navigateTo({url:'/pages/settings/settings?view=appearance'})},
  operations(){if(this.requireAccount())wx.navigateTo({url:'/pages/operations/operations'})},
  async nickname(){
    if(!this.requireAccount())return
    const name=await require('../../lib/learning-dialog').show({title:'修改昵称',editable:true,
      confirmText:'保存',content:this.data.me.nickname||''})
    if(!name||name===this.data.me.nickname)return
    if(Array.from(name).length>30)throw new Error('昵称最多 30 个字')
    await api.put('/me/profile',{nickname:name});await this.reload()
  },
  async chooseAvatar(){
    if(!this.requireAccount())return
    if(this.data.me.shop_looks?.frame){studentNav.open(this,'/pages/mall/detail?id='+encodeURIComponent(this.data.me.shop_looks.frame));return}
    const i=await selected(personal.avatars.map(a=>a.icon+' '+a.name))
    if(i<0)return
    await api.put('/me/profile',{avatar:personal.avatars[i].id});await this.reload()
  },
  async savePreference(key,value){
    const prefs=this.data.prefs
    this.setData({prefs:{...prefs,[key]:value}})
    try{
      const update=await api.put('/me/preferences',{[key]:value})
      const saved=personal.remember(update)
      this.setData({prefs:saved,voiceStyle:personal.voiceName(saved.voice_style),
        voiceMode:personal.voiceName(personal.voiceMode(saved.voice_style,this.data.me?.stage))})
    }catch(e){this.setData({prefs});throw e}
  },
  async sound(e){
    const key=e.currentTarget.dataset.id
    if(!this.requireAccount()){this.setData({prefs:{...this.data.prefs}});return}
    await this.savePreference(key,e.detail.value)
  },
  async voice(){
    if(!this.requireAccount())return
    const i=await selected(personal.voices.map(v=>v.name))
    if(i>=0)await this.savePreference('voice_style',personal.voices[i].id)
  },
  async goal(){
    if(!this.requireAccount())return
    const i=await selected(goals.map(n=>n+' 词/天'))
    if(i>=0)await this.savePreference('daily_goal',goals[i])
  },
  async reminder(){
    if(!this.requireAccount())return
    const config=this.data.reminder
    if(config.scheduled){message('已设置提醒','明天可收到一次微信学习提醒。');return}
    if(!config.available){message('暂未开通',config.error||'微信学习提醒尚未配置。');return}
    if(!config.checkin){message('先完成今天的签到','签到后可以订阅明天 18:00 的一次学习提醒。');return}
    if(!wx.requestSubscribeMessage)throw new Error('当前微信版本不支持订阅提醒')
    const reply=await new Promise((resolve,reject)=>wx.requestSubscribeMessage({
      tmplIds:[config.template_id],success:resolve,fail:()=>reject(new Error('微信订阅未完成，请重试'))}))
    if(reply[config.template_id]!=='accept')return
    await api.post('/me/reminder',{code:await api.wxCode(),day:config.day})
    await this.reload()
    message('已设置提醒',config.send_day+' 18:00 可收到一次学习提醒。')
  },
  legal(e){personal.account(e.currentTarget.dataset.view)},
  support(e){if(this.requireAccount())personal.account(e.currentTarget.dataset.view)},
  onShareAppMessage:personal.share,
  async clearCache(){
    if(!await confirm('清除教材和配置缓存？','学习进度、录音草稿、账号和偏好都保留。','清除缓存'))return
    personal.clearLocalCache()
    wx.showToast({title:'缓存已清除',icon:'success'})
  },
  async guide(){
    if(!await confirm('重看玩法说明？','下次打开各款游戏时会重新显示玩法说明。','重看'))return
    playback.resetTutorials();wx.showToast({title:'已重置玩法说明',icon:'success'})
  },
  async logout(){
    if(!await confirm('退出登录？','学习进度会保留，可以随时重新登录。','退出'))return
    try{await api.signOut()}finally{
      const stack=typeof getCurrentPages==='function'?getCurrentPages():[]
      const openProfile=()=>wx.redirectTo({url:'/pages/profile/profile'})
      if(stack.at(-2)?.route==='pages/profile/profile')studentNav.leave(this,'/pages/profile/profile')
      else openProfile()
    }
  },
  toggleAppearance(){this.setData({appearanceOpen:!this.data.appearanceOpen})},
  materialScroll,coverError,
  choose(e){selectionView(this,selection(this.catalog,e.currentTarget.dataset.id))},
  kind(e){selectionView(this,selection(this.catalog,this.data.goal,{kind:e.currentTarget.dataset.id}))},
  group(e){selectionView(this,selection(this.catalog,this.data.goal,{kind:this.data.kind,group:e.currentTarget.dataset.id}))},
  book(e){
    const book=this.data.volumes[Number(e.currentTarget.dataset.i)]
    if(!book||book.catalogOnly)return
    if(book.selfStudy)return studentNav.open(this,courseBooks.contentPage({book:book.id}))
    const previous=book.id===this.data.material?.id?this.data.unit?.id:null
    const unit=previous||(book.units.find(item=>item.word_count>0)||book.units[0])?.id
    this.setData(selection(this.catalog,this.data.goal,{...book,unit}))
    return this.openMaterialPreview()
  },
  ...contentPreview.methods,
  onUnload(){contentPreview.cancel(this)},
  openMaterialPreview(){
    const material=this.data.material
    if(!material||material.catalogOnly)return
    if(material.selfStudy)return studentNav.open(this,courseBooks.contentPage({book:material.id}))
    this.setData({materialPreviewOpen:true,materialPreviewStage:this.data.materialGoals?.find(g=>g.id===material.goal)?.label||material.goalName||'',contentScrollTop:0})
    studentNav.refresh(this)
    return contentPreview.load(this,{kind:material.kind,book:material.id,unit:this.data.unit?.id})
  },
  closeMaterialPreview(){contentPreview.cancel(this);this.setData({materialPreviewOpen:false,contentLoading:false});studentNav.refresh(this)},
  previewCoverError(){this.setData({'material.cover':''})},
  previewMaterialUnit(e){
    const i=Number(e.currentTarget.dataset.i),unit=this.data.units[i]
    if(!unit)return
    this.setData({unitIndex:i,unit,contentScrollTop:0})
    return contentPreview.load(this,{kind:this.data.material.kind,book:this.data.material.id,unit:unit.id})
  },
  unit(e){const unitIndex=Number(e.detail.value);this.setData({unitIndex,unit:this.data.units[unitIndex]})},
  async confirm(e){
    const {goal,material,me,unit}=this.data
    const onlyStage=e?.currentTarget?.dataset?.action==='stage'
    if(this.data.trainingMaterial&&onlyStage)throw new Error('请先选择教材或词书')
    if(!material && !onlyStage)throw new Error('请先选择学习方向和具体册次')
    if(!onlyStage && material.wordCount===0)throw new Error('本册暂无词条，请选择其他册次')
    if(!onlyStage && material.kind==='textbook' && (!unit||unit.word_count===0))throw new Error('请选择有词条的单元')
    if(onlyStage && !school.includes(goal))return
    if(school.includes(goal) && goal!==me.stage){
      try{await api.put('/me/stage',{stage:goal})}
      catch(err){
        if(err.code!=='ACTIVE_ROUND')throw err
        if(await confirm('有待完成的挑战','完成或结束原局后，即可切换学段并保存教材。','查看挑战'))
          wx.navigateTo({url:api.roundUrl({id:err.round_id})})
        return
      }
      getApp().globalData.selectedChapter=null
    }
    const payload={book_id:null}
    if(!onlyStage){
      if(material.kind==='dictionary')payload.dictionary_slug=material.id
      else Object.assign(payload,{book_id:material.id,unit_id:unit?.id||null})
    }
    this.setData({materialSaving:true})
    let saved
    try{saved=await api.put('/me/book',payload)}finally{if(!this.disposed)this.setData({materialSaving:false})}
    if(this.disposed)return
    if(this.data.trainingMaterial&&material.kind==='dictionary'){
      wx.redirectTo({url:training.url('route',{view:'material'})});return
    }
    if(this.data.trainingMaterial){
      const selection={book_id:saved?.book_id||payload.book_id,unit_id:saved?.unit_id??payload.unit_id}
      const game=this.data.trainingGame?.id
      const url=training.url('training',{book:selection.book_id,unit:selection.unit_id,game,start:game?1:null,mode:this.data.trainingFree?'free':null})
      const channel=this.getOpenerEventChannel?.()
      if(!channel?.emit||!wx.navigateBack){wx.redirectTo({url});return}
      channel.emit('materialSaved',selection)
      studentNav.leave(this,url);return
    }
    wx.switchTab({url:'/pages/home/home'})
  },
  themeStore(){studentNav.open(this,'/pages/mall/mall?category=theme')},
  async look(e){
    const {field,value}=e.currentTarget.dataset
    if(field==='shopTheme'){
      if(value===this.data.shopTheme||!this.data.ownedThemes?.some(item=>item.id===value))return
      this.setData({themeSaving:true})
      try{
        await api.post('/shop/goods/'+encodeURIComponent(value)+'/use')
        if(!this.disposed)await this.reload()
      }finally{if(!this.disposed)this.setData({themeSaving:false})}
      return
    }
    if(field==='themeId'&&value===appearance.themes[0].id&&this.data.shopTheme){
      await api.post('/shop/goods/'+encodeURIComponent(this.data.shopTheme)+'/remove')
      await this.reload()
      return
    }
    await appearance.setPreference(this,field,value)
  }
},['confirm','look','nickname','chooseAvatar','sound','voice','goal','reminder','clearCache','guide','logout'])
