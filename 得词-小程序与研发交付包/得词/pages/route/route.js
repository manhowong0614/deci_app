const {register,api}=require('../../lib/screen')
const maps=require('../../lib/map')
const training=require('../../lib/training')
const {modes}=require('../../lib/modes')
async function details(map,i){
  const stop=map.stops[i]
  if(!stop)return {selected:-1,detail:null,rewardsOpen:false}
  const prev=map.stops[i-1],rule=stop.rule
  const words=stop.locked?[]:(await api.get('/chapters/'+stop.id+'/preview')).words
  return {selected:i,rewardsOpen:false,detail:{rule,words,boss:stop.bossRequired,
    examples:words.map(w=>w.en+'（'+w.zh+'）').slice(0,3).join('、')||'通关前一关后可预览词池。',
    unlock:prev?'在「'+prev.name+'」取得 '+prev.passStars+' 星后解锁。':'首关已开放。',
    passCount:rule.tiers.find(t=>t.stars>=rule.passStars).min,
    modes:stop.bossRequired?'首领试炼':modes.map(m=>m.name).join('、')}}
}
async function learningMap(page){
  const me=await api.get('/me')
  const source=me.source_book
  const bookId=source?.book_slug||me.book_id||''
  let nodes=[], title='', kind=''
  if(source){
    const map=await api.get('/dictionary/books/'+encodeURIComponent(bookId)+'/modules')
    title=map.title
    kind='dictionary'
    nodes=map.modules
  }else if(bookId){
    const [catalog,map]=await Promise.all([api.get('/books'),api.get(training.path(bookId))])
    const book=catalog.items.find(b=>b.id===bookId)
    title=book?[book.edition,book.grade,book.volume].filter(Boolean).join(' · '):bookId
    kind='textbook'
    nodes=map.units.map(u=>({...u,id:u.unit_id,kind:'unit'}))
  }
  const total=nodes.reduce((n,u)=>n+u.total,0),mastered=nodes.reduce((n,u)=>n+u.mastered,0)
  return {materialView:true,bookId,kind,title,nodes,total,mastered,percent:total?Math.floor(100*mastered/total):0,
    hasGroups:nodes.some(n=>n.kind==='group'),selected:bookId===page.data.bookId?page.data.selected:-1}
}
register({
  data:{selected:-1,moduleModes:modes.filter(m=>['clear','pair','spell','flash'].includes(m.id))},
  onLoad(query){if(query.view==='material')wx.setNavigationBarTitle({title:'闯关地图'})},
  async fetchView(){
    if(this.query.view==='material')return learningMap(this)
    const map=await maps.load()
    const index=map.stops.findIndex(s=>s.id===this.query.chapter)
    return {...map,passedCount:map.stops.filter(s=>s.passed).length,...await details(map,index)}
  },
  settings(){wx.navigateTo({url:'/pages/settings/settings'})},
  ruleHelp(){
    const content=this.data.kind==='dictionary'
      ?'每局最多 8 词，优先练未掌握的词。独立答对或翻卡选择“记住了”计入掌握，掌握本关至少 80% 的词即可解锁下一关。'
      :'每关对应教材目录中的一个单元。已发布的单元按教材通关规则开放；题库待发布时可先查看单元词表。'
    wx.showModal({title:'关卡规则',content,showCancel:false})
  },
  selectModule(e){
    const i=Number(e.currentTarget.dataset.i),node=this.data.nodes[i]
    if(this.data.kind==='textbook'&&!node.published){
      wx.navigateTo({url:training.url('dictionary',{book:this.data.bookId,unit:node.id})});return
    }
    if(!node.unlocked){
      wx.showModal({title:'这一关还未解锁',content:node.missing?'请先通关前面的关卡，还需掌握 '+node.missing+' 个词。':'请先完成前置关卡。',showCancel:false});return
    }
    if(this.data.kind==='textbook'){
      wx.navigateTo({url:training.url('training',{book:this.data.bookId,unit:node.id})});return
    }
    this.setData({selected:this.data.selected===i?-1:i})
  },
  modulePlay(e){
    const node=this.data.nodes[this.data.selected]
    if(node?.unlocked)wx.navigateTo({url:api.roundUrl({source:'dictionary',dictionary_slug:this.data.bookId,
      module_id:node.id,mode:e.currentTarget.dataset.mode})})
  },
  async toggle(e){
    const n=Number(e.currentTarget.dataset.i)
    this.query.chapter=n===this.data.selected?null:this.data.stops[n].id
    const patch=await details(this.data,this.query.chapter?n:-1)
    this.setData(patch,()=>{if(patch.selected>=0)wx.pageScrollTo({selector:'#chapter-'+n,duration:this.data.motion==='quiet'?0:180})})
  },
  toggleRewards(){this.setData({rewardsOpen:!this.data.rewardsOpen})},
  choose(){const stop=this.data.stops[this.data.selected];if(stop&&!stop.locked){
    getApp().globalData.selectedChapter=stop.id;wx.switchTab({url:'/pages/home/home'})}}
},["toggle"])
