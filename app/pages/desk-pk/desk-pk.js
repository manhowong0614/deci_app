const {register,api}=require('../../lib/screen')
const {entries}=require('../../lib/published-games')
const {lessonFromQuery,mapPage}=require('../../lib/course-books')
const root='/desk-pk'
const valid=value=>/^[a-f0-9]{32}$/.test(value||'')
const seconds=ms=>ms==null?'':(ms/1000).toFixed(3)+' 秒'
function show(row){
  if(!row)return null
  return {...row,name:entries[row.game]?.name||'教材游戏',
    difficulty_label:{easy:'轻松',normal:'标准',hard:'进阶'}[row.difficulty],
    duration_label:row.duration_minutes && (row.duration_minutes%60===0?row.duration_minutes/60+' 小时':row.duration_minutes+' 分钟'),
    my_time:seconds(row.my_ms),friend_time:seconds(row.friend_ms),
    caption:row.finished?{me:'你赢啦！',friend:'同桌获胜',tie:'平局'}[row.winner]:row.expired?'已结束':
      row.old_invite?'邀请需更新':row.waiting?'等待同桌应战':row.done?'等待同桌完成':row.joined?'待完成':'待邀请'}
}

register({
  data:{match:null,history:[],invitation:null,joinNotice:'',candidate:null,report:null},
  onLoad(query){
    this.wantPlay=query.start==='1'
    this.id=valid(query.id)?query.id:null
    this.reportId=valid(query.report)?query.report:null
    this.candidate=query.book&&query.lesson&&Object.prototype.hasOwnProperty.call(entries,query.game)
      ?{book:query.book,lesson_id:lessonFromQuery(query.lesson),game:query.game}:null
  },
  async fetchView(){
    let match=null,invitation=null,full=false
    if(this.id) {
      try{
        const entry=await api.get(root+'/'+this.id,{view:'entry'})
        match=show(entry.duel)
        invitation=show(entry.invitation)
        full=!!entry.full
      }
      catch(error){
        if(error.code!=='NOT_FOUND')throw error
        // Earlier servers only provided a separate invitation endpoint.
        invitation=show(await api.get(root+'/'+this.id+'/invitation'))
      }
    }
    const reportId=this.id?match?.report_id||invitation?.report_id:this.reportId
    const [history,report]=await Promise.all([
      api.get(root),reportId?api.get('/course-reports/'+reportId):null
    ])
    const reportView=report?{...report,name:entries[report.game]?.name||'教材游戏',
      accuracy:report.answers_total?Math.round(report.answers_correct*100/report.answers_total):0}:null
    return {match,history:history.items.map(show),cursor:history.next_cursor,invitation,full,joinNotice:'',report:reportView,
      candidate:this.candidate?{...this.candidate,name:entries[this.candidate.game].name}:null}
  },
  onShow(){
    if(!this.wantPlay)return
    this.wantPlay=false
    this.play()
  },
  async join(){
    this.setData({joinNotice:''})
    try{
      await api.post(root+'/'+this.id+'/join')
      await this.reload()
    }catch(error){
      if(error.code==='DUEL_FULL')return this.reload()
      if(!['PK_UNIT_INCOMPLETE','PK_NO_SHARED_LESSONS','PK_SHARED_MATERIAL_SHORT'].includes(error.code))throw error
      if(!this.disposed)this.setData({joinNotice:error.message})
    }
  },
  play(){
    const match=this.data.match
    if(match&&!match.done&&!match.expired&&!match.waiting&&!match.old_invite)
      wx.navigateTo({url:'/gameplay/writing-desk/writing-desk?'+api.query({desk:match.id,game:match.game})})
  },
  learnForPk(){
    const book=this.data.invitation?.book
    if(book)wx.navigateTo({url:mapPage+'&'+api.query({book})})
  },
  async more(){
    if(!this.data.cursor)return
    const page=await api.get(root,{cursor:this.data.cursor})
    this.setData({history:[...this.data.history,...page.items.map(show)],cursor:page.next_cursor})
  },
  async pick(e){
    this.id=e.currentTarget.dataset.id
    this.reportId=null
    await this.reload()
  },
  choose(){
    const report=this.data.report
    const candidate=report||(this.data.match?null:this.candidate)
    wx.navigateTo({url:'/pages/course-games/course-games?'+api.query({mode:'pk',book:candidate?.book,
      lesson:candidate?.lesson_id,unit:report?.unit_id,game:candidate?.game,report:report?.mine?report.id:undefined})})
  },
  onShareAppMessage(event){
    const {match,report,invitation}=this.data
    const duel=match||invitation
    const reportOnly=event?.target?.dataset?.kind==='report'
    const id=reportOnly?undefined:duel?.id||this.id
    const reportId=reportOnly||!id?report?.id:duel?.report_id
    const title=id?'来和我同桌 PK · '+(duel?.name||'教材挑战'):
      report?`得词闯关战报 · ${report.name} · 首答 ${report.accuracy}%`:'得词 · 同桌 PK'
    return {title,path:id||reportId?'/pages/desk-pk/desk-pk?'+api.query({id,report:reportId}):'/pages/home/home'}
  }
},['join','more'])
