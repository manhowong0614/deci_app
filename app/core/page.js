const api=require('../lib/api')
const {slogan}=require('../lib/brand')
const auth=require('../lib/auth-sheet')
const nav=require('../lib/student-nav')
const games=require('../lib/published-games')
const recorder=require('../lib/local-recorder')
const model=require('./study')
const {recall,normalize,cloze,phraseGap}=require('./learning')
const {day,dateOf,canonical,remember}=model
const catalog=require('./catalog')
const typography=require('../lib/typography')
const bookshelf=require('./bookshelf')
const {kit,children,atlas}=require('./ui')
const {render}=require('./screens')
const practice=require('./practice')
const training=require('./training')
const scenery=require('./scenery')
const tabs={1:'/pages/home/home',17:'/pages/library/library',37:'/core/me'}
const paths={classic:'home/classic',legacy:'library/classic',legacyReview:'spaced-review/spaced-review',
  family:'family/family?tab=parent',orders:'family/orders',member:'mall/privileges',messages:'inbox/inbox',
  account:'account/account',settings:'settings/settings',profile:'profile/profile',station:'station/station',garden:'garden/garden',mall:'mall/mall'}
const titles={learned:'已学单词',mastered:'已掌握',saved:'我的收藏',vocab:'生词本',notes:'我的笔记',wrong:'错词本',date:'当日词单'}
const show=title=>wx.showToast({title,icon:'none'})
const open=url=>wx.navigateTo({url,fail:()=>show('页面暂时无法打开')})
const grouped=[5,7,8,10,11]
const entries=new Set(['2','3','4','9','15','18','21','22','23','25','38','39','40','41','42','43',
  'shelf:1','list:learned','list:mastered','list:notes','list:vocab','new','review','continue','resume'])
