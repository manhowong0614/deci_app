const {register,api}=require('../../lib/screen')
const {url}=require('../../lib/training')
const {catalogGoals,catalogMaterials,selection,selectionView,materialScroll,coverError}=require('../../lib/materials')
const materials=[['translations','释义','gloss_en'],['phrases','短语','phrase_en'],['sentences','例句','sentence_en'],['synonyms','近义词','synonym_en'],['cognates','同根词','cognate_en']]
register({
  data:{draft:'',term:''},
  async fetchView(){
    if(this.query.id){
      const detail=await api.get('/dictionary/words/'+encodeURIComponent(this.query.id))
      return {view:'detail',detail,sections:materials.map(([key,title,field])=>({key,title,rows:detail[key].map(r=>({en:r[field],zh:r.gloss_zh,pos:r.part_of_speech||'',audio_url:r.audio_url||null}))})).filter(s=>s.rows.length)}
    }
    const view=this.query.book?'textbook':this.query.view==='words'?'words':'books'
    if(view==='books'){
      this.catalog=catalogMaterials(await api.get('/dictionary/categories'))
      const goals=catalogGoals(this.catalog).map(g=>({...g,label:{primary:'小学',junior:'初中',senior:'高中'}[g.id]||g.name}))
      const goal=goals.find(g=>g.id===this.data.goal)?.id || goals[0]?.id||''
      const schoolGoals=goals.filter(g=>['primary','junior','senior'].includes(g.id)).sort((a,b)=>['primary','junior','senior'].indexOf(a.id)-['primary','junior','senior'].indexOf(b.id))
      const moreGoals=goals.filter(g=>!['primary','junior','senior'].includes(g.id))
      return {view,goals,schoolGoals,moreGoals,moreOpen:this.data.moreOpen||!['primary','junior','senior'].includes(goal),...selection(this.catalog,goal,{group:this.data.group})}
    }
    const result=await this.page(view)
    return {view,rows:result.items,cursor:result.next_cursor,total:result.total??null,editions:result.editions??null,bookSlug:this.query.slug||null,listTitle:String(this.query.label||'').slice(0,80),hasUnit:view==='textbook'&&!!this.query.unit}
  },
  page(view,cursor){
    if(view==='textbook')return api.get('/words',{book_id:this.query.book,unit_id:this.query.unit,q:this.data.term,cursor})
    return api.get('/dictionary/words',{book_slug:this.query.slug,q:this.data.term,limit:30,cursor})
  },
  async more(){
    if(!this.data.cursor)return
    const sequence=this.sequence, result=await this.page(this.data.view,this.data.cursor)
    if(this.sequence===sequence)this.setData({rows:this.data.rows.concat(result.items),cursor:result.next_cursor})
  },
  materialScroll,coverError,
  toggleGoals(){this.setData({moreOpen:!this.data.moreOpen})},
  choose(e){const goal=e.currentTarget.dataset.id;selectionView(this,{...selection(this.catalog,goal),moreOpen:!['primary','junior','senior'].includes(goal)})},
  group(e){selectionView(this,selection(this.catalog,this.data.goal,{group:e.currentTarget.dataset.id}))},
  book(e){
    const book=this.data.volumes[Number(e.currentTarget.dataset.i)]
    if(book && book.wordCount!==0)wx.navigateTo({url:url('dictionary',{view:'words',slug:book.id,label:book.title})})
  },
  words(e){wx.navigateTo({url:url('dictionary',{view:'words',slug:e.currentTarget.dataset.slug})})},
  async selectBook(){
    if(!this.data.bookSlug)return
    await api.put('/me/book',{book_id:null,dictionary_slug:this.data.bookSlug})
    wx.switchTab({url:'/pages/home/home'})
  },
  detail(e){wx.navigateTo({url:url('dictionary',{id:e.currentTarget.dataset.id})})},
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
  browseBooks(){wx.navigateTo({url:'/pages/dictionary/dictionary'})},
  clearSearch(){this.setData({draft:'',term:''});return this.reload()},
  type(e){this.setData({draft:e.detail.value})},
  search(){this.setData({term:this.data.draft.trim()});return this.reload()}
},['more','selectBook','quizOptions'])
