const studentNav=require('../../lib/student-nav')
const {register,api,confirm}=require('../../lib/screen')
const books=require('../../lib/course-books')
const {groups,entries}=require('../../lib/published-games')
const {image}=require('../../lib/image-assets')
const {games:textbook}=require('../../lib/textbook-games')
const {games:writing}=require('../../lib/writing-games')

function catalogue(mission){
  const available=new Map((mission?.groups||[]).flatMap(group=>group.games.map(game=>[game.id,{group,game}])))
  const menu=groups.map(group=>({...group,games:group.games.map(entry=>{
    const selection=available.get(entry.id)
    const {game,group:skill}=selection||{}
    const brief=entry.id==='match'?'把词卡和对应释义配对，消除整组卡片。':(writing[entry.id]||textbook[entry.id])?.brief
    const option=books.gameOption(mission,skill,game,entry.id)
    return {...entry,brief,cover:image(entry.cover)||entry.cover,...option,extension:!!game?.extension,
      skill:skill?.id||'',skillLabel:skill?.label||'',selfCheck:!!game?.comparison,wholeBook:!!game?.book_practice||!!game?.unit_practice}
  }).filter(Boolean)})).filter(group=>group.games.length)
  const visible=menu.flatMap(group=>group.games)
  for(const item of mission?.recommendations||[]){
    const eligible=visible.filter(g=>g.skill===item.skill&&g.allowed&&g.advances&&!g.selfCheck&&!g.active)
    const best=eligible.find(g=>!g.wholeBook)||eligible[0]
    if(!best)continue
    best.recommended='建议先练 · '+best.skillLabel
    best.reason='近期首答 '+item.correct+'/'+item.total+'，一起巩固'
    break
  }
  return menu
}

function browse(groups, category, query){
  const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean)
  const matches=groups.map(group=>({
    id:group.id,title:group.lobbyLabel,
    games:group.games.filter(game=>{
      const text=[game.name,game.brief,game.skillLabel,group.label,group.lobbyLabel,group.id==='listen'?'听写 听力':group.id==='recognize'?'识词':''].join(' ').toLowerCase()
      return terms.every(term=>text.includes(term))
    })
  }))
  const priority=game=>game.active?0:!game.allowed?5:game.recommended?1:game.advances?2:3
  for(const group of matches)group.games.sort((a,b)=>priority(a)-priority(b))
  const all={id:'all',title:'全部',games:matches.flatMap(group=>group.games).sort((a,b)=>priority(a)-priority(b))}
  const selected=matches.find(group=>group.id===category)||all
  const categories=[all,...matches].map(group=>({id:group.id,title:group.title,count:group.games.length}))
  return {categories,results:selected.games,heading:selected.title}
}

