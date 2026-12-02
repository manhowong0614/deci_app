const {register,api}=require('../../lib/screen')
const {url}=require('../../lib/training')
const {catalogGoals,catalogMaterials,selection}=require('../../lib/materials')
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
      const goals=catalogGoals(this.catalog)
      const goal=goals.find(g=>g.id===this.data.goal)?.id || (goals.length===1?goals[0].id:'')
      return {view,goals,...selection(this.catalog,goal,{group:this.data.group})}
    }
    const result=await this.page(view)
    return {view,rows:result.items,cursor:result.next_cursor,bookSlug:this.query.slug||null}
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
  choose(e){this.setData(selection(this.catalog,e.currentTarget.dataset.id))},
  group(e){this.setData(selection(this.catalog,this.data.goal,{group:e.currentTarget.dataset.id}))},
  book(e){
    const book=this.data.volumes[Number(e.currentTarget.dataset.i)]
    if(book && book.wordCount!==0)wx.navigateTo({url:url('dictionary',{view:'words',slug:book.id})})
  },
  words(e){wx.navigateTo({url:url('dictionary',{view:'words',slug:e.currentTarget.dataset.slug})})},
  async selectBook(){
    if(!this.data.bookSlug)return
    await api.put('/me/book',{book_id:null,dictionary_slug:this.data.bookSlug})
    wx.switchTab({url:'/pages/home/home'})
  },
  detail(e){wx.navigateTo({url:url('dictionary',{id:e.currentTarget.dataset.id})})},
  type(e){this.setData({draft:e.detail.value})},
  search(){this.setData({term:this.data.draft.trim()});return this.reload()}
},['more','selectBook'])
