const {register,confirm,api}=require('../../lib/screen')
const books=require('../../lib/course-books')
const journey=require('../../lib/journey-map')
const materials=require('../../lib/materials')
const studentNav=require('../../lib/student-nav')
const {entries}=require('../../lib/published-games')
const {image}=require('../../lib/image-assets')
const {cancelCheck,queueCheck}=require('../../lib/answer-completion')
const {selectCard}=require('../../lib/match-selection')
const voice=require('../../lib/answer-voice')
const personal=require('../../lib/personal')
const statuses={passed:'已通过',current:'可闯关',locked:'未解锁'}
const scenes={
 match:{skill:'识词',cover:'match'},
 spell:{skill:'拼写',cover:'word-vault'},
 phrase:{skill:'词组',cover:'claw'},
 sentence:{skill:'句子',cover:'camera'},
}
const needsLogin=e=>e.status===401||e.code==='LOGIN_REQUIRED'||e.code==='SESSION_EXPIRED'
const canPreview=e=>needsLogin(e)||['WECHAT_UNCONFIGURED','WECHAT_UNAVAILABLE','INVALID_LOGIN_CODE'].includes(e.code)

function units(view){
 return view.units.map(unit=>({...unit,label:view.book.unit_labels?.[unit.number]||`Unit ${unit.number}`,
   statusText:statuses[unit.status],lessons:unit.lessons.map(l=>({...l,statusText:statuses[l.status]}))}))
}
// The scenic path shows one unit. The chapter index below still reaches
// every unit, including books with more than eight lessons per unit.
function lessonPath(unit){
 if(!unit?.lessons?.length)return null
 const pins=[[16,81],[37,74],[64,82],[84,66],[64,53],[37,54],[19,34],[44,17]]
 const rows=[]
 unit.lessons.forEach((lesson,index)=>{
   const slot=index%pins.length
   if(!slot)rows.push({key:lesson.id,nodes:[]})
   const [left,top]=pins[slot]
   rows[rows.length-1].nodes.push({...lesson,position:'left:'+left+'%;top:'+top+'%'})
 })
 return {unit,rows}
}
function mapView(page,course,guest){
 const records=units(course)
 const current=course.next?.unit_id||''
 const nodes=records.map(unit=>({...unit,title:unit.label===unit.title?unit.label:`${unit.label} · ${unit.title}`,unlocked:guest||unit.status!=='locked',
   starsText:'★'.repeat(unit.star_count||0)+'☆'.repeat(2-(unit.star_count||0)),
   nodeCaption:guest?`${unit.total} 关 · 查看课次`:unit.status==='locked'?'上一单元二星后解锁':`${unit.done} / ${unit.total} 关${unit.status==='current'?' · 当前单元':''}`}))
 const sections=journey.sections(nodes).map(section=>{
   const first=section.nodes[0],last=section.nodes[section.nodes.length-1]
   return {...section,title:first===last?first.label:first.label+' – '+last.label}
 })
 const sameBook=page.data.bookId===course.book.id
 const focus=page.focusUnit||(sameBook&&page.data.selectedUnit?.id)
 const chapter=(sameBook&&sections.find(s=>s.id===page.data.expandedChapter))||sections.find(s=>s.nodes.some(n=>n.id===(page.focusUnit||current)))||sections[0]
 const selectedUnit=records.find(u=>u.id===focus&&chapter?.nodes.some(n=>n.id===u.id))||null
 page.focusUnit=null
 const path=lessonPath(records.find(u=>u.id===current)||records.find(u=>u.status==='current')||records[records.length-1])
 return {lessonPath:path,units:records,sections,expandedChapter:chapter?.id||'',selectedUnit,current,bookSummaryCover:books.bookCover(course.book),mapPercent:course.total?Math.round(course.done*100/course.total):0,
   totalStars:records.reduce((sum,unit)=>sum+(unit.star_count||0),0)}
}
function present(run){
 const item=run?.item
 const total=run?.total||0
 return {round:run,english:(item?.cards||[]).filter(c=>c.side==='en'),chinese:(item?.cards||[]).filter(c=>c.side==='zh'),
   scene:scenes[item?.kind]||null,slots:Array.from({length:item?.slots||0},(_,index)=>index),
   steps:total<=12?Array.from({length:total},(_,index)=>index):[],percent:total?Math.round(run.done*100/total):0,
   selected:'',typed:'',spellFocus:false,feedback:null}
}

