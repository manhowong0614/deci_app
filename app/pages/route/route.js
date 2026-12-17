const {register,api}=require('../../lib/screen')
const maps=require('../../lib/map')
const training=require('../../lib/training')
const journey=require('../../lib/journey-map')
const status=require('../../lib/training-status')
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
  const override=page.query.book
  const source=override?null:me.source_book
  const bookId=override||source?.book_slug||me.book_id||''
  let nodes=[], title='', kind='',current='',active=null,chapters=[],review=null
  if(source){
    const map=await api.get('/dictionary/books/'+encodeURIComponent(bookId)+'/modules')
    title=map.title
    kind='dictionary'
    nodes=map.modules
  }else if(bookId){
    const responses=await Promise.all([api.get(training.path(bookId)),status.reviews(api)])
    const map=responses[0];review=responses[1]
    const book=map.book||(await api.get('/books')).items.find(b=>b.id===bookId)
    current=map.current_unit||''
    active=map.active||null
    chapters=map.chapters||[]
    const starts=new Map((map.chapters||[]).map(c=>[c.units[0],c.title]))
    title=book?[book.edition,book.grade,book.volume].filter(Boolean).join(' · '):bookId
    kind='textbook'
    nodes=map.units.map(u=>({...u,id:u.unit_id,kind:'unit',chapterTitle:starts.get(u.unit_id)||'',
      starsText:'★'.repeat(u.star_count||0)+'☆'.repeat(3-(u.star_count||0)),gateRows:training.gateRows(u.unlock_gap)}))
  }
  const total=nodes.reduce((n,u)=>n+u.total,0),mastered=nodes.reduce((n,u)=>n+u.mastered,0)
  if(kind==='dictionary')current=nodes.find(n=>n.unlocked&&n.mastered<n.total)?.id||nodes.find(n=>n.unlocked)?.id||''
  const sections=journey.sections(nodes,chapters)
  const currentNode=nodes.find(n=>n.id===current)
  return {materialView:true,bookId,kind,title,nodes,total,mastered,current,active,review,gapPanel:null,sections,currentTitle:currentNode?.title||'',
    expandedChapter:page.data.expandedChapter||sections.find(c=>c.nodes.some(n=>n.id===current))?.id||sections[0]?.id,
    percent:total?Math.floor(100*mastered/total):0,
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
  settings(){wx.navigateTo({url:'/pages/settings/settings?view=material'})},
  jumpCurrent(){if(this.data.current)wx.pageScrollTo({selector:'#material-'+this.data.current,duration:this.data.motion==='quiet'?0:180})},
  closeGap(){this.setData({gapPanel:null})},
  toggleChapter(e){this.setData({expandedChapter:e.currentTarget.dataset.id})},
  continueMap(){const id=this.data.active?.unit_id||this.data.current;const i=this.data.nodes.findIndex(n=>n.id===id);if(i>=0)return this.selectModule({currentTarget:{dataset:{i}}});this.settings()},
  trainGap(){
    const unit=this.data.gapPanel?.recommendation?.unit_id
    if(!unit)return
    wx.navigateTo({url:'/pages/training/training?'+api.query({book:this.data.bookId,unit})})
  },
  openReview(){wx.navigateTo({url:'/pages/course-review/course-review'})},
  gapWords(){const gap=this.data.gapPanel;if(gap)wx.navigateTo({url:training.url('dictionary',{book:this.data.bookId,unit:gap.recommendation?.unit_id||gap.prerequisite})})},
  ruleHelp(){
    const content=this.data.kind==='dictionary'
      ?'每局最多 8 词，优先练未掌握的词。独立答对或翻卡选择“记住了”计入掌握，掌握本关至少 80% 的词即可解锁下一关。'
      :this.data.nodes.some(n=>n.chapter_route)?'分关试点按教材顺序完成每个小关，最后一关通过后获得二星并解锁下一单元。其他单元继续沿用原规则。已开放的单元不会重锁。'
      :'二星解锁下一单元，三星是额外挑战。整单元与适用的易混、词族专项都达到 80%，获得二星。跨日换题巩固，已开放的单元不会重锁。'
    require('../../lib/learning-dialog').show({title:'关卡规则',content,showCancel:false})
  },
  selectModule(e){
    const i=Number(e.currentTarget.dataset.i),node=this.data.nodes[i]
    if(this.data.kind==='textbook'&&!node.published){
      wx.navigateTo({url:training.url('dictionary',{book:this.data.bookId,unit:node.id})});return
    }
    if(!node.unlocked && this.data.kind==='textbook'){
      const prev=this.data.nodes.find(n=>n.id===node.prerequisite)
      this.setData({gapPanel:{...node,art:journey.art(node.theme),previousTitle:prev?.title||node.prerequisite,previousRoute:prev?.chapter_route,
        coverageNotice:status.coverageNotice(node.unlock_coverage),
        studyStatus:status.studyStatus(node.recommendation,this.data.review,this.data.bookId,node.recommendation?.unit_id)}})
      return
    }
    if(!node.unlocked){
      require('../../lib/learning-dialog').show({title:'这一关还未解锁',content:node.missing?'请先通关前面的关卡，还需掌握 '+node.missing+' 个词。':'请先完成前置关卡。',showCancel:false});return
    }
    if(this.data.kind==='textbook'){
      wx.navigateTo({url:training.url('training',{book:this.data.bookId,unit:node.id})})
      return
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
  choose(){
    const stop=this.data.stops[this.data.selected]
    if(!stop||stop.locked)return
    const available=modes.filter(mode=>stop.bossRequired?mode.id==='gauntlet':mode.id!=='gauntlet')
    wx.showActionSheet({itemList:available.map(mode=>mode.name),success:({tapIndex})=>{
      const mode=available[tapIndex]
      if(mode)wx.navigateTo({url:api.roundUrl({source:'chapter',chapter:stop.id,mode:mode.id})})
    }})
  }
},["toggle","trainGap","selectModule","continueMap"])

