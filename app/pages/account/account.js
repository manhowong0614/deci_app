const {register,api,confirm}=require('../../lib/screen')
const {weeklyView}=require('../../lib/weekly-report')
const {displayName}=require('../../lib/personal')
const copy={
  feedback:{title:'意见反馈',intro:'遇到了问题，或者有更好的想法？欢迎告诉我们。',label:'问题或建议',form:true},
  partner:{title:'合伙人计划',intro:'适合想一起开发教材资源、推广课程或开展学校合作的伙伴。提交后等待运营联系。',label:'合作方向与想法',form:true},
  author:{title:'联系作者 / 合作',intro:'可提交教材定制、内容合作和使用问题。',label:'想联系的事项',form:true},
  close_account:{title:'注销账号',intro:'这里提交注销申请，不会立即删除账号。运营核对后处理，期间仍可登录。'},
  terms:{title:'栗栗闯词关用户协议',paragraphs:[
    '栗栗闯词关提供单词教材、练习和学习记录。无需登录即可预览部分内容，使用个人档案、学习同步和排行榜前请登录。',
    '请妥善保管你的微信账号。好友对战仅用于学习，邀请链接应分享给你想邀请的人。',
    '未成年人可以在家长或监护人指导下使用。对服务有问题，可在「我的 → 意见反馈」或在线客服中联系。']},
  privacy:{title:'栗栗闯词关隐私政策',paragraphs:[
    '微信登录用于识别你的栗栗闯词关账号。昵称、头像和学习数据用于展示个人资料、同步进度及提供相应功能。',
    '麦克风仅在录音练习时按需请求。提醒需要你单独授权微信订阅。提交反馈时，请勿填写身份证件、密码或其他无关个人信息。',
    '你可以在设置中修改资料、退出登录或提交注销申请。微信小程序后台发布的隐私保护指引可通过下方按钮查看。']},
  member:{title:'家长周报',intro:'看见每一小步的进步，一起安排下一次轻松的练习。'}
}
register({
  data:{message:'',contact:'',report:null,remaining:0,used:false},
  onLoad(q){
    const view=Object.prototype.hasOwnProperty.call(copy,q.view)?q.view:'feedback'
    const display=copy[view]
    this.setData({view,...display})
    wx.setNavigationBarTitle?.({title:display.title})
  },
  async fetchView(){
    if(this.data.view==='close_account'||this.data.form){
      return api.get('/me/support',{kind:this.data.view})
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
    return {me,remaining:0,used:me.trial_used,report:null,selectedDay:null}
  },
  onHide(){if(this.data.view==='member'){this.reportHidden=true;clearTimeout(this.reportExpiry);this.setData({report:null,selectedDay:null});this.hasView=false}},
  onUnload(){clearTimeout(this.reportExpiry)},
  selectDay(e){const day=this.data.report?.days.find(item=>item.day===e.currentTarget.dataset.day);if(day)this.setData({selectedDay:day})},
  input(e){this.setData({[e.currentTarget.dataset.key]:e.detail.value})},
  async send(){
    const message=this.data.message.trim(),contact=this.data.contact.trim()
    if(message.length<4)throw new Error('请至少填写 4 个字')
    if(this.data.view==='partner'&&!contact)throw new Error('请留下便于联系的方式')
    const receipt=await api.post('/me/support',{kind:this.data.view,message,contact})
    this.setData({receipt,message:'',contact:''})
  },
  async closeAccount(){
    if(!await confirm('提交注销申请？','这里只提交申请。运营核对后处理，不会立刻删除学习数据。','确认申请'))return
    this.setData({receipt:await api.post('/me/support',{kind:'close_account',confirmation:true})})
  },
  async activate(){this.setData({activating:true});try{await api.post('/me/trial');await this.reload()}finally{if(!this.disposed)this.setData({activating:false})}},
  weak(){wx.navigateTo({url:'/pages/training/training?view=reviews'})},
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
  wxPolicy(){
    if(!wx.openPrivacyContract){wx.showToast({title:'当前微信版本不支持此入口',icon:'none'});return}
    wx.openPrivacyContract({fail:()=>wx.showToast({title:'暂未发布微信隐私保护指引',icon:'none'})})
  }
},['send','closeAccount','activate','consolidate'])


