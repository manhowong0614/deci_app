const {register,api}=require('../../lib/screen')
const studentNav=require('../../lib/student-nav')
const {url}=require('../../lib/training')
const {catalogGoals,catalogMaterials,selection,selectionView,materialScroll,coverError}=require('../../lib/materials')
const recall=require('./recall')
const materials=[['translations','释义','gloss_en'],['parallel_forms','教材并列用法','form_en'],['sentences','例句','sentence_en'],['phrases','短语','phrase_en'],['synonyms','近义词','synonym_en'],['cognates','同根词','cognate_en']]
register({
  ...recall.methods,
  data:{...recall.empty,draft:'',term:'',total:null,editions:null,rows:[],cursor:null,lookupStart:false,
    initials:'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')},
  onLoad(q){
    if(q.id||(!q.book&&q.view!=='words'))return
    // The global search landing screen is local. A query or explicit browse starts the first read.
    this.hasView=true
    let label=q.label||''
    try{label=decodeURIComponent(label)}catch{}
    this.setData({lookupStart:!q.book&&!q.slug,loading:false,view:q.book?'textbook':'words',bookSlug:q.slug||null,listTitle:label.slice(0,80),hasUnit:!!(q.book&&q.unit)})
  },
  onHide(){clearTimeout(this.searchTimer)},
  onUnload(){clearTimeout(this.searchTimer)},
  async fetchView(){
    // Returning from a word must preserve the loaded pages and their cursor.
    if(this.restoreWords){
      this.restoreWords=false
      if(this.hasView&&this.data.rows.length)return {}
    }
    if(this.query.id){
      const detail=await api.get('/dictionary/words/'+encodeURIComponent(this.query.id))
      const sections=materials.map(([key,title,field])=>({
        key,title,
        rows:(detail[key]||[]).map((r,index)=>({
          id:key+'-'+index,
          en:r[field],zh:r.gloss_zh,pos:r.part_of_speech||'',audio_url:r.audio_url||null,
          ipa:r.phonetic_us||'',sense:r.sense_no||null,page:r.source_page||null,form:r.matched_form||'',
          source:r.source_label||(r.source_page?'教材原句':'')
        }))
      })).filter(s=>s.rows.length)
      if(!sections.some(s=>s.key==='translations')&&detail.gloss_zh){
        sections.unshift({key:'translations',title:'释义',rows:[{id:'gloss',zh:detail.gloss_zh}]})
      }
      const same=this.data.prompt&&detail.practice?.some(p=>p.key===this.data.prompt.key)
      return {view:'detail',detail,sections,bookmarkError:'',...(same?{}:recall.empty)}
    }
    const view=this.query.book?'textbook':this.query.view==='words'?'words':'books'
    if(view==='books'){
      this.catalog=catalogMaterials(await api.get('/dictionary/categories',{study:1}))
      const goals=catalogGoals(this.catalog).map(g=>({...g,label:{primary:'小学',junior:'初中',senior:'高中'}[g.id]||g.name}))
      const goal=goals.find(g=>g.id===this.data.goal)?.id || goals[0]?.id||''
      const schoolGoals=goals.filter(g=>['primary','junior','senior'].includes(g.id)).sort((a,b)=>['primary','junior','senior'].indexOf(a.id)-['primary','junior','senior'].indexOf(b.id))
      const moreGoals=goals.filter(g=>!['primary','junior','senior'].includes(g.id))
      return {view,goals,schoolGoals,moreGoals,bookCount:this.catalog.length,moreOpen:this.data.moreOpen||!['primary','junior','senior'].includes(goal),...selection(this.catalog,goal,{group:this.data.group})}
    }
    if(this.data.lookupStart)return {view,rows:[],cursor:null,total:null}
    const term=this.data.term
    const result=await this.page(view,term)
    return {view,rows:result.items,cursor:result.next_cursor,total:result.total??null,editions:result.editions??null}
  },
  page(view,term,cursor){
    if(view==='textbook')return api.get('/words',{book_id:this.query.book,unit_id:this.query.unit,q:term,cursor})
    const browse=!!cursor||term.length<3
    return api.get('/dictionary/words',{book_slug:this.query.slug,q:term,limit:30,cursor,...(browse?{include_total:0}:{})})
  },
  async more(){
    const {cursor,view,term,refreshing}=this.data
    if(!cursor||refreshing)return
    const sequence=this.sequence
    this.setData({paging:true})
    try{
      const result=await this.page(view,term,cursor)
      if(this.sequence===sequence)this.setData({rows:this.data.rows.concat(result.items),cursor:result.next_cursor})
    }catch(error){
      if(this.sequence===sequence)throw error
    }finally{if(!this.disposed)this.setData({paging:false})}
  },
  materialScroll,coverError,
  toggleGoals(){this.setData({moreOpen:!this.data.moreOpen})},
  choose(e){const goal=e.currentTarget.dataset.id;selectionView(this,{...selection(this.catalog,goal),moreOpen:!['primary','junior','senior'].includes(goal)})},
  group(e){selectionView(this,selection(this.catalog,this.data.goal,{group:e.currentTarget.dataset.id}))},
  book(e){
    const book=this.data.volumes[Number(e.currentTarget.dataset.i)]
    if(book?.catalogOnly)return
    if(book?.selfStudy)return studentNav.open(this,url('course-content',{book:book.id}))
    if(book && book.wordCount!==0)studentNav.open(this,url('dictionary',{view:'words',slug:book.id,label:book.title}))
  },
  words(e){studentNav.open(this,url('dictionary',{view:'words',slug:e.currentTarget.dataset.slug}))},
  async selectBook(){
    if(!this.data.bookSlug)return
    await api.put('/me/book',{book_id:null,dictionary_slug:this.data.bookSlug})
    wx.switchTab({url:'/pages/home/home'})
  },
  detail(e){
    this.restoreWords=!this.data.refreshing&&!this.data.refreshError
    studentNav.open(this,url('dictionary',{id:e.currentTarget.dataset.id}),()=>{
      this.restoreWords=false
      wx.showToast({title:'暂时无法打开词条，请重试',icon:'none'})
    })
  },
  async bookmark(){
    const {detail,refreshing,savingWord}=this.data
    if(!detail?.sense_id||savingWord||refreshing)return
    this.setData({savingWord:true,bookmarkError:''})
    try{
      const saved=!detail.saved
      const word=await api.put('/words/'+encodeURIComponent(detail.sense_id)+'/bookmark',{saved})
      if(this.disposed||this.data.detail?.sense_id!==detail.sense_id)return
      if(word.saved!==saved)throw new Error('收藏状态已变化，请刷新重试')
      this.setData({detail:{...this.data.detail,saved}})
      wx.showToast({title:saved?'已加入收藏词':'已取消收藏',icon:'none'})
    }catch(error){
      if(!this.disposed)this.setData({bookmarkError:error.message||'收藏未同步，请重试'})
    }finally{if(!this.disposed)this.setData({savingWord:false})}
  },
  async quizOptions(){
    if(this.data.quizGroups?.length){this.setData({quizOpen:!this.data.quizOpen});return}
    const result=await api.get('/books')
    if(this.disposed)return
    const unit=result.items.find(book=>book.id===this.query.book)?.units.find(unit=>unit.id===this.query.unit)
    if(!unit?.groups)throw new Error('本单元暂无可做词义小测的词条')
    this.setData({quizOpen:true,quizIndex:0,quizGroups:Array.from({length:unit.groups},(_,i)=>'第 '+(i+1)+' 组')})
  },
  quizGroup(e){const i=Number(e.detail.value);if(this.data.quizGroups?.[i])this.setData({quizIndex:i})},
  startQuiz(){
    const {book,unit}=this.query
    if(this.data.quizGroups?.[this.data.quizIndex])wx.navigateTo({url:api.roundUrl({source:'book',mode:'book',book_id:book,unit_id:unit,group:this.data.quizIndex})})
  },
  browseBooks(){studentNav.open(this,'/pages/dictionary/dictionary')},
  clearSearch(){return this.runLookup('')},
  byInitial(e){return this.runLookup(e.currentTarget.dataset.letter.toLowerCase())},
  browseAll(){return this.runLookup('',true)},
  type(e){
    const draft=e.detail.value
    this.setData({draft})
    clearTimeout(this.searchTimer)
    if(!draft.trim()){this.clearSearch();return}
    if(draft.trim()!==this.data.term)this.searchTimer=setTimeout(()=>this.runLookup(draft),350)
  },
  search(e){
    // IME confirmation may supply the final value after the last input event.
    const value=e?.detail?.value
    const draft=typeof value==='string'?value:value?.keyword??this.data.draft
    wx.hideKeyboard?.()
    return this.runLookup(draft)
  },
  runLookup(draft,browse=false){
    clearTimeout(this.searchTimer)
    if(this.disposed)return
    const term=draft.trim().replace(/\s+/g,' ')
    const lookupStart=!term&&!browse&&!this.query.book&&!this.query.slug
    if(this.data.refreshing&&term===this.data.term&&this.data.lookupStart===lookupStart){this.setData({draft});return}
    // Never display results or reuse a cursor belonging to the previous query.
    this.setData({draft,term,lookupStart,rows:[],total:null,cursor:null})
    return this.reload()
  }
},['more','selectBook','quizOptions'])
