const {image}=require('../../lib/image-assets')
const {register,api}=require('../../lib/screen')
const training=require('../../lib/training')
const {modeName}=require('../../lib/modes')
const {catalog}=require('../../lib/game-catalog')
const {learningEntry}=require('../../lib/learning-entry')
const personal=require('../../lib/personal')
const daily=require('../../lib/daily')
const {homeBanners}=require('../../lib/home-banners')
const appearance=require('../../lib/appearance')
const {progressHint}=require('../../lib/training-status')
const homeContent=require('../../lib/home-content')
const overlay=require('../../lib/page-overlay')
const featuredPicks=[['R01','英汉配对'],['H04','听音定位'],['S01','跟读对照'],['W01','单词拼写'],['R05','语境推理'],['W04','词块组句']]
const featuredGames=featuredPicks.map(([id,showcase])=>{
  const game=catalog(id[0]).catalogItems.find(g=>g.id===id)
  return {...game,showcase,...(['R01','H04'].includes(id)?{cover:image('/assets/themes/featured-'+id+'.jpg')}:{})}
})
// Each board has six real games. An approved thumbnail is only paired with its
// corresponding animal. Use an existing game cover where the art has no match.
const boards={green:[['R01'],['R02','green'],['H02','green'],['S03','green'],['S04','green'],['W04']]}
const featuredByTheme=Object.fromEntries(Object.entries(boards).map(([theme,choices])=>[theme,choices.map(([id,art])=>{
  const game=catalog(id[0]).catalogItems.find(item=>item.id===id)
  return {...game,cover:art?image('/assets/themes/'+art+'-tile-'+id+'.jpg'):featuredGames.find(item=>item.id===id)?.cover||game.cover}
})]))
const guestLearning={action:'signin',detail:'和小得开始闯关',note:'登录后记录学习进度',label:'微信登录'}
function learningProgress(map,unit){
  const node=map?.units?.find(row=>row.unit_id===unit?.id)
  if(!node?.unlocked||!Number.isFinite(node.mastered)||!Number.isFinite(node.total))return null
  const stars=node.star_count||0
  return {...node,hint:progressHint(node,node),starsText:'★'.repeat(stars)+'☆'.repeat(3-stars),wordPercent:node.total?Math.min(100,100*node.mastered/node.total):0}
}
const animalLanes=[['H','听力'],['S','口语'],['R','阅读'],['W','写作']].map(([id,name])=>({id,name,items:training.games.filter(g=>g.category===id)}))
function groupNames(unit){return unit?Array.from({length:unit.groups},(_,i)=>'第 '+(i+1)+' 组'):[]}
register({
  data:{animalLanes,quickMaterialsOpen:false,quickBooks:[],recommendedBooks:[],homeGreeting:homeContent.greeting(),studyToolsOpen:false,compactCatalog:true,catalogExpanded:false,featuredGames,featuredByTheme,banners:homeBanners({guestPreview:true}),bannerIndex:0,bannerPaused:false,bannerVisible:true,bannerTouching:false,...catalog()},
  onLoad(){this.setData({mapExpanded:false,coursePreviewAvailable:api.coursePreviewEnabled()})},
  openCourseMatch(){wx.navigateTo({url:'/gameplay/word-match/word-match'})},
  openCoursePractice(){wx.navigateTo({url:'/gameplay/course-practice/course-practice'})},
  async fetchView(){
    this.setData({bannerVisible:true,bannerTouching:false})
    const recommendPromise=api.get('/books',{scope:'all'}).catch(()=>({items:[]}))
    const common={homeGreeting:homeContent.greeting()}
    try{
    const [me,checkIn,books,wrong,saved,hub,overview,lottery,dailyHome,stationHome]=await Promise.all([
      api.get('/me'),api.get('/check-in/today'),api.get('/books'),
      api.all('/words',{filter:'wrong'}),api.get('/rounds/active'),api.get('/training/home'),
      api.get('/me/overview').catch(()=>null),api.get('/lottery').catch(()=>null),api.get('/daily').catch(()=>null),api.get('/station').catch(()=>null)])
    const active=saved?.source==='chapter'?null:saved
    const book=books.items.find(b=>b.id===me.book_id)
    const sameSelection=book && book.id===this.data.book?.id && me.unit_id===this.data.me?.unit_id
    const last=hub.last_unit
    const preferred=me.unit_id||(last?.book_id===book?.id?last?.unit_id:null)
    const unit=book?.units.find(u=>u.id===(sameSelection?this.data.unit?.id:preferred))||book?.units[0]
    let homeMap=null
    if(book&&unit)try{homeMap=await api.get(training.path(book.id))}catch(error){if(error.code==='LOGIN_REQUIRED')throw error}
    const groups=groupNames(unit)
    const goal=me.preferences?.daily_goal||personal.prefs.daily_goal
    const progress=learningProgress(homeMap,unit)
    const view={...common,recommendedBooks:homeContent.recommendations(await recommendPromise,me.stage),quickBooks:homeContent.quickBooks(books.items,book),homeAvatar:personal.avatar(me.avatar),guestPreview:false,me,displayName:personal.displayName(me.nickname),book:book||null,source:me.source_book,hub,checkIn,active,activeName:active?modeName(active.mode):'',
      overview,lottery,dailyHome,goal,goalPercent:overview?Math.min(100,Math.round(overview.today/goal*100)):0,
      learningDay:checkIn.day||lottery?.day||'',dailyStatus:dailyHome?daily.states[dailyHome.state]||'查看今日赛事':'查看今日赛事',
      learning:learningEntry({hub,active,source:me.source_book,book,unit,learningProgress:progress}),bookTitle:book?[book.edition,book.grade,book.volume].filter(Boolean).join(' · ')||'当前教材':'',
      activeTrainingName:training.games.find(g=>g.id===hub.active?.game)?.name||'动物挑战',wrong:wrong.length,unit:unit||null,unitIndex:unit?book.units.indexOf(unit):0,
      groups,stationHome,homeMap,learningProgress:progress,part:Math.min(sameSelection?this.data.part||0:0,Math.max(0,groups.length-1))}
    return {...view,...(this.data.guestPreview?{bannerIndex:0}:{}),banners:homeBanners(view)}
    }catch(e){
      if(e.code!=='LOGIN_REQUIRED')throw e
      return {...common,recommendedBooks:homeContent.recommendations(await recommendPromise),quickBooks:[],homeAvatar:null,guestPreview:true,me:null,book:null,source:null,unit:null,overview:null,lottery:null,dailyHome:null,stationHome:null,homeMap:null,learningProgress:null,learning:guestLearning,learningDay:'',goalPercent:0,bannerIndex:0,banners:homeBanners({guestPreview:true})}
    }
  },
  onHide(){this.setData({bannerVisible:false,bannerTouching:false,quickMaterialsOpen:false})},
  openHomeProfile(){if(this.data.guestPreview)this.openSignin();else this.profile()},
  openQuickMaterials(){if(this.data.guestPreview){this.openSignin();return}const height=wx.getWindowInfo?.().windowHeight||720;this.setData({quickMaterialsOpen:true,quickBooksHeight:Math.min(Math.ceil(this.data.quickBooks.length/2)*80,height*.42)});overlay.sync(this)},
  closeQuickMaterials(){this.setData({quickMaterialsOpen:false});overlay.sync(this)},
  quickMaterial(e){const book=this.data.quickBooks.find(b=>b.id===e.currentTarget.dataset.id);if(!book)return;this.closeQuickMaterials();wx.navigateTo({url:training.url('settings',{view:'material',preview:'1',book:book.id})})},
  allMaterials(){this.closeQuickMaterials();this.settings()},
  recommendedBook(e){const book=this.data.recommendedBooks.find(b=>b.id===e.currentTarget.dataset.id);if(!book)return;if(this.data.guestPreview){this.openSignin();return}wx.navigateTo({url:training.url('settings',{view:'material',preview:'1',book:book.id})})},
  moreBooks(){if(this.data.guestPreview){this.openSignin();return}this.settings()},
  bannerChange(e){const index=Number(e.detail.current);if(Number.isInteger(index)&&index>=0&&index<this.data.banners.length)this.setData({bannerIndex:index})},
  selectBanner(e){const index=Number(e.currentTarget.dataset.index);if(Number.isInteger(index)&&index>=0&&index<this.data.banners.length)this.setData({bannerIndex:index})},
  toggleBanner(){this.setData({bannerPaused:!this.data.bannerPaused})},
  bannerTouchStart(){this.setData({bannerTouching:true})},
  bannerTouchEnd(){this.setData({bannerTouching:false})},
  openBanner(e){
    if(this.data.guestPreview){this.openSignin();return}
    if(e.currentTarget.dataset.id==='contest'&&this.data.dailyHome?.round_id&&['active','completed'].includes(this.data.dailyHome.state)){
      wx.navigateTo({url:'/pages/daily/daily?id='+encodeURIComponent(this.data.dailyHome.round_id)});return
    }
    const action={learning:'startLearning',lottery:'lottery',station:'station',contest:'contest'}[e.currentTarget.dataset.id]
    if(action)this[action]()
  },
  trainingGame(e){this.freeTraining(e)},
  freeTraining(e){
    if(this.data.guestPreview){this.openSignin();return}
    wx.navigateTo({url:training.url('training',{book:this.data.book?.id,unit:this.data.unit?.id,game:e?.currentTarget?.dataset?.game,mode:'free'})})
  },
  startLearning(){
    const actions={training:'resumeTraining',round:'resume',dictionary:'sourcePractice',textbook:'textbook',material:'settings',signin:'openSignin'}
    const action=actions[this.data.learning?.action]
    if(action)this[action]()
  },
  toggleStudyTools(){this.setData({studyToolsOpen:!this.data.studyToolsOpen})},
  toggleMap(){this.setData({mapExpanded:!this.data.mapExpanded})},
  toggleCatalog(){this.setData({catalogExpanded:!this.data.catalogExpanded})},
  wrongWords(){getApp().globalData.libraryTab=2;wx.switchTab({url:'/pages/library/library'})},
  filterGames(e){this.setData(catalog(e.currentTarget.dataset.category,this.data.catalogSearch))},
  searchGames(e){this.setData(catalog(this.data.catalogCategory,e.detail.value))},
  clearSearch(){this.setData(catalog(this.data.catalogCategory))},
  contest(){wx.navigateTo({url:'/pages/daily/daily'})},
  station(){wx.switchTab({url:'/pages/station/station'})},
  appearance(){if(this.data.guestPreview){this.openSignin();return}wx.navigateTo({url:'/pages/settings/settings?view=appearance'})},
  async toggleLight(){if(this.data.guestPreview){this.openSignin();return}await appearance.setPreference(this,'light',this.data.night?'day':'night')},
  lottery(){if(this.data.guestPreview){this.openSignin();return}wx.navigateTo({url:'/pages/lottery/lottery'})},
  profile(){wx.switchTab({url:'/pages/profile/profile'})},
  wallet(){if(this.data.guestPreview){this.openSignin();return}wx.switchTab({url:'/pages/mall/mall'})},
  dictionary(){wx.navigateTo({url:'/pages/dictionary/dictionary?view=words'})},
  memoryPlan(){if(this.data.guestPreview){this.openSignin();return}wx.navigateTo({url:'/pages/spaced-review/spaced-review'})},
  reviewShortcut(){if(this.data.guestPreview){this.openSignin();return}this.textbook({currentTarget:{dataset:{view:'reviews'}}})},
  textbook(e){
    const view=e?.currentTarget?.dataset?.view
    if(view==='reviews'){wx.navigateTo({url:training.url('training',{view})});return}
    wx.navigateTo({url:training.url('training',{book:this.data.book?.id,unit:this.data.unit?.id})})
  },
  material(){wx.navigateTo({url:training.url('dictionary',{view:'words',slug:this.data.source.book_slug})})},
  sourcePractice(){if(this.data.source.word_count!==0)wx.navigateTo({url:api.roundUrl({source:'dictionary',mode:'flash',dictionary_slug:this.data.source.book_slug})})},
  selectedWords(){wx.navigateTo({url:training.url('dictionary',{book:this.data.book.id,unit:this.data.unit.id})})},
  resumeTraining(){wx.navigateTo({url:training.url('session',{id:this.data.hub.active.id})})},
  showRoute(){if(this.data.guestPreview){this.openSignin();return}wx.navigateTo({url:training.url('route',{view:'material',book:this.data.book?.id})})},
  resume(){wx.navigateTo({url:api.roundUrl({id:this.data.active.id})})},
  async dailyTap(){
    if(this.data.checkIn.state==='ready'){
      try{const receipt=await api.post('/check-in/claim',{day:this.data.checkIn.day});wx.showToast({title:(receipt.coins_awarded?'金币 +'+receipt.coins_awarded+' · ':'')+'经验 +'+receipt.xp_awarded,icon:'none'})}
      finally{await this.reload()}
    }
  },
  chooseUnit(e){const unitIndex=Number(e.detail.value),unit=this.data.book.units[unitIndex],progress=learningProgress(this.data.homeMap,unit),learning=learningEntry({...this.data,unit,learningProgress:progress});this.setData({unit,unitIndex,groups:groupNames(unit),part:0,learning,learningProgress:progress,banners:homeBanners({...this.data,unit,learning})})},
  group(e){this.setData({part:Number(e.detail.value)})},
  bookPlay(){wx.navigateTo({url:api.roundUrl({source:'book',mode:'book',book_id:this.data.book.id,unit_id:this.data.unit.id,group:this.data.part})})},
  settings(){wx.navigateTo({url:'/pages/settings/settings?view=material'})},
  review(){wx.navigateTo({url:api.roundUrl({source:'wrong',mode:'review'})})}
},["dailyTap","toggleLight"])
