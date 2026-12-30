const studentNav=require('../../lib/student-nav')
const {register,api}=require('../../lib/screen')
const maps=require('../../lib/map')
const personal=require('../../lib/personal')
const courseBooks=require('../../lib/course-books')

const common=[
  {id:'wrong',name:'错词本',art:'wrong'},{id:'saved',name:'收藏词',art:'books'},
  {id:'spaced',name:'复习计划',art:'calendar'},{id:'garden',name:'小得农场',art:'forest'},
  {id:'notebook',name:'发现手册',art:'search'},{id:'rank',name:'学习记录',art:'review'}
]
const more=[
  {id:'friends',name:'同桌 PK',art:'friends'},{id:'invite',name:'邀请伙伴',art:'gift'},
  {id:'partner',name:'合作人计划',art:'coin'},{id:'feedback',name:'意见反馈',art:'hint'}
]
const empty={learned:0,mastered:0,today:0,streak:0,achievements:0,saved:0,wrong:0}
register({
  data:{common,more,stats:empty,goal:10},
  async fetchView(){
    try{
      const [me,stats,shop,inbox,courseBook]=await Promise.all([api.get('/me'),api.get('/me/overview'),api.get('/shop'),
        api.get('/inbox',{summary:1}).catch(()=>null),courseBooks.current().catch(()=>null)])
      const prefs=personal.remember(me.preferences)
      const days=Math.max(0,Math.ceil((me.member_until-me.server_time)/86400))
      return {me,courseBook,avatarArt:me.avatar_url?api.resource(me.avatar_url):'',displayName:personal.displayName(me.nickname),stats,guest:false,days,member:days>0,used:me.trial_used,coins:me.balance,looks:me.shop_looks||{},unread:inbox?.unread||0,
        badge:shop.items.find(item=>item.equipped)?.title||'',
        growth:maps.growth(me.growth),goal:prefs.daily_goal,goalPercent:Math.min(100,Math.round((stats.today||0)/prefs.daily_goal*100)),
        goalReached:stats.today>=prefs.daily_goal,goalRemaining:Math.max(0,prefs.daily_goal-(stats.today||0)),avatar:personal.avatar(me.avatar)}
    }catch(e){
      if(e.code!=='LOGIN_REQUIRED')throw e
      return {guest:true,me:null,avatarArt:'',courseBook:null,member:false,used:false,days:0,stats:empty,goal:10,goalPercent:0,goalReached:false,goalRemaining:10,coins:0,badge:'',looks:{},unread:0,
        growth:maps.growth({xp:0,level:1,rank_name:'小得旅人',to_next_level:100}),avatar:personal.avatar()}
    }
  },
  ...require('../../lib/invitation').methods,
  settings(){studentNav.open(this,'/pages/settings/settings')},
  material(){wx.navigateTo({url:courseBooks.pickerPage})},
  inbox(){if(this.data.guest){this.openSignin();return}wx.navigateTo({url:'/pages/inbox/inbox'})},
  shop(){if(this.data.guest){this.openSignin();return}studentNav.open(this,'/pages/mall/mall')},
  avatarShop(){if(this.data.guest){this.openSignin();return}studentNav.open(this,'/pages/mall/mall?category=frame')},
  avatarFallback(){this.setData({avatarArt:''})},
  membership(){studentNav.membership(this,'profile')},
  switchVersion(){require('../../lib/versions').open()},
  privileges(){studentNav.open(this,'/pages/mall/privileges')},
  family(e){wx.navigateTo({url:'/pages/family/family?tab='+e.currentTarget.dataset.tab})},
  member(){if(this.data.guest){this.openSignin();return}personal.account('member')},
  async activate(){await api.post('/me/trial');await this.reload()},
  use(e){
    const id=e.currentTarget.dataset.id
    if(this.data.guest){this.openSignin();return}
    if(['wrong','saved','learned'].includes(id)){
      getApp().globalData.libraryTab={learned:0,saved:1,wrong:2}[id]
      wx.switchTab({url:'/pages/library/library'});return
    }
    if(id==='invite'){this.inviteFriends();return}
    if(id==='rank'){wx.navigateTo({url:'/pages/rank/rank'});return}
    if(id==='station'){wx.navigateTo({url:'/pages/station/station'});return}
    if(id==='wallet'){this.shop();return}
    const pages={spaced:'/pages/spaced-review/spaced-review',lottery:'/pages/lottery/lottery',friends:'/pages/desk-pk/desk-pk',notebook:'/pages/notebook/notebook',garden:'/pages/garden/garden'}
    if(pages[id])wx.navigateTo({url:pages[id]})
    else if(['partner','feedback'].includes(id))personal.account(id)
  }
},['activate'])