function bookHeading(title=''){
  // Keep the grade and volume together when a publisher takes a second line.
  const suffix=title.match(/(?:[一二三四五六七八九十0-9]+年级|[初高][一二三])(?:[上下全]册|[（(][上下][)）]|[上下])?$/)
  const volumeTitle=suffix?.[0]||''
  return {editionTitle:volumeTitle?title.slice(0,-volumeTitle.length):title,volumeTitle}
}
function previousTitle(requested){
  const source=typeof getCurrentPages==='function'&&getCurrentPages().slice(-2,-1)[0]
  const book=['pages/home/home','pages/home/classic'].includes(source?.route)?source.data.courseBook:
    source?.route==='pages/course-route/course-route'?source.data.course?.book:null
  return book&&(!requested||book.id===requested)?book.title:''
}
const initial=catalogue()
const sources=[{id:'learned',label:'已学范围'},{id:'unit',label:'整单元'}]
const difficulties=[{id:'easy',label:'轻松'},{id:'normal',label:'标准'},{id:'hard',label:'进阶'}]
const deadlines=[{value:10,label:'10 分钟'},{value:30,label:'30 分钟'},{value:60,label:'1 小时'}]
register({
  data:{inlineLoading:true,groups:initial,book:null,editionTitle:'',volumeTitle:'',mission:null,guest:false,opening:false,notice:'',
    category:'all',query:'',listTop:0,...browse(initial,'all',''),
    pkOpen:false,pkBook:null,pkLesson:null,pkUnits:[],pkUnit:null,pkUnitIndex:0,pkScope:'learned',pkSourceNote:'',
    pkRules:false,pkGames:[],pkGame:null,pkNotice:'',pkLoading:false,pkBusy:false,
    pkDifficulty:'normal',pkMinutes:30,sources,difficulties,deadlines},
  onLoad(query){
    this.requestedBook=books.lessonFromQuery(query.book)
    // Only borrow the title. Permissions, progress and the active lesson come from this page's request.
    const title=previousTitle(this.requestedBook)
    const focus=groups.some(group=>group.id===query.focus)?query.focus:''
    if(title||focus)this.setData({...bookHeading(title),...(focus?{category:focus,...browse(initial,focus,'')}:{})})
    this.openPkInitially=query.mode==='pk'
    if(this.openPkInitially&&query.book&&query.lesson)this.pkContext={book:books.lessonFromQuery(query.book),
      lesson:books.lessonFromQuery(query.lesson),unit:books.lessonFromQuery(query.unit),game:query.game,report:query.report}
  },
  withFilters(mission, view){
    const games=catalogue(mission)
    const tip=!mission?'':mission.completed?'本册已通关，任选游戏巩固':mission.ready?
      '任选一款「达标过关」游戏，达到 '+mission.pass_percent+'% 并通过重点题':'本关题目待补，可先巩固'
    const run=books.activeRun(mission)
    const previousGame=run&&!games.some(group=>group.games.some(game=>game.active))
      ?{...entries[run.game],mode:run.mode}:null
    const category=!this.focusRequired&&games.some(g=>g.id===this.data.category)?this.data.category:'all'
    const query=this.focusRequired?'':this.data.query
    const title=view.book?.title||''
    const heading=title===this.data.editionTitle+this.data.volumeTitle?{}:bookHeading(title)
    return {...view,...heading,mission,tip,category,query,previousGame,groups:games,...browse(games,category,query)}
  },
  applyFilters(category, query){
    this.focusRequired=false
    const listTop=this.listOffset||0
    this.setData({category,query,listTop,...browse(this.data.groups,category,query)},()=>{
      if(listTop)this.setData({listTop:0})
    })
  },
  selectCategory(e){
    const id=e.currentTarget.dataset.id
    if(this.data.categories.some(category=>category.id===id))this.applyFilters(id,this.data.query)
  },
  search(e){
    const query=e.detail.value
    if(query!==this.data.query)this.applyFilters('all',query)
  },
  searchAll(){this.applyFilters('all',this.data.query)},
  clearSearch(){this.applyFilters(this.data.category,'')},
  blurSearch(){this.setData({searchOpen:false})},
  focusSearch(){this.setData({searchOpen:false},()=>this.setData({searchOpen:true}))},
  continueFree(e){return this.pick(e,true)},
  recordListOffset(e){this.listOffset=e.detail.scrollTop},
  async fetchView(){
    try{
      const version=this.sequence
      const list=await books.shelf({catalogue:1,book:this.requestedBook,
        current:this.requestedBook||books.guestSelection()?undefined:1})
      if(version!==this.sequence)return
      const book=books.pageBook(this,list)
      if(!book)return this.withFilters(null,{book:null,guest:false,notice:'暂无已发布的教材。'})
      const mission=list.catalogue?.book===book.id?list.catalogue:await api.get(books.root(book.id)+'/mission',{context:'catalogue'})
      return this.withFilters(mission,{book,guest:false,notice:''})
    }catch(error){
      if(error.code!=='LOGIN_REQUIRED'&&error.code!=='SESSION_EXPIRED')throw error
      return this.withFilters(null,{book:null,guest:true,notice:''})
    }
  },
  async onShow(){
    if(this.data.opening)this.setData({opening:false})
    if(this.focusRequired){
      this.focusRequired=false
      if(this.listOffset)this.setData({listTop:this.listOffset},()=>this.setData({listTop:0}))
    }
    if(this.openPkInitially){this.openPkInitially=false;return this.togglePk()}
    if(this.pendingPkBook){
      const id=this.pendingPkBook
      this.pendingPkBook=null
      if(this.data.pkOpen)return this.loadPk(id)
    }
  },
  openMap(){
    if(this.data.refreshing)return
    const url=books.mapPage+'&'+api.query({book:this.data.book?.id})
    const previous=typeof getCurrentPages==='function'&&getCurrentPages().slice(-2,-1)[0]
    if(previous?.route==='pages/course-route/course-route'&&previous.bookId===this.data.book?.id){
      studentNav.leave(this,url)
    }else studentNav.open(this,url)
  },
  togglePk(){
    if(this.data.loading||this.data.refreshing||this.data.opening||this.data.pkOpen)return
    if(this.data.guest){this.openSignin();return}
    this.setData({pkOpen:true})
    const {pkBook,pkUnits,pkUnitIndex}=this.data
    return this.loadPk(pkBook||this.pkContext?.book||this.data.book,pkUnits[pkUnitIndex]?.id||this.pkContext?.unit)
  },
  closePk(){
    if(this.data.pkBusy)return
    this.pkRequest=(this.pkRequest||0)+1
    this.setData({pkOpen:false,pkLoading:false,pkRules:false})
  },
  async loadPk(selection,unitId){
    const request=this.pkRequest=(this.pkRequest||0)+1
    const scope=this.data.pkScope
    this.setData({pkLoading:true,pkNotice:'',pkGames:[],pkGame:null,pkLesson:null,pkSourceNote:'',pkAlternative:null})
    try{
      const book=typeof selection==='string'?books.resolved(await books.shelf(),selection):selection
      if(!book)throw new Error('请先选择一本已发布的教材。')
      const preferred=this.pkContext?.book===book.id?this.pkContext:null
      const options=await api.get('/desk-pk/options',{
        book:book.id,scope,unit_id:unitId,lesson_id:unitId?undefined:preferred?.lesson,report_id:preferred?.report
      })
      if(request!==this.pkRequest||this.disposed)return
      const allowed=new Set(options.games)
      const pkGames=initial.flatMap(group=>group.games).filter(game=>allowed.has(game.id))
      if(preferred?.report&&allowed.has(preferred.game)&&!pkGames.some(game=>game.id===preferred.game)){
        const entry=entries[preferred.game]
        pkGames.unshift({...entry,cover:image(entry.cover),brief:(writing[entry.id]||textbook[entry.id])?.brief})
      }
      const pkGame=pkGames.find(game=>game.id===(this.pkPreferredGame||preferred?.game))||pkGames[0]||null
      const units=options.units.map(unit=>({...unit,display:unit.label+' · '+unit.learned+'/'+unit.total+' 课'}))
      const other=[...units].reverse().find(unit=>unit.id!==options.unit_id&&(scope==='unit'?unit.complete:unit.learned))
      const learned=[...units].reverse().find(unit=>unit.learned)
      const alternative=other?{unit:other.id,scope,label:'切换到 '+other.label}:
        scope==='unit'&&learned?{unit:learned.id,scope:'learned',label:'用 '+learned.label+' 的已学范围'}:null
      const pkSourceNote=scope==='unit'
        ?options.whole_available?'同桌也通过所有课次后，才会跨课出题。'
          :options.learned===options.total?'这个单元的教材内容尚未完整发布。':`你已通过 ${options.learned} / ${options.total} 课，学完整个单元后可发起。`
        :options.learned?'同桌应战后，从双方都通过的课次抽题。':'通过本单元至少一课，就能发起挑战。'
      this.setData({pkBook:book,pkLesson:options.lesson,pkUnits:units,pkSourceNote,pkAlternative:pkGame?null:alternative,
        pkUnit:units.find(unit=>unit.id===options.unit_id),pkGameCount:pkGames.length,
        pkUnitIndex:units.findIndex(unit=>unit.id===options.unit_id),pkGames,pkGame,pkLoading:false,
        pkNotice:!pkGame&&options.learned&&(scope==='learned'||options.whole_available)?'这个范围暂时没有足够的对战题目。':''})
    }catch(error){
      if(request!==this.pkRequest||this.disposed)return
      this.setData({pkLoading:false,pkNotice:error.message||'对战题目加载失败，请重新选教材。'})
    }
  },
  choosePkBook(){
    if(this.data.pkBusy)return
    books.openPracticePicker('pk',this.data.pkBook?.id||this.data.book?.id,id=>{this.pendingPkBook=id})
  },
  selectPkUnit(e){
    if(this.data.pkBusy)return
    const index=Number(e.detail.value)
    const unit=this.data.pkUnits[index]
    if(unit&&index!==this.data.pkUnitIndex){
      this.setData({pkUnitIndex:index})
      return this.loadPk(this.data.pkBook,unit.id)
    }
  },
  selectPkScope(e){
    const id=e.currentTarget.dataset.id
    if(this.data.pkBusy||this.data.pkLoading||id===this.data.pkScope||!sources.some(source=>source.id===id))return
    this.setData({pkScope:id})
    return this.loadPk(this.data.pkBook,this.data.pkUnits[this.data.pkUnitIndex]?.id)
  },
  usePkAlternative(){
    const {pkAlternative,pkBook,pkLoading,pkBusy}=this.data
    if(!pkAlternative||pkLoading||pkBusy)return
    this.setData({pkScope:pkAlternative.scope})
    return this.loadPk(pkBook,pkAlternative.unit)
  },
  learnPkUnit(){
    const {pkBook,pkUnits,pkUnitIndex}=this.data
    if(pkBook)wx.navigateTo({url:books.mapPage+'&'+api.query({book:pkBook.id,unit:pkUnits[pkUnitIndex]?.id})})
  },
  selectPkGame(e){
    const pkGame=this.data.pkGames.find(game=>game.id===e.currentTarget.dataset.id)
    if(pkGame&&!this.data.pkBusy){
      this.pkPreferredGame=pkGame.id
      this.setData({pkGame})
    }
  },
  selectPkDifficulty(e){
    const option=difficulties.find(difficulty=>difficulty.id===e.currentTarget.dataset.id)
    if(option&&!this.data.pkBusy)this.setData({pkDifficulty:option.id})
  },
  selectPkMinutes(e){
    const pkMinutes=Number(e.currentTarget.dataset.value)
    if(!this.data.pkBusy&&deadlines.some(option=>option.value===pkMinutes))this.setData({pkMinutes})
  },
  togglePkRules(){this.setData({pkRules:!this.data.pkRules})},
  openPkHistory(){wx.navigateTo({url:'/pages/desk-pk/desk-pk'})},
  async startPk(){
    const {pkGame,pkBook,pkLesson,pkDifficulty,pkMinutes,pkBusy,pkLoading,pkScope,pkUnits,pkUnitIndex}=this.data
    if(pkBusy||pkLoading||!pkGame||!pkBook||!pkLesson)return
    this.setData({pkBusy:true,pkNotice:''})
    try{
      const context=this.pkContext
      const report_id=context?.book===pkBook.id&&context?.unit===pkUnits[pkUnitIndex]?.id&&context?.game===pkGame.id?context.report:undefined
      const {duel}=await api.post('/desk-pk',{book:pkBook.id,lesson_id:pkLesson.id,game:pkGame.id,report_id,
        scope:pkScope,difficulty:pkDifficulty,duration_minutes:pkMinutes})
      if(this.disposed)return
      wx.navigateTo({url:'/pages/desk-pk/desk-pk?'+api.query({id:duel.id}),
        success:()=>{if(!this.disposed)this.setData({pkOpen:false,pkBusy:false})},
        fail:()=>{if(!this.disposed)this.setData({pkBusy:false,pkNotice:'对局已创建，请从 PK 记录进入。'})}})
    }catch(error){
      if(!this.disposed)this.setData({pkBusy:false,pkNotice:error.message||'对局创建失败，请重试。'})
    }
  },
  resumeLegacy(){studentNav.open(this,'/pages/course-route/course-route?resume=1&book='+encodeURIComponent(this.data.book.id))},
  resumePrevious(){
    const {book,mission,previousGame}=this.data
    if(!previousGame||!mission?.lesson||!book)return
    studentNav.open(this,'/gameplay/writing-desk/writing-desk?'+api.query({
      mission:1,direct:1,book:book.id,lesson:mission.lesson.id,game:previousGame.id,attempt:previousGame.mode
    }))
  },
  async pick(e,freeAlternative=false){
    if(this.data.opening||this.data.refreshing)return
    if(this.data.guest){this.openSignin();return}
    const {book,mission}=this.data
    const game=this.data.groups.flatMap(group=>group.games).find(game=>game.id===e.currentTarget.dataset.id)
    if(game?.quotaBlocked&&book&&!mission.legacy_active){
      if(game.memberOffer&&!freeAlternative){
        studentNav.membership(this,'practice')
        return
      }
      if(mission.can_review){
        wx.navigateTo({url:'/pages/course-review/course-review?'+api.query({book:book.id})})
      }else{
        this.applyFilters('all','')
        if(!this.data.results.some(item=>item.allowed))this.openMap()
      }
      return
    }
    if(!game?.allowed||!mission?.lesson||mission.legacy_active)return
    this.setData({opening:true,notice:''})
    const run=books.activeRun(mission)
    const switchRound=!!run&&!game.active
    if(switchRound&&run.charged&&!await confirm('切换玩法','将结束「'+(entries[run.game]?.name||'当前玩法')+'」，已用次数不退。已达标的成绩会保留。','切换游戏')){
      this.setData({opening:false})
      return
    }
    const query=api.query({mission:1,direct:1,book:book.id,lesson:mission.lesson.id,game:game.id,attempt:game.mode,replace:switchRound?1:0})
    wx.navigateTo({url:'/gameplay/writing-desk/writing-desk?'+query,
      fail:()=>this.setData({opening:false,notice:'游戏暂时打不开，请重试。'})})
  }
})
