const studentNav=require('../../lib/student-nav')
const {register,api}=require('../../lib/screen')
const date=seconds=>new Date((seconds+28800)*1000).toISOString().slice(0,16).replace('T',' ')
function catalog(b,guardian){
  const items=[
    {id:'trend',icon:'calendar',title:'28 天趋势',free:'近 7 天概览',plus:'连续 4 周对比',
      note:'按北京时间划分四周。只打卡不计练习天数，跟读自评不计正确率。复测只看隔天到期的认词、拼词题。'},
    {id:'coach',icon:'friends',title:'亲子陪练卡',free:'基础陪练建议',plus:'一起翻卡回想',
      note:'家长读出中文，孩子试着说出英文，再翻卡对照教材释义。每组最多 5 个已练词，优先选错过的词。'},
    {id:'weak',icon:'wrong',title:'薄弱词专练',free:'错词本与复习',plus:'优先练易错词',
      note:'从教材练习和复习记录中选出最多 5 个错过的单词。先想意思再翻卡，拿不准的词可以再练一轮。'},
    {id:'report',icon:'books',title:'家长周报',free:'基础学习进度',plus:'作答与复测分析',
      note:'回顾本周的学习与薄弱环节。已绑定家长可查看孩子最近的复测明细和前一周的答题情况。',
      action:guardian?'查看孩子的复测记录':'打开家长周报',url:guardian?'family':'/pages/account/account?view=member'},
    {id:'practice',icon:'trophy',title:'教材游戏',free:'每日 '+b.practice[0]+' 次',plus:'每日 '+b.practice[1]+' 次',
      note:'每关每款游戏单独计次，开始计时才扣次。每天北京时间零点刷新。会员和普通学员的达标要求相同。',
      action:'去教材闯关',url:'/pages/course-games/course-games'},
    {id:'coins',icon:'coin',title:'双倍金币',free:'基础奖励',plus:'首通和签到翻倍',
      note:'教材关卡首次通关 '+b.checkpoint[0]+' → '+b.checkpoint[1]+' 金币，每日基础签到 '+b.checkin[0]+' → '+b.checkin[1]+' 金币。连续签到额外奖励不翻倍，排行榜不加分。'},
    {id:'frame',icon:'profile',title:'专属装扮',free:'常规头像框',plus:b.frame||'暂未上架',
      note:'有效期内可免费佩戴会员专属头像框，到期后自动隐藏。',action:'去看头像框',
      url:b.frame?'/pages/mall/detail?view=item&id=aurora':''}
  ]
  return items
}
const reset={card:null,showAnswer:false,completed:false,remaining:0,position:0,count:0}
const clear={owner:null,items:[],active:null,weeks:[],...reset}
register({
  data:{...clear},
  onLoad(q){
    this.focus=q.focus==='challenge'?'practice':q.focus||(q.child?'trend':'practice')
    this.child=q.child
  },
  async fetchView(){
    clearTimeout(this.expiry)
    const guardian=this.child!==undefined
    if(guardian&&!/^[1-9]\d{0,9}$/.test(this.child))throw new Error('请从家长版选择已绑定的孩子。')
    const version=this.sequence
    const response=await api.get('/me/privileges',guardian?{child:this.child}:{})
    if(version!==this.sequence||this.disposed)return
    if(response.guardian!==guardian||guardian&&Number(this.child)!==response.learner_id)
      throw new Error('学员信息已变化，请重新选择。')
    const {plus,member_until,server_time,benefits}=response
    const items=catalog(benefits,guardian)
    const active=items.find(p=>p.id===this.focus)||items[0]
    const weeks=(response.weeks||[]).map(w=>({...w,dates:w.start.slice(5)+' 至 '+w.end.slice(5),
      pct:Math.round(w.active/7*100)}))
    const cards=plus?response.cards||[]:[]
    this.cards=cards
    if(plus){
      const delay=Math.min(2147483647,Math.max(1000,(member_until-server_time)*1000))
      this.expiry=setTimeout(()=>{if(this.appearanceVisible&&!this.disposed){this.erase();this.reload()}},delay)
      this.expiry?.unref?.()
    }
    return {owner:response.nickname||'学员',id:response.learner_id,guardian,items,active,plus,weeks,
      until:member_until?date(member_until):'',...this.deck(active.id)}
  },
  erase(){
    clearTimeout(this.expiry)
    this.cards=[];this.queue=[];this.retry=[]
    this.hasView=false
    this.setData({...clear,loading:true})
  },
  onHide(){this.sequence++;this.erase()},
  onUnload(){clearTimeout(this.expiry)},
  deck(id){
    this.queue=id==='weak'?this.cards.filter(c=>c.weak):id==='coach'?this.cards:[]
    this.retry=[]
    return {...reset,card:this.queue[0]||null,count:this.queue.length}
  },
  select(e){
    const active=this.data.items.find(item=>item.id===e.currentTarget.dataset.id)
    if(!active||active===this.data.active)return
    this.focus=active.id
    this.setData({active,...this.deck(active.id)})
    wx.pageScrollTo({scrollTop:0,duration:this.data.motion==='quiet'?0:180})
  },
  reveal(){if(this.data.card)this.setData({showAnswer:true})},
  answer(e){
    if(!this.data.showAnswer||!this.data.card)return
    if(e.currentTarget.dataset.retry)this.retry.push(this.data.card)
    const position=this.data.position+1
    this.setData({card:this.queue[position]||null,showAnswer:false,position,
      completed:position===this.queue.length,remaining:this.retry.length})
  },
  again(){
    if(this.retry.length){
      this.queue=this.retry;this.retry=[]
      this.setData({...reset,card:this.queue[0],count:this.queue.length})
    }else this.setData(this.deck(this.data.active.id))
  },
  use(){
    const {guardian,id,active,plus}=this.data
    if(!plus||!active?.url||guardian&&active.url!=='family')return
    if(active.url==='family'){
      const pages=typeof getCurrentPages==='function'?getCurrentPages():[]
      const prior=pages[pages.length-2]
      if(prior?.route==='pages/family/family'&&prior.data.selected===id)return studentNav.leave(this)
      return wx.redirectTo({url:'/pages/family/family?tab=parent&child='+id})
    }
    studentNav.open(this,active.url)
  },
  openMembership(){
    if(this.data.guardian)return
    studentNav.membership(this)
  }
})