register({
 data:{course:null,books:[],bookId:'',bookMenu:false,guestMap:false,mapError:'',formalMap:true,units:[],sections:[],expandedChapter:'',selectedUnit:null,round:null,playing:false,balance:0,busy:false,pending:false,notice:'',rulesOpen:false,
   english:[],chinese:[],selected:'',typed:'',percent:0,missionOpen:false,missionView:null,missionLoading:false},
 onLoad(query){
   this.task=query.task==='trial'?'trial':query.task==='1'?'formal':''
   this.setData({task:this.task})
   this.wantPlay=query.resume==='1';this.wantBooks=query.picker==='1'
   this.requestedBook=books.lessonFromQuery(query.book)||''
   this.bookId=this.requestedBook
   this.focusUnit=books.lessonFromQuery(query.unit)
   if(this.wantBooks&&['match','writing','pk'].includes(query.source)){
     this.practiceSource=query.source
     this.wantBooks=false
     this.setData({practicePicker:true,pkBookPicker:query.source==='pk',bookMenu:true})
   }
 },
 onShow(){
   if(this.wantBooks&&this.data.books.length){this.wantBooks=false;this.showBookMenu(true)}
   else if(this.data.bookMenu&&this.data.books.length){
     this.setData(books.picker(this.data.books,this.bookId,{goal:this.data.goal,group:this.data.group}))
   }else if(this.data.missionOpen&&!this.data.guestMap)return this.showMissions()
 },
 stopAudio(){voice.stop(this)},
 onHide(){cancelCheck(this);this.stopAudio()},
 onUnload(){cancelCheck(this);this.stopAudio()},
 shelfWithoutMap(items,guestMap){
   if(!items.length)throw new Error('暂时没有可浏览的教材。')
   this.directPicker=true
   this.wantBooks=false
   this.bookId=''
   this.attempt=null
   const ready=items.some(b=>b.self_study&&!b.catalog_only)
   return {books:items,course:null,bookId:'',guestMap,bookMenu:true,bookSummaryCover:'',units:[],sections:[],
     selectedUnit:null,expandedChapter:'',mapError:'',playing:false,pending:false,missionOpen:false,missionView:null,
     missionLoading:false,rulesOpen:false,learningOpen:false,balance:0,...present(null),
     notice:ready?'可用已审核的词卡自学，教材闯关暂未开放。':'教材正在审核，暂可查看版本和册次。',
     ...books.picker(items,'',{goal:this.data.goal,group:this.data.group})}
 },
 async previewMap(version){
   const guest=books.guestSelection()
   const wanted=this.requestedBook||guest?.id
   let view
   try{view=await books.preview(wanted)}
   catch(e){
     if(!wanted||e.status!==404)throw e
     books.rememberGuest(null)
     this.requestedBook=''
     view=await books.preview()
   }
   if(version!==this.sequence)return
   if(!view.course)return this.shelfWithoutMap(view.books,true)
   this.bookId=view.course.book.id;this.attempt=null
   return {course:view.course,books:view.books,bookId:this.bookId,guestMap:true,mapError:'',playing:false,missionOpen:false,missionView:null,missionLoading:false,
     balance:0,pending:false,notice:'',...mapView(this,view.course,true),...present(null)}
 },
 async fetchView(){
   const version=this.sequence
   if(this.practiceSource){
     const [catalog,match]=await Promise.all([
       this.practiceSource==='pk'?books.shelf():api.writingBooks(), this.practiceSource==='match'?api.matchBooks():null,
     ])
     const playable=new Set(match?.items.map(book=>book.id))
     const shelf=catalog.items.map(book=>({...book,practiceUnavailable:!!match&&!playable.has(book.id)}))
     const current=books.resolved({items:shelf,selected:catalog.selected||catalog.default},this.bookId)
     this.bookId=current?.id||''
     return {books:shelf,bookId:this.bookId,practiceBook:current||null,bookSummaryCover:current?books.bookCover(current):'',
       ...books.picker(shelf,this.bookId,{goal:this.data.goal,group:this.data.group})}
   }
   let list
   try{list=await books.shelf(undefined,true)}
   catch(e){
     if(!canPreview(e))throw e
     return this.previewMap(version)
   }
   if(version!==this.sequence)return
   const book=books.pageBook(this,{...list,items:list.items.filter(b=>!b.self_study)})
   if(!book)return this.shelfWithoutMap(list.items,false)
   const changed=!!this.data.bookId&&this.data.bookId!==book.id
   const reset=changed?{missionOpen:false,missionView:null,missionLoading:false,rulesOpen:false,bookMenu:false,learningOpen:false}:{}
   let course
   try{
     course=await api.get(books.root(book.id))
     if(version!==this.sequence)return
     if(course.book.id!==book.id)throw new Error('教材已变化，请刷新地图。')
   }catch(e){
     if(version!==this.sequence)return
     if(canPreview(e))return this.previewMap(version)
     this.bookId=book.id
     return {...reset,course:null,books:list.items,bookId:book.id,units:[],sections:[],guestMap:false,mapError:e.message||'暂时无法加载这本教材的地图。',
       playing:false,expandedChapter:'',selectedUnit:null,balance:0,pending:false,notice:'',...present(null)}
   }
   this.bookId=book.id
   if(changed)this.wantPlay=false
   const run=course.round
   this.attempt=null
   let missionPatch={}
   if(this.openAfterLogin&&this.task!=='trial'){
     this.openAfterLogin=false
     studentNav.open(this,books.gamesPage+'?book='+encodeURIComponent(book.id))
   }else if(this.openAfterLogin){
     this.openAfterLogin=false
     try{
       const response=await api.get(books.root(book.id)+'/mission',this.missionParams())
       missionPatch={missionOpen:true,missionView:this.presentMissions(response)}
     }catch(e){missionPatch={notice:e.message}}
   }
   const playing=!!(this.wantPlay&&run?.status==='active')
   return {...reset,course,books:list.items,bookId:book.id,guestMap:false,mapError:'',playing,balance:course.balance,pending:false,notice:'',...mapView(this,course,false),...present(run),...missionPatch}
 },
 toggleChapter(e){this.setData({expandedChapter:e.currentTarget.dataset.id,selectedUnit:null})},
 openPathLesson(e){
   const {lessonId,unitId}=e.currentTarget.dataset
   const unit=this.data.units.find(u=>u.id===unitId)
   const lesson=unit?.lessons.find(l=>l.id===lessonId)
   if(!lesson||this.data.busy||this.data.refreshing)return
   if(this.data.guestMap||lesson.status==='current')return this.startNext()
   if(lesson.status==='passed')return this.openReview(e)
   this.setData({notice:'先通过前面的关卡，再来挑战这一关。'})
 },
 selectModule(e){
   const unit=this.data.units[Number(e.currentTarget.dataset.i)]
   if(!unit)return
   const selectedUnit=this.data.selectedUnit?.id===unit.id?null:unit
   this.setData({selectedUnit},()=>{if(selectedUnit)wx.pageScrollTo?.({selector:'#checkpoint-detail',duration:this.data.motion==='quiet'?0:180})})
 },
 ruleHelp(){if(this.data.course)this.setData({rulesOpen:true})},
 openGames(){
   if(!this.bookId)return
   if(this.data.guestMap){this.openAfterLogin=true;this.openSignin();return}
   const url=books.gamesPage+'?book='+encodeURIComponent(this.bookId)
   const previous=typeof getCurrentPages==='function'&&getCurrentPages().slice(-2,-1)[0]
   if(previous?.route==='pages/course-games/course-games'&&previous.data.book?.id===this.bookId){
     previous.focusRequired=true
     studentNav.leave(this,url)
   }else studentNav.open(this,url)
 },
 toggleLearning(){this.setData({learningOpen:!this.data.learningOpen})},
 reviewBook(){
   if(this.bookId&&!this.data.guestMap&&!this.data.refreshing)
     wx.navigateTo({url:'/pages/course-review/course-review?'+api.query({from:'route',book:this.bookId})})
 },
 closeRules(){this.setData({rulesOpen:false})},
 holdRules(){},
 openOldMap(){wx.navigateTo({url:'/pages/route/route?view=material'})},
 openBookContent(e){
   if(!this.bookId)return
   const {unit,lesson}=e.currentTarget.dataset
   wx.navigateTo({url:books.contentPage({book:this.bookId,unit,lesson})})
 },
 openReview(e){
   if(this.data.busy||this.data.guestMap||!this.bookId)return
   const {unitId,lessonId}=e.currentTarget.dataset
   const unit=this.data.units.find(row=>row.id===unitId)
   const lesson=unit?.lessons.find(row=>row.id===lessonId)
   if(!unit?.done||lessonId&&lesson?.status!=='passed')return
   const query=api.query({from:'route',book:this.bookId,unit_id:lessonId?undefined:unitId,lesson_id:lessonId,
     unit_no:unit.number,lesson_no:lesson?.number})
   wx.navigateTo({url:'/pages/course-review/course-review?'+query})
 },
 openUnitMatch(e){
   if(this.data.busy||this.data.guestMap||!this.bookId)return
   const unit=this.data.units.find(row=>row.id===e.currentTarget.dataset.id)
   if(unit?.status==='passed')wx.navigateTo({url:books.unitMatchPage(this.bookId,unit.id,unit.lessons[0].id)})
 },
 openGrowth(){if(!this.data.busy)wx.navigateTo({url:'/pages/profile/profile'})},
 openCompanion(){if(!this.data.busy)wx.navigateTo({url:'/pages/station/station'})},
 showBookMenu(direct=false){
   this.directPicker=direct===true
   this.setData({bookMenu:true,...books.picker(this.data.books,this.bookId)},()=>{
     studentNav.refresh(this)
     wx.pageScrollTo?.({scrollTop:0,duration:0})
   })
 },
 closeBookMenu(){this.setData({bookMenu:false},()=>studentNav.refresh(this))},
 toggleBooks(){if(!this.data.busy&&!this.data.refreshing)this.data.bookMenu?this.closeBookMenu():this.showBookMenu()},
 choose(e){
   const goal=e.currentTarget.dataset.id
   if(this.data.busy||this.data.goal===goal||!this.data.stages?.includes(goal))return
   this.setData(books.picker(this.data.books,this.bookId,{goal}))
 },
 group(e){
   const group=e.currentTarget.dataset.id
   if(this.data.busy||this.data.group===group||!this.data.groupOptions?.some(item=>item.name===group))return
   this.setData(books.picker(this.data.books,this.bookId,{goal:this.data.goal,group}))
 },
 coverError:materials.coverError,
 book(e){return this.selectBook({currentTarget:{dataset:{id:this.data.volumeCards?.[Number(e.currentTarget.dataset.i)]?.id}}})},
 async selectBook(e){
   const id=e.currentTarget.dataset.id
   const selected=this.data.books.find(book=>book.id===id)
   if(this.data.busy||this.data.refreshing||!selected||selected.practiceUnavailable||selected.catalog_only)return
   if(selected.self_study){
     studentNav.open(this,books.contentPage({book:id}))
     return
   }
   if(this.data.practicePicker){
     const channel=this.getOpenerEventChannel?.()
     if(!channel?.emit)return
     this.setData({busy:true,notice:''})
     channel.emit('practiceBookSelected',{id})
     studentNav.leave(this,undefined,()=>this.setData({busy:false,notice:'暂时无法返回练习，请重试。'}))
     return
   }
   if(this.bookId===id&&(this.data.guestMap?books.guestSelection()?.id===id:this.shelfSelection===id)){this.closeBookMenu();if(this.task)return this.openTask();return}
   this.setData({busy:true,notice:''})
   try{
     if(this.data.guestMap)books.rememberGuest(selected)
     else await books.choose(id)
     if(this.disposed)return
     this.requestedBook=''
     this.bookId=id;this.wantPlay=false;this.attempt=null;this.hasView=false
     this.setData({bookMenu:false,expandedChapter:'',selectedUnit:null,course:null,units:[],sections:[],round:null,playing:false,missionOpen:false,missionView:null,missionLoading:false})
     await this.reload()
     if(this.task&&!this.data.mapError)await this.openTask()
   }catch(e){if(!this.disposed)this.setData({notice:e.message||'暂时不能切换教材。'})}
   finally{if(!this.disposed)this.setData({busy:false})}
 },
 openReceipt(){if(!this.data.busy&&this.data.round?.result)this.setData({playing:true,notice:''},()=>studentNav.refresh(this))},
 openBooks(){return this.showMap(true)},
 async showMap(keepBooks){
   if(this.data.busy)return
   this.stopAudio()
   cancelCheck(this)
   this.wantPlay=false
   this.attempt=null
   this.setData({playing:false,pending:false,notice:'',expandedChapter:'',selectedUnit:null})
   if(keepBooks===true)this.showBookMenu()
   else this.closeBookMenu()
   await this.reload()
 },
 chooseLesson(e){
   const lesson=this.data.units.flatMap(u=>u.lessons).find(l=>l.id===e.currentTarget.dataset.id)
   if(!lesson)return
   if(lesson.status==='current')return this.startNext()
 },
 async openTask(){
   if(this.data.guestMap){this.openAfterLogin=true;this.openSignin();return}
   if(this.task==='formal'&&this.data.round?.status==='active'){
     if(await confirm('继续上次闯关','上次的挑战还在进行，可以从原题继续。','继续闯关'))
       return this.start(this.data.course.next.id)
     return
   }
   return this.showMissions()
 },
 missionParams(){return this.task==='trial'?{context:this.task}:{}},
 startNext(){
   if(this.task)return this.openTask()
   const lesson=this.data.round?.result?.next||this.data.course?.next
   if(!lesson)return
   if(this.data.guestMap){this.openSignin();return}
   if(this.data.round?.status==='active')return this.start(lesson.id)
   return this.showMissions()
 },
 async showMissions(){
   if(this.task!=='trial')return this.openGames()
   if(!this.bookId||this.data.missionLoading)return
   const book=this.bookId
   const opening=!this.data.missionOpen
   this.setData({missionOpen:true,missionLoading:true,notice:''},()=>{
     if(opening)wx.pageScrollTo?.({selector:'#mission-picker',duration:this.data.motion==='quiet'?0:180})
   })
   try{
     const response=await api.get(books.root(book)+'/mission',this.missionParams())
     if(this.disposed||this.bookId!==book)return
     if(this.data.course?.next && response.lesson?.id!==this.data.course.next.id){
       const course=await api.get(books.root(book))
       if(this.disposed||this.bookId!==book)return
       this.setData({course, balance:course.balance, ...mapView(this,course,false), ...present(course.round)})
     }
     this.setData({missionView:this.presentMissions(response)},()=>studentNav.refresh(this))
   }catch(e){
     if(!this.disposed&&this.bookId===book)this.setData({missionView:null,notice:e.message})
   }finally{if(!this.disposed&&this.bookId===book)this.setData({missionLoading:false})}
 },
 presentMissions(response){
   const groups=response.groups.map(group=>({...group,games:group.games.map(game=>{
     const entry=entries[game.id]
     const run=books.activeRun(response,game.id)
     const current=run?.mode==='trial'
     return {...game,mode:'trial',current,allowed:current||response.trial_count>0,name:entry?.name||game.id,
       cover:image(entry?.cover)||entry?.cover,caption:current?'继续上次':'使用体验券'}
   })}))
   return {...response,groups}
 },
 closeMissions(){
   const task=this.query?.task
   this.task=task==='trial'?'trial':task==='1'?'formal':''
   this.setData({missionOpen:false,notice:'',task:this.task},()=>studentNav.refresh(this))
 },
 async pickMission(e){
   const view=this.data.missionView
   const chosen=view?.groups.flatMap(group=>group.games).find(game=>game.id===e.currentTarget.dataset.id)
   if(!chosen?.allowed||!view.lesson||this.data.missionLoading||this.data.busy)return
   const run=books.activeRun(view)
   const active=!!run&&!chosen.current
   const replace=active&&run.charged
   if(replace&&!await confirm('切换玩法','切换会结束已计时的本局，学习记录会保留。','确认切换'))return
   if(!replace&&!chosen.current&&this.task&&!await confirm(chosen.name,chosen.mode==='trial'?'开始后使用 1 张游戏体验券。':'确认进入这一课的玩法？',chosen.mode==='trial'?'使用并开始':'开始挑战'))return
   const query=api.query({mission:1,book:this.bookId,lesson:view.lesson.id,game:chosen.id,attempt:chosen.mode,replace:active?1:0})
   wx.navigateTo({url:'/gameplay/writing-desk/writing-desk?'+query,
     fail:()=>this.setData({notice:'暂时无法打开这款闯关玩法。'})})
 },
 async start(lesson_id){
   if(this.data.loading||this.data.refreshing||this.data.busy||!lesson_id)return
   if(this.data.guestMap){this.openSignin();return}
   this.setData({busy:true,notice:'',pending:false})
   try{
     const course=await api.post(`${books.root(this.bookId)}/rounds`,{lesson_id})
     if(this.disposed)return
     this.wantPlay=true;this.attempt=null
     this.setData({course,units:units(course),balance:course.balance,playing:true,...present(course.round)},()=>studentNav.refresh(this))
   }catch(e){
     if(this.disposed)return
     if(e.code==='LOGIN_REQUIRED'){this.openSignin();return}
     if(e.code==='CHAPTER_LOCKED'){await this.reload();return}
     this.setData({notice:e.message||'关卡暂时没有打开，可以重试。'})
   }finally{if(!this.disposed)this.setData({busy:false})}
 },
 canAct(){return this.data.playing&&this.data.round?.status==='active'&&!this.data.busy&&!this.data.pending&&!this.data.refreshing},
 pickMatchCard(e){
   if(!this.canAct()||this.data.round.item?.kind!=='match')return
   const move=selectCard(this.data.round.item.cards,this.data.selected,e.currentTarget.dataset.id)
   if(!move)return
   if(move.parts)return this.submit('match',{cards:move.parts})
   this.setData({selected:move.selected,notice:move.prompt})
 },
 type(e){
   if(!this.canAct())return this.data.typed
   const {item}=this.data.round
   const typed=e.detail.value.replace(/[^a-z]/gi,'').toLowerCase().slice(0,item.slots)
   if(typed===this.data.typed)return typed
   cancelCheck(this)
   this.setData({typed,notice:''})
   if(typed.length===item.slots)queueCheck(this,()=>{
     if(this.data.round?.item?.id===item.id&&this.data.typed===typed)this.spell()
   })
   return typed
 },
 clearSpelling(){
   if(!this.canAct()||this.data.round.item.kind!=='spell')return
   cancelCheck(this)
   this.setData({typed:'',notice:''})
 },
 focusSpelling(){if(this.canAct())this.setData({spellFocus:true})},
 blurSpelling(){this.setData({spellFocus:false})},
 spell(){
   if(this.canAct()&&this.data.typed.length===this.data.round.item.slots&&!(this.data.notice&&this.data.feedback?.tone==='retry')){
     cancelCheck(this)
     return this.submit('spell',{text:this.data.typed})
   }
 },
 pick(e){
   if(!this.canAct())return
   const kind=this.data.round.item.kind
   if(kind==='phrase'||kind==='sentence')return this.submit(kind,{choice:e.currentTarget.dataset.id})
 },
 submit(action,payload){
   if(!this.canAct()||this.attempt)return
   const {id,revision}=this.data.round
   this.attempt={id,body:{revision,action,...payload}}
   return this.send()
 },
 async send(){
   if(this.disposed||this.data.busy||!this.attempt)return
   const {id,body}=this.attempt
   this.setData({busy:true,pending:false,notice:''})
   try{
     const response=await api.post(`${books.root(this.bookId)}/rounds/${id}/actions`,body)
     if(this.disposed)return
     this.attempt=null
     const round=response.round
     if(this.data.round?.id!==id||round.id!==id||round.revision<=this.data.round.revision)return
     const patch=present(round)
     const last=round.last
     if(last.verdict==='incorrect'){
       patch.selected=body.action==='match'?this.data.selected:''
       patch.typed=body.action==='spell'?this.data.typed:''
       patch.feedback={tone:'retry'}
       patch.notice={match:'这两张卡意思不同，再找找。',spell:'密码还不对，检查一下字母。',phrase:'再读一遍中文，换一个词组试试。',sentence:'这个词块不在这里，试试另一个。'}[body.action]
     }else if(last.verdict==='correct'){
       if(last.audio_url&&this.appearanceVisible!==false&&personal.cache().game_sound)
         voice.play(this,last.audio_url,null,{queue:body.action==='match'})
       patch.feedback={tone:'correct',line:last.line,meaning:last.meaning}
       patch.notice=body.action==='spell'?'密码正确，门打开了！':'答对了！'
     }else{
       patch.feedback={tone:'placed'}
       patch.notice='接好一块，继续拼下一块。'
     }
     this.setData({...patch,balance:response.balance})
   }catch(e){
     if(this.disposed)return
     if(e.code==='STALE_REVISION'||e.code==='NOT_FOUND'){
       this.attempt=null;await this.reload()
       if(!this.disposed&&!this.data.refreshError)this.setData({notice:'已同步最新闯关进度。'})
     }else if(e.code==='LOGIN_REQUIRED'){
       this.attempt=null;this.openSignin()
     }else if(e.status&&e.status<500){
       this.attempt=null;this.setData({notice:e.message||'这一题的状态已变化，请刷新。'})
     }else this.setData({pending:true,notice:'刚才没收到结果，重试不会重复计分。'})
   }finally{if(!this.disposed)this.setData({busy:false})}
 },
})
