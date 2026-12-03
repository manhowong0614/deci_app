const {register,api}=require('../../lib/screen')
const maps=require('../../lib/map')
const personal=require('../../lib/personal')

const common=[{id:'wrong',name:'错词本',art:'wrong'},{id:'saved',name:'生词本',art:'saved'},
  {id:'material',name:'我的教材',art:'book'},{id:'learned',name:'已学词',art:'book'},
  {id:'lottery',name:'每日抽奖',art:'coin'},
  {id:'wallet',name:'金币小铺',art:'coin'},
  {id:'notebook',name:'发现手册',art:'notebook'},{id:'station',name:'动物驿站',art:'home'}]
const more=[{id:'friends',name:'好友对战',art:'duel'},{id:'rank',name:'挑战战绩',art:'trophy'},{id:'invite',name:'邀请好友',art:'share'}]
const empty={learned:0,mastered:0,today:0,streak:0,achievements:0,saved:0,wrong:0}
register({
  data:{common,more,stats:empty,goal:10},
  async fetchView(){
    try{
      const [me,stats,shop,lottery]=await Promise.all([api.get('/me'),api.get('/me/overview'),api.get('/shop'),api.get('/lottery').catch(()=>null)])
      const prefs=personal.remember(me.preferences)
      const days=Math.max(0,Math.ceil((me.member_until-me.server_time)/86400))
      return {me,displayName:personal.displayName(me.nickname),stats,lottery,guest:false,days,member:days>0,used:me.trial_used,coins:me.balance,
        badge:shop.items.find(item=>item.equipped)?.title||'',
        growth:maps.growth(me.growth),goal:prefs.daily_goal,goalPercent:Math.min(100,Math.round((stats.today||0)/prefs.daily_goal*100)),
        goalReached:stats.today>=prefs.daily_goal,goalRemaining:Math.max(0,prefs.daily_goal-(stats.today||0)),avatar:personal.avatar(me.avatar)}
    }catch(e){
      if(e.code!=='LOGIN_REQUIRED')throw e
      return {guest:true,me:null,lottery:null,member:false,used:false,days:0,stats:empty,goal:10,goalPercent:0,goalReached:false,goalRemaining:10,coins:0,badge:'',
        growth:maps.growth({xp:0,level:1,rank_name:'栗栗旅人',to_next_level:100}),avatar:personal.avatar()}
    }
  },
  onShareAppMessage:personal.share,
  settings(){wx.navigateTo({url:'/pages/settings/settings'})},
  shop(){if(this.data.guest){this.openSignin();return}wx.navigateTo({url:'/pages/shop/shop'})},
  member(){if(this.data.guest){this.openSignin();return}personal.account('member')},
  async activate(){await api.post('/me/trial');await this.reload()},
  use(e){
    const id=e.currentTarget.dataset.id
    if(this.data.guest){this.openSignin();return}
    if(['wrong','saved','learned'].includes(id)){
      getApp().globalData.libraryTab={learned:0,saved:1,wrong:2}[id]
      wx.switchTab({url:'/pages/library/library'});return
    }
    if(id==='rank'){wx.navigateTo({url:'/pages/rank/rank'});return}
    if(id==='station'){wx.switchTab({url:'/pages/station/station'});return}
    if(id==='wallet'){this.shop();return}
    const pages={lottery:'/pages/lottery/lottery',friends:'/pages/friends/friends',notebook:'/pages/notebook/notebook',material:'/pages/settings/settings?view=material'}
    if(pages[id])wx.navigateTo({url:pages[id]})
    else if(['partner','feedback'].includes(id))personal.account(id)
  }
},['activate'])
