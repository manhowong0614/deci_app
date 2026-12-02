const {register,api}=require('../../lib/screen')
const {games,path,url,start,ability}=require('../../lib/training')
const difficulties=['easy','normal','hard']
function options(unit,game,difficulty,count){
  const selected=games.find(g=>g.id===game)||games[0]
  const available=unit.counts[selected.id]?.[selected.id==='G09'?'normal':difficulty]||0
  return {selected,game:selected.id,difficulty,count,available,actual:Math.min(available,count||available)}
}
register({
  data:{difficulties,difficultyNames:['简单','普通','困难'],sizes:[5,10,20,0],games:games.slice(0,9),difficulty:'normal',game:'G01',count:10},
  async fetchView(){
    const q=this.query
    if(q.view==='reviews'){
      const review=await api.get('/training/reviews')
      const groups=review.units.map(u=>({...u,breakdown:Object.entries(u.abilities).map(([a,v])=>ability[a]+' '+v.available+' 项').join(' · ')}))
      return {view:'reviews',review,groups}
    }
    let map
    try{map=await api.get(path(q.book))}
    catch(e){
      if(e.code!=='NOT_FOUND')throw e
      return {view:'map',map:{units:[]},notice:'当前教材暂无已接入的挑战地图，可更换教材或返回独立练习。'}
    }
    const node=map.units.find(u=>u.unit_id===q.unit)
    if(!node?.unlocked)return {view:'map',map,notice:q.unit?(node?.published?'请先完成前置单元':'单元题库待发布'):''}
    let unit
    try{unit=await api.get(path(q.book,q.unit))}
    catch(e){
      if(!['UNIT_LOCKED','CONTENT_UNPUBLISHED'].includes(e.code))throw e
      return {view:'map',map:await api.get(path(q.book)),notice:e.message}
    }
    return {view:'unit',node,unit,map,preview:unit.words.map(w=>({en:w.headword,zh:w.gloss_zh,audio_url:w.audio_url||null,source_word_id:w.source_word_id||null})),
      ...options(unit,this.data.game,this.data.difficulty,this.data.count)}
  },
  onLoad(q){if(games.slice(0,9).some(g=>g.id===q.game))this.setData({game:q.game})},
  selectUnit(e){const unit=this.data.map.units[e.currentTarget.dataset.i]
    if(!unit.published){
      wx.navigateTo({url:url('dictionary',{book:this.query.book,unit:unit.unit_id})})
      return
    }
    if(!unit.unlocked){
      const prev=this.data.map.units.find(n=>n.unit_id===unit.prerequisite)
      wx.showModal({title:'单元待解锁',content:'请先完成 '+(prev?.title||unit.prerequisite)+'，还需掌握 '+unit.missing+' 个词。',showCancel:false});return
    }
    this.query.unit=unit.unit_id;return this.reload()
  },
  map(){delete this.query.unit;return this.reload()},
  settings(){wx.navigateTo({url:'/pages/settings/settings'})},
  choose(e){const {field,value}=e.currentTarget.dataset
    const next={...this.data,[field]:field==='count'?Number(value):value}
    this.setData(options(next.unit,next.game,next.difficulty,next.count))
  },
  async launch(e){
    let body
    if(this.data.view==='reviews'){
      const group=this.data.groups[e.currentTarget.dataset.i]
      body={source:'review',revision:this.data.review.revision}
      if(group)Object.assign(body,{book_id:group.book_id,unit_id:group.unit_id})
    }else{
      const {unit,game,difficulty,count}=this.data
      body={source:'unit',book_id:unit.book_id,unit_id:unit.unit_id,game}
      if(game!=='G09')Object.assign(body,{difficulty,count})
    }
    try{const round=await start(body);if(round)wx.navigateTo({url:url('session',{id:round.id})})}
    catch(e){if(['NOT_DUE','REVIEW_CHANGED','UNIT_LOCKED','CONTENT_UNPUBLISHED','EMPTY_POOL'].includes(e.code))await this.reload();throw e}
  },
  dictionary(e){wx.navigateTo({url:url('dictionary',{id:e.detail.id})})},
  textbookWords(e){wx.navigateTo({url:url('dictionary',{book:this.query.book,unit:e.currentTarget.dataset.unit||this.query.unit})})}
},['launch','selectUnit','map'])
