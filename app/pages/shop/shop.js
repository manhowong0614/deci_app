const {register,api,confirm}=require('../../lib/screen')
function dateOf(at){return at?new Date((at+28800)*1000).toISOString().slice(0,10):''}
function ledgerRows(entries){
  const goods={mint:'薄荷光环',sun_cap:'晴空棒球帽',bunny_ears:'粉芽兔耳',dawn:'晨曦手帐',sky:'晴空漫游',recall:'回想卡',spell_lens:'拼写提示卡',ball:'绒球（历史兑换）'}
  return entries.map(e=>({...e,label:goods[e.reason.slice(5)]&&e.reason.startsWith('shop/')?'商城兑换 · '+goods[e.reason.slice(5)]:e.reason.startsWith('checkin/')?'签到打卡':e.reason.startsWith('plus/training:')?'PLUS 学习金币加成':e.label||(e.reason.startsWith('lottery:')?'每日抽奖 · '+e.reason.slice(8):e.reason),date:dateOf(e.at)}))
}
function purchases(entries){
  return entries.filter(e=>e.amount<0&&e.reason.startsWith('clinic/')).map(e=>({id:e.reason.slice(7),date:dateOf(e.at)}))
}
register({
  data:{exchanging:'',reading:false,collectibles:[],goods:[],entries:[]},
  onLoad(q){if(q.view==='ledger')this.setData({ledgerOnly:true})},
  async fetchView(){
    if(this.data.ledgerOnly){const w=await api.get('/wallet');return {balance:w.balance,entries:ledgerRows(w.entries),plans:purchases(w.entries),cursor:w.next_cursor}}
    const [wallet,shop,clinic]=await Promise.all([api.get('/wallet'),api.get('/shop'),api.get('/clinic/preview')])
    const offer=clinic.offer
    return {balance:wallet.balance,entries:ledgerRows(wallet.entries),plans:purchases(wallet.entries),cursor:wallet.next_cursor,goods:shop.items.map(g=>({...g,missing:Math.max(0,g.price-wallet.balance)})),summary:wallet.summary||null,collectibles:(shop.exchange||[]).map(item=>({...item,room:item.slot==='treehouse',missing:Math.max(0,item.price-wallet.balance)})),
      refreshDay:shop.refresh_day||'',suggested:shop.suggested||null,focused:this.query.offer||'',
      plan:offer,planWords:offer?.words.join('、')||'',planOwned:!!offer?.owned,planMissing:offer?Math.max(0,offer.price-wallet.balance):0}
  },
  async more(){
    const wallet=await api.get('/wallet',{cursor:this.data.cursor})
    const entries=[...this.data.entries,...ledgerRows(wallet.entries)]
    this.setData({balance:wallet.balance,entries,plans:purchases(entries),cursor:wallet.next_cursor})
  },
  async item(e){
    const g=this.data.goods[e.currentTarget.dataset.i]
    if(!g||this.data.refreshing||!g.owned&&g.missing)return
    const path='/shop/'+encodeURIComponent(g.id)
    if(!g.owned){
      if(!await confirm('兑换'+g.title,'使用 '+g.price+' 金币解锁这个故事？','兑换'))return
      try{await api.post(path+'/redeem')}finally{await this.reload()}
    }
    const story=await api.get(path+'/story')
    this.setData({reading:true,story:{...g,...story},feedback:''})
  },
  async answer(e){
    const s=this.data.story
    const res=await api.post('/shop/'+encodeURIComponent(s.id)+'/answer',{choice_id:s.choices[e.currentTarget.dataset.i].id})
    this.setData({feedback:res.feedback})
  },
  close(){this.setData({reading:false});return this.reload()},
  async getPlan(){
    const plan=this.data.plan
    if(!plan||this.data.refreshing||!plan.owned&&this.data.planMissing)return
    if(!plan.owned){
      if(!await confirm('兑换错词处方？',plan.words.join('、')+' · '+plan.price+' 金币','兑换'))return
      try{await api.post('/clinic/'+plan.plan_id+'/redeem')}finally{await this.reload()}
    }
    wx.navigateTo({url:'/pages/clinic/clinic?id='+encodeURIComponent(plan.plan_id)})
  },
  openPlan(e){wx.navigateTo({url:'/pages/clinic/clinic?id='+encodeURIComponent(e.currentTarget.dataset.id)})},
  async collect(e){
    const item=this.data.collectibles.find(x=>x.id===e.currentTarget.dataset.id)
    if(!item||this.data.refreshing||!item.owned&&item.missing)return
    const action=item.equipped?'unequip':item.owned?'equip':'redeem'
    if(action==='redeem'&&!await confirm('兑换'+item.title+'？','本次使用 '+item.price+' 金币。已收藏物品不会过期。','兑换'))return
    this.setData({exchanging:item.id})
    try{
      await api.post('/shop/exchange/'+encodeURIComponent(item.id),action==='redeem'?{action,price:item.price}:{action})
      wx.showToast({title:action==='redeem'?'已收藏，可立即'+(item.room?'装饰':'佩戴'):action==='unequip'?'已取下':item.room?'树屋已装饰':'徽记已佩戴',icon:'none'})
    }finally{await this.reload();if(!this.disposed)this.setData({exchanging:''})}
  },
  showCollection(e){
    if(e.currentTarget.dataset.room==='true')wx.navigateTo({url:'/pages/station/station'})
    else wx.navigateTo({url:'/pages/profile/profile'})
  },
  suggestedOffer(){const id=this.data.suggested?.id;if(!id)return;this.setData({focused:id});wx.pageScrollTo?.({selector:'#offer-'+id,duration:this.data.motion==='quiet'?0:250})},
  viewLedger(){wx.pageScrollTo?.({selector:'#coin-ledger',duration:this.data.motion==='quiet'?0:250})},
  ledger(){if(!this.data.exchanging)wx.navigateTo({url:'/pages/shop/shop?view=ledger'})},
  earn(){wx.navigateTo({url:require('../../lib/course-books').gamesPage})},
  lottery(){wx.navigateTo({url:'/pages/lottery/lottery'})},
  review(){getApp().globalData.libraryTab=2;wx.switchTab({url:'/pages/library/library'})}
},["more", "getPlan", "item", "answer", "collect"])
