const {register,api,confirm}=require('../../lib/screen')
const appearance=require('../../lib/appearance')
const {catalogGoals,catalogMaterials,school,sourceMaterial,textbookMaterial,selection}=require('../../lib/materials')
const schoolIcons={primary:'flash',junior:'spell',senior:'context'}
const schoolExams=['junior_exam','senior_exam']
register({
  data:{themes:appearance.themes},
  onLoad(q){this.setData({appearanceOpen:q.view==='appearance'})},
  async fetchView(){
    let sourceError=''
    const [me,books,dictionary]=await Promise.all([api.get('/me'),api.get('/books',{scope:'all'}),
      api.get('/dictionary/categories').catch(e=>{sourceError=e.message;return {items:[]}})])
    this.catalog=[...books.items.map(textbookMaterial),...catalogMaterials(dictionary)]
    const saved=me.source_book?sourceMaterial(me.source_book):this.catalog.find(r=>r.kind==='textbook'&&r.id===me.book_id)
    const goal=saved?.goal||me.stage||''
    const goals=catalogGoals(this.catalog,true)
    const schoolGoals=goals.filter(g=>school.includes(g.id)).map(g=>({...g,icon:schoolIcons[g.id]}))
    const examGoals=goals.filter(g=>schoolExams.includes(g.id))
    const moreGoals=goals.filter(g=>!school.includes(g.id)&&!schoolExams.includes(g.id))
    const savedTitle=saved?.kind==='textbook'?[saved.group,saved.title].join(' · '):saved?.title
    return {me,schoolGoals,examGoals,moreGoals,savedTitle:savedTitle||'',
      moreOpen:moreGoals.some(g=>g.id===goal),sourceError,...selection(this.catalog,goal,{...saved,unit:me.unit_id})}
  },
  toggleGoals(){this.setData({moreOpen:!this.data.moreOpen})},
  toggleAppearance(){this.setData({appearanceOpen:!this.data.appearanceOpen})},
  choose(e){this.setData(selection(this.catalog,e.currentTarget.dataset.id))},
  kind(e){this.setData(selection(this.catalog,this.data.goal,{kind:e.currentTarget.dataset.id}))},
  group(e){this.setData(selection(this.catalog,this.data.goal,{kind:this.data.kind,group:e.currentTarget.dataset.id}))},
  book(e){
    const book=this.data.volumes[Number(e.currentTarget.dataset.i)]
    if(book && book.wordCount!==0)this.setData(selection(this.catalog,this.data.goal,{...book,unit:book.units[0]?.id}))
  },
  unit(e){const unitIndex=Number(e.detail.value);this.setData({unitIndex,unit:this.data.units[unitIndex]})},
  async confirm(e){
    const {goal,material,me,unit}=this.data
    const onlyStage=e?.currentTarget?.dataset?.action==='stage'
    if(!material && !onlyStage)throw new Error('请先选择学习方向和具体册次')
    if(!onlyStage && material.wordCount===0)throw new Error('本册暂无词条，请选择其他册次')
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
    await api.put('/me/book',payload)
    wx.switchTab({url:'/pages/home/home'})
  },
  async look(e){const {field,value}=e.currentTarget.dataset;await appearance.setPreference(this,field,value)}
},['confirm','look'])
