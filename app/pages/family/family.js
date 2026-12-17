const {register,api,confirm}=require('../../lib/screen')
const versions=require('../../lib/versions')
const focuses=require('../../lib/published-games').groups.map(({id,lobbyLabel})=>({id,label:lobbyLabel}))
const tasks={
  recognize:'选一款认词游戏。完成一局后，找出两个容易混淆的词，合上屏幕说出它们的意思。',
  listen:'选一款听音游戏。听清再选，完成一局后和同桌互相读两个词，请对方说出意思。',
  spell:'选一款拼词游戏。完成一局后，遮住答案再写一个刚才犹豫过的词，对照教材自查。',
  speak:'选一款跟读游戏。先听原音再跟读，回听自己的录音，挑一句重新读给同桌听。',
  phrase:'选一款搭配游戏。完成一局后，和同桌轮流说出词组的前半部分，请对方补全。',
  sentence:'选一款组句游戏。完成一局后，选一句读给同桌听，试着换一个词再说一遍。'
}
const actions=['select','generate','join','link','goal','interest','toggleShare','accept','leave']
const dataOf=e=>e.currentTarget.dataset
function study(row){
  if(!row)return null
  const change=row.active-row.previous_active
  const max=Math.max(1,...row.days.map(d=>d.observed))
  return {...row,comparison:change===0?'与前 7 天持平':'比前 7 天'+(change>0?'多':'少')+Math.abs(change)+' 天',
    goalLabel:row.active>=row.goal?'已达成':'还差 '+(row.goal-row.active)+' 天',
    days:row.days.map(d=>({...d,label:d.day.slice(5).replace('-','/'),height:Math.round(48*d.observed/max)})),
    examples:(row.examples||[]).map((r,index)=>({...r,index,skill:r.skill==='spell'?'拼词':'认词'}))}
}
register({
  data:{focuses,focus:focuses[0],goals:[1,2,3,4,5,6,7],tab:'child',joinText:'',code:'',invite:'',selected:0,showJoin:false},
  onLoad(q){
    const invite=/^[a-f0-9]{32}$/.test(q.recommend||'')?q.recommend:''
    const viaTeacher=!!invite||q.participant==='1'
    if(!viaTeacher&&q.tab==='teacher'&&!versions.options.some(t=>t.id==='teacher')){
      wx.reLaunch?.({url:versions.url('child')})
    }
    const tab=viaTeacher?'teacher':versions.options.some(t=>t.id===q.tab)?q.tab:'child'
    const focus=focuses.find(f=>f.id===q.focus)||focuses[0]
    const title=viaTeacher?'老师的推荐':tab==='child'?'我的进步':tab==='teacher'?'教师版':'家长版'
    this.setData({focus,task:tasks[focus.id],viaTeacher,queryFocus:!!invite,tab,invite,title,
      workspace:q.workspace==='1'&&!viaTeacher&&tab!=='child',selected:Number(q.child)||0})
  },
  async fetchView(){
    const {tab,selected}=this.data
    if(tab==='teacher')return {teacher:await api.get('/teaching')}
    const home=await api.get('/family')
    const links=home.links.filter(l=>l[tab]===home.id)
    const children=links.filter(l=>l.state==='approved')
    const child=children.find(l=>l.peer===selected)||children[0]
    const report=tab==='parent'&&child?await api.get('/family/report',{child:child.peer}):null
    const code=home.id===this.codeOwner&&home.server_time<this.expires&&!links.some(r=>r.state==='pending')?this.data.code:''
    return {id:home.id,links,children,code,selected:child?.peer||0,report,
      plusDate:report?.plus?new Date((report.member_until+28800)*1000).toISOString().slice(0,10):'',
      progress:study(tab==='child'?home.study:report?.study)}
  },
  onHide(){
    this.sequence++
    this.hasView=false
    this.setData({loading:true,report:null,links:[],children:[],progress:null,teacher:null,code:'',joinText:''})
  },
  async onPullDownRefresh(){try{await this.refresh()}finally{wx.stopPullDownRefresh()}},
  async refresh(){
    this.hasView=false
    this.setData({report:null,progress:null,links:[],children:[],teacher:null})
    await this.reload()
  },
  switchVersion(){versions.open()},
  settings(){wx.navigateTo({url:'/pages/settings/settings'})},
  recommendations(){wx.navigateTo({url:'/pages/family/family?participant=1'})},
  privileges(e){
    const child=this.data.tab==='parent'&&this.data.report?.id
    const focus=dataOf(e).focus||'trend'
    wx.navigateTo({url:'/pages/mall/privileges?focus='+focus+(child?'&child='+child:'')})
  },
  async select(e){this.setData({selected:Number(dataOf(e).id)});await this.refresh()},
  async generate(){
    const r=await api.post('/family/code')
    this.codeOwner=r.child
    this.expires=r.expires
    this.setData({code:r.child+'-'+r.code})
  },
  toggleJoin(){this.setData({showJoin:!this.data.showJoin,joinText:''})},
  type(e){this.setData({joinText:e.detail.value})},
  async join(){
    const m=this.data.joinText.toUpperCase().replace(/\s/g,'').match(/^(\d{1,10})-([A-Z2-9]{10})$/)
    if(!m)throw new Error('请填写孩子页面显示的完整家庭码，包含编号和短横线。')
    if(!await confirm('确认家长身份','我确认是学员 #'+m[1]+' 的监护人，同意仅为陪伴学习查看学习记录。','申请绑定'))return
    await api.post('/family/join',{child:Number(m[1]),code:m[2]})
    this.setData({joinText:'',showJoin:false})
    await this.refresh()
  },
  async link(e){
    const {peer,link,action}=dataOf(e)
    const approve=action==='approve'
    if(!await confirm(approve?'这是你的家长吗？':'结束关联？',approve?'请当面核对账号 #'+peer+'。同意后，对方能看学习情况和会员状态、调整目标。':'与账号 #'+peer+' 的申请或绑定会取消，学习记录会保留。',approve?'同意绑定':'确认'))return
    await api.post('/family/link',{peer:Number(peer),link,action})
    await this.refresh()
  },
  async goal(e){
    const days=Number(dataOf(e).id)
    await api.post('/family/goal',{child:this.data.selected,days})
    await this.refresh()
    wx.showToast({title:'目标已同步',icon:'none'})
  },
  async interest(e){
    const child=this.data.selected
    const choices=this.data.report.budgets
    let budget='withdraw'
    if(!dataOf(e).withdraw){
      const choice=await new Promise(resolve=>wx.showActionSheet({itemList:choices.map(c=>c.label),
        success:r=>resolve(choices[r.tapIndex]),fail:()=>resolve(null)}))
      if(!choice||!await confirm('提交预算调研',choice.label+'。仅用于了解家长需求，不下单、不扣费，可随时撤回。','确认提交'))return
      budget=choice.id
    }
    await api.post('/family/interest',{child,budget})
    await this.refresh()
  },
  orders(e){
    const child=dataOf(e).checkout?this.data.selected:0
    wx.navigateTo({url:'/pages/family/orders'+(child?'?child='+child:'')})
  },
  chooseFocus(e){
    const focus=focuses.find(f=>f.id===dataOf(e).id)
    if(focus)this.setData({focus,task:tasks[focus.id]})
  },
  copyTask(){wx.setClipboardData({data:'得词 · '+this.data.focus.label+'练习\n'+this.data.task+'\n明天再试一次，看看还能记住哪些内容。'})},
  practice(){
    const target=this.data.tab==='teacher'&&this.data.queryFocus?'?focus='+this.data.focus.id:''
    wx.navigateTo({url:'/pages/course-games/course-games'+target})
  },
  review(){wx.navigateTo({url:'/pages/course-review/course-review'})},
  async toggleShare(){
    if(this.data.tab!=='teacher'||this.data.viaTeacher)return
    const enabled=!this.data.teacher.code
    if(!await confirm(enabled?'创建教师推荐？':'停止推荐？',enabled?'我以老师身份推荐得词，只查看汇总人数，不收集学生名单。':'旧链接将失效，已接受推荐的同学仍可学习。',enabled?'创建链接':'停止推荐'))return
    await api.post('/teaching/share',{enabled})
    await this.refresh()
  },
  onShareAppMessage(){
    const code=this.data.tab==='teacher'&&!this.data.viaTeacher&&this.data.teacher?.code
    return code?{title:'今天一起练'+this.data.focus.label+'，隔天再挑战一次',
      path:'/pages/family/family?recommend='+code+'&focus='+this.data.focus.id}:
      {title:'来得词一起练英语',path:'/pages/home/home'}
  },
  async accept(){
    await api.post('/teaching/accept',{code:this.data.invite})
    this.setData({invite:''})
    await this.refresh()
  },
  async leave(){
    if(!await confirm('退出推荐统计？','将移除推荐关联，教材和进度不受影响。','退出统计'))return
    await api.post('/teaching/leave')
    await this.refresh()
  }
},actions)