const menu=items=>new Promise(resolve=>wx.showActionSheet({itemList:items,success:r=>resolve(r.tapIndex),fail:()=>resolve(-1)}))
const stateKey=()=>api.learner()&&api.learner()!=='pending'?'deci.v2:'+api.base()+':'+api.learner():null
let cache
function matches(text,q){return text.toLowerCase().includes((q||'').trim().toLowerCase())}
function create(root){
  const page={
    ...practice,
    data:{atlas:atlas.url,theme:'day',nodes:[],screen:0,me:null},
    onLoad(query={}){
      this.root=root
      this.stack=[]
      this.limit=30
      this.offset=0
      this.family=0
      this.date=day()
      this.filter=''
      this.term=''
      this.results=[]
      this.hits=[]
      this.shelves={}
      this.failedCovers=new Set()
      this.words=[]
      this.state=model.empty()
      this.view=root||0
      this.visible=true
      let entry=''
      try{entry=decodeURIComponent(query.action||'')}catch{}
      this.entry=entries.has(entry)?entry:''
      this.themeListener=()=>{if(this.visible&&this.data.screen)this.draw()}
      wx.onThemeChange?.(this.themeListener)
      if(root===1&&query.preview&&api.coursePreviewEnabled()&&games.previews[query.preview]){
        open('/pages/home/classic?preview='+encodeURIComponent(query.preview))
      }
    },
    onShow(){
      this.visible=true
      this.opening=false
      this.arrival=this.arrival==='dc-enter-a'?'dc-enter-b':'dc-enter-a'
      if(root&&this.data.screen&&this.key===stateKey())this.setData({arrival:this.arrival})
      if(!root&&this.key&&this.key!==stateKey()){
        this.setData({nodes:[],me:null})
        wx.switchTab({url:tabs[1]})
        return
      }
      if(!root&&this.key&&this.view){
        this.draw()
        return
      }
      return this.reload().catch(e=>this.failure(e))
    },
    async reload(){
      const rev=this.rev=(this.rev||0)+1
      this.busy=true
      try{
        if(!this.view||!this.key||stateKey()!==this.key){
          this.unread=0
          this.loading()
        }
        if(root===1){
          const key=stateKey()
          this.preparedPeriod=scenery.period(key&&wx.getStorageSync(key)?.theme,new Date())
          scenery.refresh(this,this.preparedPeriod)
        }
        const me=api.learner()?await api.get('/me'):null
        if(this.disposed||this.rev!==rev)return
        this.key=stateKey()
        this.me=me
        this.setData({me:me?{nickname:me.nickname||'同学'}:null})
        this.state=this.key&&wx.getStorageSync(this.key)||model.empty()
        const b=this.state.book
        if(b){
          if(cache?.key!==this.key||cache.book.id!==b.id||cache.book.kind!==b.kind){
            let current
            try{current=await catalog.loadBook(b)}
            catch(e){
              if(this.disposed||this.rev!==rev)return
              if(root===1||!root&&['continue','new','3'].includes(this.entry))show(e.message||'教材暂时无法加载')
            }
            if(this.key!==stateKey()||this.disposed||this.rev!==rev)return
            cache=current?{key:this.key,...current}:null
          }
          this.words=cache?.words||[]
          this.state.book=cache?.book||b
          this.state.unit=Math.max(0,this.state.book.units.findIndex(u=>u.id===b.units[this.state.unit]?.id))
        }else {this.words=[];cache=null}
        this.refresh()
        this.view=root===1?(!b?45:this.state.session?46:1):root
        if(root){
          this.draw()
          const data=getApp().globalData
          if(data.authRequested){delete data.authRequested;this.openSignin()}
          if(root===17&&data.libraryTab)open('/pages/library/classic')
          if(root===37&&me)api.get('/inbox').then(r=>{
            if(this.rev===rev&&this.visible){this.unread=r.unread;this.draw()}
          }).catch(()=>{})
        }else if(this.entry&&me){
          await this.act(this.entry)
          if(!this.view)this.back()
        }else this.back()
      }finally{if(rev===this.rev)this.busy=false}
    },
    loading(error){
      const preference=(stateKey()&&wx.getStorageSync(stateKey())?.theme)||this.state.theme
      const dark=preference==='night'||preference==='system'&&wx.getAppBaseInfo?.().theme==='dark'
      const theme=root===1?scenery.period(preference,new Date()):dark?'night':'day'
      const {header,space,mid,note,buttons,mark}=kit(theme==='night')
      this.setData({arrival:'',sceneUrl:'',theme,screen:0,nodes:children([header(root?'':'返回'),space,mid([mark(54),note(error||slogan)]),space,error&&buttons(['reload','重试'],[root?17:'back',root?'词库':'返回'])]),...this.layout()})
    },
    failure(e){
      if(this.disposed)return
      if(e?.code==='LOGIN_REQUIRED')return this.openSignin()
      if(e?.code==='REVIEW_CHANGED'&&this.group){
        this.silence()
        const {header,space,mid,note,buttons}=kit(false)
        this.setData({screen:0,nodes:children([header('返回'),space,mid(note('教材已更新，需重新载入本组。已完成的组不受影响。')),space,buttons(['refreshDrill','重新载入'])])})
        return
      }
      const message=e?.message||'暂时无法完成，请稍后再试'
      if(!this.data.screen)this.loading(message)
      else show(message)
    },
    layout(){
      const {nav:n,bottom}=nav.windowMetrics()
      const safe=Math.max(22,bottom+5)
      return {insets:'padding-top:'+n.status+'px;padding-bottom:'+safe+'px',
        metrics:'--nav:'+n.body+'px;--safe:'+safe+'px;'+typography.style(this.state)}
    },
    onResize(){this.setData(this.layout())},
    sceneLoaded(e){
      if(e.currentTarget.dataset.src===this.data.sceneUrl)this.setData({wallReady:true})
    },
    sceneError(e){scenery.failed(this,e.currentTarget.dataset.src)},
    onHide(){
      this.visible=false
      scenery.hide(this)
      this.silence()
      this.elapsed()
      this.clearRecording()
    },
    onUnload(){this.disposed=true;this.onHide();wx.offThemeChange?.(this.themeListener)},
    onShareAppMessage(){return {title:'得词 · '+slogan,path:tabs[1]}},
    clearRecording(){
      recorder.discard(this)
      recorder.removeClip(this.clip)
      this.clip=''
      this.recording=false
    },
    elapsed(){
      if(this.started&&this.group&&grouped.includes(this.view)){
        this.group.seconds+=Math.min(300,Math.round((Date.now()-this.started)/1000))
      }
      this.started=null
    },
    save(){
      if(!this.key||this.key!==stateKey())throw Error('账号已切换，请返回今日重新进入')
      try{wx.setStorageSync(this.key,this.state)}
      catch{throw Error('未能保存进度，请检查设备剩余空间')}
    },
    refresh(){
      const s=this.state,all=Object.values(s.words)
      this.lists={learned:all.filter(x=>x.learned),mastered:all.filter(x=>x.familiar||x.streak>=3),saved:all.filter(x=>x.saved),
        vocab:all.filter(x=>x.vocab),wrong:all.filter(x=>Object.keys(x.errors).length),notes:all.filter(x=>x.note)}
      this.learned=this.words.filter(w=>s.words[canonical(w)]?.learned).length
      this.plan=model.schedule(s,catalog.pool(s.book,this.words,s.unit))
      const current=this.plan.unread[0]?.unit||s.book?.units[s.unit]?.id
      this.unitWords=this.words.filter(w=>w.unit===current)
      this.training=this.selection||this.unitWords
    },
    filterList(){
      const s=this.state
      if(this.view===2){
        const {books,editions}=bookshelf.select(this.shelf,this.stage,this.edition,this.filter)
        this.books=books
        this.editions=editions
      }
      if(this.view===21){
        const log=s.days[this.date]
        const src=this.category==='date'?[...log.learn,...log.review].map(k=>s.words[k]):this.lists[this.category]
        this.list=src.filter(w=>matches(w.en+' '+w.zh+' '+(w.note||''),this.filter))
      }
      if(this.view===22){
        const type=['','认读','听辨','拼写','语境'][this.errorType]
        this.list=this.lists.wrong.filter(w=>!type||w.errors[type])
      }
    },
    draw(){
      if(this.disposed||!this.view||!this.visible)return
      const s=this.state
      const system=wx.getAppBaseInfo?.().theme||wx.getSystemInfoSync?.().theme
      const home=scenery.isHome(this.view),now=new Date()
      const theme=home?scenery.period(s.theme,now):
        (s.theme==='night'||s.theme==='system'&&system==='dark'?'night':'day')
      const night=theme==='night'
      if(!home&&this.scenePeriod)scenery.hide(this)
      const sceneUrl=home?scenery.enter(this,theme,now):''
      if(this.view===29)this.soundWords=this.training.filter(x=>catalog.soundParts(x,this.phonics).length>1)
      this.filterList()
      if(this.lastTheme!==theme||this.lastView!==this.view){
        wx.setNavigationBarColor?.({frontColor:night?'#ffffff':'#000000',backgroundColor:night?'#151719':'#faf8f2'})
        this.lastTheme=theme;this.lastView=this.view
      }
      typography.loadFonts(s)
      const nodes=render(this,night)
      this.setData({screen:this.view,nodes,theme,sceneUrl,arrival:this.arrival||'',
        wallReady:sceneUrl===this.data.sceneUrl&&!!this.data.wallReady,...this.layout()})
      if(grouped.includes(this.view)&&!this.started)this.started=Date.now()
    },
    go(view,replace=false){
      if(view!==this.view){
        this.silence()
        this.elapsed()
        if(this.view===30)this.clearRecording()
        if(!replace&&this.view)this.stack.push({view:this.view,focus:this.previousFocus||this.focus,category:this.category,filter:this.filter,offset:this.offset})
        this.offset=0
        this.previousFocus=null
        this.view=view
        wx.pageScrollTo?.({scrollTop:0,duration:0})
      }
      this.draw()
    },
    back(){
      const previous=this.stack.pop()
      if(!previous)return root?wx.switchTab({url:tabs[1]}):wx.navigateBack({fail:()=>wx.switchTab({url:tabs[1]})})
      this.focus=previous.focus
      this.category=previous.category
      this.listTitle=titles[this.category]
      this.filter=previous.filter
      this.go(previous.view,true)
      if(previous.offset){this.offset=previous.offset;this.draw()}
    },
    input(e){
      const field=e.currentTarget.dataset.name
      this[field]=e.detail.value
      if(field==='filter'){
        if(this.view===2&&this.kind===0&&!this.edition){
          if(this.filter.trim()&&this.stage!=='all'){
            this.beforeSearch=this.stage
            this.stage='all'
          }else if(!this.filter.trim()&&this.beforeSearch){
            this.stage=this.beforeSearch
            this.beforeSearch=''
          }
        }
        this.offset=0
        this.draw()
      }
    },
    coverError(e){
      const src=e.currentTarget.dataset.cover
      if(src&&!this.failedCovers.has(src)){
        this.failedCovers.add(src)
        this.draw()
      }
    },
    async getShelf(kind){
      if(!this.shelves[kind]){
        this.shelves[kind]=catalog.shelf(kind).catch(error=>{
          delete this.shelves[kind]
          throw error
        })
      }
      return this.shelves[kind]
    },
    async completeCovers(shelf){
      // /books can omit the cover. Only borrow artwork for the exact same catalogue ID.
      if(!shelf.some(b=>!b.cover&&!b.selfStudy))return
      let other
      try{other=await this.getShelf(1)}catch{return}
      const covers=new Map(other.filter(b=>b.cover).map(b=>[b.id,b.cover]))
      let changed=false
      for(const b of shelf){
        if(!b.cover&&!b.selfStudy&&covers.has(b.id)){
          b.cover=covers.get(b.id)
          changed=true
        }
      }
      if(changed&&this.shelf===shelf&&this.view===2)this.draw()
    },
    async showShelf(stage){
      const current=this.state.book
      const kind=stage==='current'?2:stage==='dictionary'?1:0
      const shelf=kind===2?(current?[current]:[]):await this.getShelf(kind)
      if(this.disposed)return
      this.beforeSearch=''
      this.stage=stage||bookshelf.initialStage(shelf,current)
      this.shelf=shelf
      this.kind=kind
      this.edition=''
      this.expanded=false
      this.filter=''
      this.limit=20
      this.offset=0
      this.go(2)
      if(!kind)this.completeCovers(shelf)
    },
    confirm(e){
      if(e.currentTarget.dataset.name!=='answer')return this.run('search')
      this.answer=e.detail.value
      this.run([7,10].includes(this.view)?'reveal':this.retry?'resubmit':'submit')
    },
    changeDate(e){this.examDate=e.detail.value;this.draw()},
    tap(e){return this.run(e.currentTarget.dataset.action)},
    async run(action){
      if(this.busy||!action||this.disposed||!this.visible)return
      if(action==='reload')return this.reload().catch(e=>this.failure(e))
      if(action==='back')return this.back()
      if(tabs[action]){
        if(this.opening||Number(action)===root)return
        this.opening=true
        return wx.switchTab({url:tabs[action],fail:()=>{
          this.opening=false
          show('页面暂时无法打开')
        }})
      }
      if(root){
        const target=()=>{
          if(this.opening)return
          this.opening=true
          wx.navigateTo({url:'/core/flow?action='+encodeURIComponent(action),fail:()=>{
            this.opening=false
            show('页面暂时无法打开')
          }})
        }
        if(!this.me){this.afterSignin=target;this.openSignin();return}
        return target()
      }
      if(stateKey()!==this.key)return wx.switchTab({url:tabs[1]})
      this.busy=true
      let loading=false
      const timer=setTimeout(()=>{if(this.visible){loading=true;wx.showLoading({title:'加载中',mask:true})}},400)
      try{await this.act(String(action))}
      catch(e){this.failure(e)}
      finally{clearTimeout(timer);if(loading)wx.hideLoading?.({noConflict:true});this.busy=false}
    },
    async act(action){
      const [key,arg]=action.split(':'),n=Number(arg),s=this.state,b=s.book,w=this.focus
      if(paths[key])return open('/pages/'+paths[key])
      switch(key){
      case '2':return this.showShelf()
      case 'shelf':return this.showShelf(n===1?'dictionary':n===2?'current':'')
      case 'stage':return this.showShelf(arg)
      case 'edition':this.edition=this.editions[n-1]||'';this.offset=0;break
      case 'expandEditions':this.expanded=!this.expanded;break
      case 'clearShelf':
        this.filter='';this.edition='';this.offset=0
        if(this.beforeSearch){this.stage=this.beforeSearch;this.beforeSearch=''}
        break
      case 'book':{
        const selected=this.books[n]
        this.keep=true
        const active=selected.id===b?.id&&selected.kind===b.kind
        this.candidate=active&&this.words.length?{book:{...b,cover:selected.cover||b.cover},words:this.words}:await catalog.loadBook(selected)
        this.start=active?Math.min(s.unit,this.candidate.book.units.length-1):0
        return this.go(b&&!active?48:3)
      }
      case 'keep':this.keep=!this.keep;break
      case 'current':case '3':
        if(this.view!==48&&(!b||!this.words.length))return this.act('2')
        if(this.view!==48){this.candidate={book:b,words:this.words};this.start=s.unit}
        return this.go(3)
      case 'unit':this.start=n;break
      case '4':
        if(!b&&!this.candidate)return this.act('2')
        if(this.view!==3&&b&&!this.candidate){this.candidate={book:b,words:this.words};this.start=s.unit}
        this.goal=s.goal;this.preset=s.preset
        return this.go(4)
      case 'minus':this.goal=Math.max(1,this.goal-1);break
      case 'plus':this.goal=Math.min(100,this.goal+1);break
      case 'preset':this.preset=n;break
      case 'plan':{
        const {book,words}=this.candidate
        if(s.session&&(book.id!==b.id||book.kind!==b.kind||this.start!==s.unit)){
          if(!s.session.reading)throw Error('请先完成正在学习的一组，再切换词书')
          s.session=null
        }
        if(b&&book.id!==b.id)s.paused[b.id]=!this.keep
        delete s.paused[book.id]
        Object.assign(s,{book,unit:this.start,goal:this.goal,preset:this.preset})
        this.save()
        cache={key:this.key,book,words}
        return wx.switchTab({url:tabs[1]})
      }
      case 'continue':case 'new':case 'review':case 'resume':{
        this.refresh()
        const t=this.plan,review=key==='review'||key==='continue'&&t.review.length
        const words=review?(t.review.length?t.review:t.due):s.inlinePractice?t.fresh:t.unread
        if(!b&&!s.session)return this.act('2')
        if(!s.inlinePractice){
          const bookmark=s.session
          const resume=bookmark&&(!bookmark.reading||key==='resume'||key==='continue'||!words.length)
          const item=resume?bookmark.items[bookmark.index]:words[0]
          if(item)return this.openReading(item,resume?bookmark.mode:review?'review':'new')
        }
        if(!s.session&&!words.length){
          if(key==='new'&&t.review.length)return this.go(9)
          return this.go(14,true)
        }
        this.group=s.session||model.begin(review?'review':'new',words,s.preset)
        return this.groupStep()
      }
      case 'refreshDrill':
        s.session=null;this.save();cache=null;this.view=0;this.entry='continue'
        return this.reload()
      case 'usageTab':this.usageTab=n;break
      case 'exampleAt':this.silence();this.exampleAt=n;break
      case 'cuePlay':return this.playAudio(this.cue?.audio)
      case 'drillPick':return training.answer(this,n,false)
      case 'drillSkip':return training.answer(this,null,true)
      case 'drillRetry':return training.retry(this)
      case 'drillContinue':
        if(![8,11].includes(this.view))return
        training.advance(this.group)
        return this.groupStep()
      case 'next':case 'known':
        if(this.view!==5)return
        if(this.group.reading){
          this.elapsed()
          this.silence()
          model.read(s,this.group,key==='known')
          this.save()
          this.refresh()
          const {unread,review}=this.plan
          if(!unread.length&&!review.length)return wx.switchTab({url:tabs[1]})
          const nextNew=unread.length&&(this.group.mode==='new'||!review.length)
          return this.openReading(nextNew?unread[0]:review[0],nextNew?'new':'review')
        }
        if(this.group.drill)training.advance(this.group,key==='known')
        else model.introduce(this.group,key==='known',this.group.mode==='free'?s.recall:s.inlinePractice)
        return this.groupStep()
      case 'reveal':{
        if(![7,10].includes(this.view))return
        if(this.group.drill)return training.answer(this)
        const cue=this.cue,answer=this.answer.trim()
        if(cue.skill)this.group.attempt={skill:cue.skill,answer,ok:normalize(answer)===normalize(cue.term)}
        this.group.phase++
        return this.groupStep()
      }
      case 'grade':
        if(![8,11].includes(this.view))return
        model.grade(this.group,n)
        return this.groupStep()
      case '47':this.batch=s.limit;return this.go(47)
      case 'batch':this.batch=n;break
      case 'batchPlan':
        s.limit=this.batch;this.save();this.refresh()
        if(!this.view||!this.plan.due.length||this.stack[this.stack.length-1]?.view===4)return this.back()
        return this.act('review')
      case 'related':this.family=n;break
      case 'senseSound':return this.playAudio(w.entries[n]?.audio)
      case 'readPart':return this.playAudio(this.soundWords[this.offset]?.audio)
      case 'nextPart':
        this.silence()
        this.offset=(this.offset+1)%this.soundWords.length
        break
      case 'date':this.date=arg;break
      case 'month':{
        const d=dateOf(this.date)
        this.date=day(0,new Date(d.getFullYear(),d.getMonth()+n,1))
        break
      }
      case '18':this.term='';this.hits=[];this.results=[];this.cursor=null;return this.go(18)
      case 'search':case 'loadMore':{
        if(this.view!==18){this.draw();return}
        const term=this.term.trim()
        if(!term)throw Error('请输入要查的单词或中文释义')
        const chinese=/[\u3400-\u9fff]/.test(term)
        const more=key==='loadMore'
        const r=await api.get(chinese?'/words':'/dictionary/words',{q:term,limit:30,cursor:more?this.cursor:null})
        this.hits=this.words.filter(x=>matches(x.en+' '+x.zh,term))
        this.results=[...(more?this.results:[]),...r.items.map(catalog.word)]
        this.cursor=r.next_cursor
        this.limit=30;this.offset=more?Math.max(0,this.results.length-r.items.length):0
        break
      }
      case 'result':case 'hit':case 'word':case 'due':case 'weak':case 'miss':{
        const item={result:this.results,hit:this.hits,word:this.list,due:this.plan.due,weak:this.weak,miss:this.quiz?.items}[key][n]
        const detail=await this.detail(item)
        this.previousFocus=w;this.focus=detail
        return this.go(key==='due'||key==='word'&&['learned','mastered','date'].includes(this.category)?16:19)
      }
      case 'weakItem':
        this.previousFocus=w;this.focus=this.material.get(this.group.items[n])||this.group.items[n]
        return this.go(19)
      case 'sense':this.focus=catalog.sense(w,w.entries[n]);break
      case 'save':case 'vocab':{
        const r=remember(s,w)
        if(key==='save'){
          const saved=!(r.saved??w.saved)
          if(w.sense&&w.zh===this.words.find(y=>y.sense===w.sense)?.zh&&!w.sense.startsWith('book.')){
            await api.put('/words/'+encodeURIComponent(w.sense)+'/bookmark',{saved})
          }
          r.saved=saved
        }else r.vocab=!r.vocab
        this.save();this.refresh()
        break
      }
      case '20':this.note=s.words[canonical(w)]?.note||'';return this.go(20)
      case 'note':remember(s,w).note=this.note.trim();this.save();this.refresh();return this.back()
      case '21':case 'list':case '22':
        this.category=arg||(key==='22'?'wrong':'saved')
        this.listTitle=titles[this.category];this.filter='';this.errorType=0;this.limit=30;this.offset=0
        return this.go(this.category==='wrong'?22:21,[21,22].includes(this.view))
      case 'error':this.errorType=n;this.offset=0;break
      case 'more':case 'prev':
        this.offset=Math.max(0,this.offset+(key==='more'?this.limit:-this.limit))
        wx.pageScrollTo?.({scrollTop:0,duration:0})
        break
      case 'unitWords':case 'selectUnit':case 'selectAll':case 'selectList':case 'examSelect':{
        const unit=key==='unitWords'?this.candidate.book.units[this.start]:null
        this.scope=unit?this.candidate.words.filter(y=>y.unit===unit.id):key==='selectAll'?this.words:key==='selectList'?this.list:this.unitWords
        this.scopeName=unit?.name||(key==='selectList'?this.listTitle:key==='selectAll'?b.title:b?.units.find(x=>x.id===this.scope[0]?.unit)?.name)||'自选词单'
        if(!this.scope.length)throw Error('暂无可选词汇')
        this.selected=new Set(this.scope.slice(0,5).map((_,i)=>i));this.limit=20;this.offset=0
        this.freePreset=s.preset;this.fromExam=key==='examSelect'
        return this.go(24)
      }
      case 'selectPage':{
        const indices=this.scope.slice(this.offset,this.offset+this.limit).map((_,i)=>this.offset+i)
        const clear=indices.every(i=>this.selected.has(i))
        indices.forEach(i=>clear?this.selected.delete(i):this.selected.add(i))
        break
      }
      case 'pick':if(this.selected.has(n))this.selected.delete(n);else this.selected.add(n);break
      case 'cyclePreset':this.freePreset=(this.freePreset+1)%3;break
      case 'trainSelection':case 'free':{
        const words=[...this.selected].map(i=>this.scope[i])
        if(!words.length)throw Error('请先选择单词')
        if(key==='free'&&!this.fromExam)return this.startFree(words)
        this.selection=words;this.refresh()
        if(this.fromExam)return this.back()
        return this.go(25)
      }
      case 'single':return this.startFree([w])
      case 'freeList':return this.startFree(this.list)
      case 'resumeFree':this.group=s.free;this.freePreset=s.free.preset;this.remaining=s.free.remaining;return this.groupStep()
      case 'freeNext':return this.remaining?.length?this.startFree(this.remaining):wx.switchTab({url:tabs[17]})
      case 'toggle':
        s[arg]=!s[arg]
        if(arg==='inlinePractice'&&s[arg]&&s.session?.reading)s.session=null
        this.save()
        break
      case '49':return this.go(49)
      case 'fontZh':case 'fontEn':
        if(n!==0&&n!==1)return
        s[key]=n;this.save();break
      case 'fontReset':
        delete s.fontZh;delete s.fontEn;this.save();break
      case 'theme':{
        const i=await menu(['晨雾暖金','墨夜浅金','自动（首页按时间，其他页跟随系统）'])
        if(i!==-1){s.theme=['day','night','system'][i];this.save()}
        break
      }
      case 'speed':s.speed=s.speed===1?0.8:s.speed===0.8?1.2:1;this.save();break
      case '42':{
        const inbox=await api.get('/inbox')
        this.inbox=inbox.items.map(x=>({...x,date:new Date(x.at*1000).toLocaleDateString()}))
        this.unread=inbox.unread
        return this.act('inbox:0')
      }
      case 'inbox':
        this.inboxType=n;this.messages=this.inbox.filter(x=>!n||(/家庭|家长|关联/.test(x.title)===(n===2)))
        return this.go(42)
      case 'read':{
        const msg=this.messages[n]
        if(msg.unread){const r=await api.post('/inbox/read',{id:msg.id});this.unread=r.unread;msg.unread=false}
        else if(msg.target)open('/pages/inbox/inbox')
        break
      }
      case 'games':this.gameGroup=games.groups[n];this.game=this.gameGroup.games[0];this.source=b?0:1;return this.go(44)
      case 'source':this.source=n;break
      case 'changeGame':{
        const list=this.gameGroup.games
        let i=await menu(list.length>6?[...list.slice(0,5).map(g=>g.name),'更多游戏']:list.map(g=>g.name))
        if(list.length>6&&i===5){i=await menu(list.slice(5).map(g=>g.name));if(i>=0)i+=5}
        if(i>=0)this.game=list[i]
        break
      }
      case 'play':return open(this.game.route+(this.source?'':'&book='+encodeURIComponent(b.id)))
      default:
        if(['6','9','15','16','19','23','25','38','39','40','41','43'].includes(key))return this.go(Number(key))
        return this.practice(key,n)
      }
      this.draw()
    },
    async detail(w){
      try{return await catalog.enrich(w)}catch{return w}
    },
    async loadPhonics(w){
      const book=this.state.book
      if(!book||book.id!==w?.book||book.kind!=='textbook'||book.selfStudy||
         this.phonics?.book===book.id||this.fetchingSounds===book.id||
         (this.group&&this.soundAttempt===this.group&&this.soundBook===book.id))return
      this.soundAttempt=this.group
      this.soundBook=book.id
      this.fetchingSounds=book.id
      let data
      try{
        data=await api.coursePreview('GET','/phonics?book='+encodeURIComponent(book.id))
      }catch{
        // Optional material must never block the word or its audio.
        return
      }finally{
        if(this.fetchingSounds===book.id)this.fetchingSounds=null
        if(this.view===29&&!data?.items)this.draw()
      }
      if(this.disposed||data?.book!==book.id||this.state.book?.id!==book.id||!Array.isArray(data.items))return
      this.phonics=data
      if([5,8,11,29].includes(this.view))this.draw()
    },
    startFree(items){
      if(!items.length)throw Error('暂无可练习的单词')
      this.group=model.begin('free',items,this.freePreset??this.state.preset)
      this.remaining=items.slice(5)
      this.group.remaining=this.remaining
      return this.groupStep()
    },
    async openReading(item,mode){
      const s=this.state
      const word=await training.readWord(this,item)
      const focus=word||await this.detail(item)
      if(this.disposed||this.key!==stateKey())return
      this.group=s.session=model.startReading(s,mode,item)
      this.focus={...focus,planKey:canonical(item)}
      this.cue=null
      this.exampleAt=0
      this.usageTab=0
      if(!word)this.loadPhonics(item)
      this.save()
      this.silence()
      if(this.view===5)wx.pageScrollTo?.({scrollTop:0,duration:0})
      this.go(5,this.view===5||this.view===13)
      if(s.auto&&focus.audio)this.playAudio(focus.audio)
      else if(s.example&&focus.example?.audio)this.playAudio(focus.example.audio)
    },
    async groupStep(){
      const g=this.group,s=this.state
      if(this.activeGroup!==g){
        this.activeGroup=g
        this.material=new Map()
      }
      this.elapsed()
      const slot=g.mode==='free'?'free':'session'
      if(g.phase!==13)await training.prepare(this,g)
      if(this.disposed||stateKey()!==this.key)return
      if(g.phase===13){
        this.practicePool=g.items.map(item=>this.material.get(item)||item)
        this.hasContext=this.practicePool.some(w=>cloze(w)||phraseGap(w))
        this.hasRecording=this.practicePool.some(w=>w.audio)
        model.finish(s,g)
        training.finishDrill(this,g)
        this.weak=g.results.filter(x=>x.grade!=null&&x.grade<2).map(x=>g.items[x.index])
        s[slot]=slot==='free'&&this.remaining?.length
          ?{...model.begin('free',this.remaining,g.preset),remaining:this.remaining.slice(5)}
          :null
        this.save();this.refresh()
        return this.go(13,true)
      }
      s[slot]=g
      this.save()
      const item=g.items[g.index]
      this.exampleAt=0;this.usageTab=0
      if(g.preset&&!g.drill)this.loadPhonics(item)
      const revealing=[7,10].includes(this.view)&&g.phase===this.view+1
      if(g.drill){
        const rec=this.drills[g.index]
        this.focus=rec.word
        this.answer=g.drill.pending?.text||''
        this.cue=g.phase===5?null:rec.t
      }else if(!revealing){
        this.answer=''
        this.focus=this.material.get(item)||await this.detail(item)
        if(this.focus.entries||!item.source)this.material.set(item,this.focus)
        const ledger=s.words[canonical(item)]
        const detail=s.words[canonical(this.focus)]
        const memory=ledger&&detail?{...ledger,errors:{...detail.errors,...ledger.errors}}:ledger||detail
        this.cue=g.phase===5?null:recall(this.focus,g,memory)
      }
      if(this.disposed)return
      this.silence()
      if(this.view===g.phase)wx.pageScrollTo?.({scrollTop:0,duration:0})
      this.go(g.phase,grouped.includes(this.view)||this.view===13)
      if([7,10].includes(g.phase)){
        if(g.drill){
          if(this.cue.audio)this.playAudio(this.cue.audio)
          return
        }
        if(this.cue.type==='listen'||this.cue.type==='word'&&s.auto&&this.focus.audio)this.playAudio(this.focus.audio)
        return
      }
      if(g.phase===5&&s.auto&&this.focus.audio)this.playAudio(this.focus.audio)
      else if(g.drill&&g.phase!==5){
        const source=this.focus.examples.find(x=>x.id===this.cue.source_id)
        const path=source?.audio||this.cue.audio
        if(s.example&&path)this.playAudio(path)
      }else if(s.example){
        const example=this.cue?.original||this.focus.example
        if(example?.audio)this.playAudio(example.audio)
      }
    }
  }
  auth.attach(page)
  return page
}
module.exports=create
