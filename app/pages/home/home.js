const {register,api}=require('../../lib/screen')
const training=require('../../lib/training')
const maps=require('../../lib/map')
const {modes,modeName,activityLanes}=require('../../lib/modes')
function groupNames(unit){return unit?Array.from({length:unit.groups},(_,i)=>'第 '+(i+1)+' 组'):[]}
register({
  async fetchView(){
    const [map,me,checkIn,books,wrong,active,hub]=await Promise.all([
      maps.load(),api.get('/me'),api.get('/check-in/today'),api.get('/books'),
      api.all('/words',{filter:'wrong'}),api.get('/rounds/active'),api.get('/training/home')])
    const stop=map.stops[map.level]
    const book=books.items.find(b=>b.id===me.book_id)
    const sameSelection=book && book.id===this.data.book?.id && me.unit_id===this.data.me?.unit_id
    const last=hub.last_unit
    const preferred=me.unit_id||(last?.book_id===book?.id?last?.unit_id:null)
    const unit=book?.units.find(u=>u.id===(sameSelection?this.data.unit?.id:preferred))||book?.units[0]
    const groups=groupNames(unit)
    const availableModes=stop.bossRequired?modes.filter(m=>m.id==='gauntlet'):modes
    const activities=availableModes.map((mode,index)=>({...mode,index}))
    return {...map,me,book:book||null,source:me.source_book,hub,checkIn,active,
      activeName:active?modeName(active.mode):'',wrong:wrong.length,unit:unit||null,unitIndex:unit?book.units.indexOf(unit):0,
      groups,part:Math.min(sameSelection?this.data.part||0:0,Math.max(0,groups.length-1)),
      boss:stop.bossRequired,modes:availableModes,lanes:activityLanes(activities)}
  },
  textbook(e){
    const view=e.currentTarget.dataset.view
    if(view==='reviews'){wx.navigateTo({url:training.url('training',{view})});return}
    if(this.data.book)wx.navigateTo({url:training.url('training',{book:this.data.book.id,unit:this.data.unit?.id})})
  },
  material(){wx.navigateTo({url:training.url('dictionary',{view:'words',slug:this.data.source.book_slug})})},
  sourcePractice(){if(this.data.source.word_count!==0)wx.navigateTo({url:api.roundUrl({source:'dictionary',mode:'flash',dictionary_slug:this.data.source.book_slug})})},
  selectedWords(){wx.navigateTo({url:training.url('dictionary',{book:this.data.book.id,unit:this.data.unit.id})})},
  resumeTraining(){wx.navigateTo({url:training.url('session',{id:this.data.hub.active.id})})},
  showRoute(){wx.navigateTo({url:training.url('route',{view:'material'})})},
  themeRoute(){wx.navigateTo({url:training.url('route',{chapter:this.data.stops[this.data.level].id})})},
  async dailyTap(){
    if(this.data.checkIn.state==='ready'){
      try{const receipt=await api.post('/check-in/claim',{day:this.data.checkIn.day});wx.showToast({title:'+'+receipt.xp_awarded+' 经验值 · +'+(receipt.coins_awarded||0)+' 金币',icon:'none'})}
      finally{await this.reload()}
    }
  },
  modeTap(e){wx.navigateTo({url:api.roundUrl({source:'chapter',chapter:this.data.stops[this.data.level].id,mode:this.data.modes[e.currentTarget.dataset.i].id})})},
  resume(){wx.navigateTo({url:api.roundUrl({id:this.data.active.id})})},
  chooseUnit(e){const unitIndex=Number(e.detail.value),unit=this.data.book.units[unitIndex];this.setData({unit,unitIndex,groups:groupNames(unit),part:0})},
  group(e){this.setData({part:Number(e.detail.value)})},
  bookPlay(){wx.navigateTo({url:api.roundUrl({source:'book',mode:'book',book_id:this.data.book.id,unit_id:this.data.unit.id,group:this.data.part})})},
  settings(){wx.navigateTo({url:'/pages/settings/settings'})},
  review(){wx.navigateTo({url:api.roundUrl({source:'wrong',mode:'review'})})}
},["dailyTap"])
