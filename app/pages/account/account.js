const studentNav=require('../../lib/student-nav')
const {register,api,confirm}=require('../../lib/screen')
const {weeklyView}=require('../../lib/weekly-report')
const {displayName}=require('../../lib/personal')
const {terms,privacy,openPrivacyGuide}=require('../../lib/legal-copy')
const channels=[['parents','家长社群'],['education','教育内容账号'],['school','学校或机构'],['other','其他']].map(([id,label])=>({id,label}))
const statusName={received:'已受理',processing:'处理中',resolved:'已办结'}
const historyRows=items=>items.map(r=>({...r,statusName:statusName[r.status],date:new Date((r.at+28800)*1000).toISOString().slice(0,16).replace('T',' ')}))
const readImage=filePath=>new Promise((resolve,reject)=>wx.getFileSystemManager().readFile({filePath,encoding:'base64',success:r=>resolve(r.data),fail:()=>reject(new Error('无法读取图片，请重新选取'))}))
const copy={
  feedback:{title:'意见反馈',intro:'遇到了问题，或者有更好的想法？欢迎告诉我们。',label:'问题或建议',form:true},
  partner:{title:'合作人计划',intro:'适合想一起开发教材资源、推广课程或开展学校合作的伙伴。提交后等待运营联系。',label:'合作方向与想法',form:true},
  author:{title:'联系作者 / 合作',intro:'可提交教材定制、内容合作和使用问题。',label:'想联系的事项',form:true},
  close_account:{title:'注销账号',intro:'这里提交注销申请，不会立即删除账号。运营核对后处理，期间仍可登录。'},
  terms,privacy,
  member:{title:'家长周报',intro:'看见每一小步的进步，一起安排下一次轻松的练习。'}
}
register({
  data:{message:'',contact:'',report:null,remaining:0,used:false,channels,selectedChannels:{},photos:[],plan:{},adult:false,terms:false,history:[],tab:'form'},
  onLoad(q){
    const view=Object.prototype.hasOwnProperty.call(copy,q.view)?q.view:'feedback'
    const display=copy[view]
    this.setData({view,...display,newService:['partner','feedback'].includes(view),tab:q.tab==='history'&&view==='feedback'?'history':'form'})
    if(view==='feedback'&&q.topic==='membership')this.setData({message:'我想了解开通或续期超级会员。'})
    wx.setNavigationBarTitle?.({title:display.title})
  },
  async fetchView(){
    if(this.data.view==='close_account'||this.data.form){
      const status=await api.get('/me/support',{kind:this.data.view})
      if(this.data.view==='feedback'&&this.data.tab==='history'){
        const history=await api.get('/me/support/history')
        return {...status,history:historyRows(history.items),historyCursor:history.next_cursor}
      }
      return status
    }
    if(this.data.view!=='member')return {}
    this.reportHidden=false
    const version=this.sequence
    const me=await api.get('/me')
    const expires=Date.now()+Math.max(0,(me.member_until-me.server_time)*1000)
    let report=null
    if(expires>Date.now()){
      try{report=await api.get('/me/report')}
      catch(e){if(e.code!=='ENTITLEMENT_REQUIRED')throw e}
    }
    const remaining=report?Math.max(0,Math.ceil((expires-Date.now())/86400000)):0
    if(report&&remaining&&!this.reportHidden&&!this.disposed&&version===this.sequence){
      clearTimeout(this.reportExpiry)
      this.reportExpiry=setTimeout(()=>{this.setData({report:null,selectedDay:null,remaining:0,used:true})},Math.min(2147483647,expires-Date.now()))
      const view=weeklyView(report)
      return {me,displayName:displayName(me.nickname),remaining,used:me.trial_used,report:view,selectedDay:view.days[view.days.length-1]||null}
    }
    const attendance=await api.get('/check-in/today')
    const week=attendance.calendar||[]
    const visits=week.filter(d=>d.checked).length
    const familyTip=visits?'请孩子挑两个学过的词，遮住释义说说意思，明天再试一次。':'和孩子选好课本，一起完成一轮认词。遇到难词时，可以先听示范。'
    return {me,displayName:displayName(me.nickname),visits,familyTip,week,remaining:0,used:me.trial_used,report:null,selectedDay:null}
  },
  onHide(){if(this.data.view==='member'){this.reportHidden=true;clearTimeout(this.reportExpiry);this.setData({report:null,selectedDay:null,week:null,visits:0});this.hasView=false}},
  onUnload(){clearTimeout(this.reportExpiry)},
  membership(){studentNav.membership(this,'report')},
  selectDay(e){const day=this.data.report?.days.find(item=>item.day===e.currentTarget.dataset.day);if(day)this.setData({selectedDay:day})},
  input(e){this.setData({[e.currentTarget.dataset.key]:e.detail.value})},
  planInput(e){this.setData({['plan.'+e.currentTarget.dataset.key]:e.detail.value})},
  channel(e){const id=e.currentTarget.dataset.id;this.setData({['selectedChannels.'+id]:!this.data.selectedChannels[id]})},
  agreement(e){const key=e.currentTarget.dataset.key;this.setData({[key]:!this.data[key]})},
  scrollForm(){wx.pageScrollTo?.({selector:'#partner-application',offsetTop:-(this.data.studentNav?.height||0)-10,duration:this.data.motion==='quiet'?0:250})},
  toggleProgram(){this.setData({programOpen:!this.data.programOpen})},
  toggleTerms(){this.setData({termsOpen:!this.data.termsOpen})},
  async serviceTab(e){const tab=e.currentTarget.dataset.tab;if(tab===this.data.tab)return;this.setData({tab});if(tab==='history')await this.reload()},
  async moreFeedback(){
    if(!this.data.historyCursor)return
    const page=await api.get('/me/support/history',{cursor:this.data.historyCursor})
    this.setData({history:[...this.data.history,...historyRows(page.items)],historyCursor:page.next_cursor})
  },
  async choosePhotos(){
    const limit=this.data.view==='partner'?1:3
    const existing=this.data.photos
    if(existing.length>=limit)return
    const files=await new Promise(resolve=>{
      if(wx.chooseMedia)wx.chooseMedia({count:limit-existing.length,mediaType:['image'],sourceType:['album','camera'],sizeType:['compressed'],success:r=>resolve(r.tempFiles.map(f=>({path:f.tempFilePath,size:f.size}))),fail:()=>resolve([])})
      else if(wx.chooseImage)wx.chooseImage({count:limit-existing.length,sizeType:['compressed'],success:r=>resolve(r.tempFiles.map(f=>({path:f.path,size:f.size}))),fail:()=>resolve([])})
      else resolve([])
    })
    const allowed=files.filter(f=>f.size<=1024*1024)
    if(allowed.length<files.length)wx.showToast({title:'图片需在 1 MB 以内',icon:'none'})
    if(!this.disposed)this.setData({photos:[...existing,...allowed.map(f=>f.path)]})
  },
  removePhoto(e){this.setData({photos:this.data.photos.filter((_,i)=>i!==Number(e.currentTarget.dataset.index))})},
  previewPhoto(e){wx.previewImage?.({current:this.data.photos[e.currentTarget.dataset.index],urls:this.data.photos})},
  async send(){
    const message=this.data.message.trim(),contact=this.data.contact.trim()
    const view=this.data.view
    let payload={kind:view,message,contact}
    if(view==='partner'){
      const plan=Object.fromEntries(Object.entries(this.data.plan).map(([k,v])=>[k,v.trim()]))
      const selected=channels.filter(item=>this.data.selectedChannels[item.id]).map(item=>item.id)
      if(!plan.name||!plan.wechat||!selected.length)throw new Error('请填写称呼、微信号并选择一个推广渠道')
      if(!this.data.adult||!this.data.terms)throw new Error('请先确认年龄并阅读资料使用说明')
      payload={kind:view,plan:{...plan,adult:true,terms:'deci-partner-1',channels:selected}}
    }else if(message.length<4)throw new Error('请至少填写 4 个字')
    this.setData({submitting:true})
    let receipt
    try{
      if(this.data.photos.length)payload.images=await Promise.all(this.data.photos.map(readImage))
      receipt=await api.post('/me/support',payload)
    }finally{if(!this.disposed)this.setData({submitting:false})}
    if(this.disposed)return
    this.setData({receipt,message:'',contact:'',photos:[],plan:{},selectedChannels:{},adult:false,terms:false})
    if(view==='feedback'){this.setData({tab:'history'});await this.reload()}
    else if(view==='partner')this.scrollForm()
  },
  async closeAccount(){
    if(!await confirm('提交注销申请？','这里只提交申请。运营核对后处理，不会立刻删除学习数据。','确认申请'))return
    this.setData({receipt:await api.post('/me/support',{kind:'close_account',confirmation:true})})
  },
  async activate(){this.setData({activating:true});try{await api.post('/me/trial');await this.reload()}finally{if(!this.disposed)this.setData({activating:false})}},
  weak(){wx.navigateTo({url:'/pages/course-review/course-review'})},
  async consolidate(){
    const hub=await api.get('/training/home')
    const last=hub.last_unit
    const book=last?.book_id||this.data.me?.book_id
    if(!book){this.freeWrong();return}
    const query={book,unit:last?.unit_id||this.data.me?.unit_id}
    wx.navigateTo({url:require('../../lib/training').url('training',query)})
  },
  freeWrong(){getApp().globalData.libraryTab=2;wx.switchTab({url:'/pages/library/library'})},
  weeklyStart(){wx.switchTab({url:'/pages/home/home'})},
  wxPolicy(){openPrivacyGuide()}
},['send','closeAccount','activate','consolidate','serviceTab','moreFeedback','choosePhotos'])


