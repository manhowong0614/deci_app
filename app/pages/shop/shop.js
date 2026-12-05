const {register,api,confirm}=require('../../lib/screen')
function ledgerRow(entry){
  const reason=entry.reason
  const names={mint:'薄荷光环',dawn:'晨曦手帐',recall:'回想卡',ball:'翠鸟绒球'}
  const label=reason.startsWith('shop/')?'兑换'+(names[reason.slice(5)]||'商品'):
    reason.startsWith('plus/training:')?'PLUS 学习加成':reason.startsWith('training:')?'教材挑战':
    reason.startsWith('checkin/')?'每日打卡':reason.startsWith('story/')?'故事兑换':
    reason.startsWith('clinic/')?'错词处方':reason==='challenge'?'挑战奖励':reason
  return {...entry,label}
}
function purchases(entries){
  return entries.filter(e=>e.amount<0&&e.reason.startsWith('clinic/')).map(e=>({id:e.reason.slice(7),date:new Date(e.at*1000).toLocaleDateString()}))
}
register({
  data:{category:'frame',tabs:[{id:'frame',name:'头像装扮'},{id:'theme',name:'手帐主题'},{id:'tool',name:'学习道具'},{id:'toy',name:'伙伴玩具'}]},
  pickCategory(e){this.setData({category:e.currentTarget.dataset.id})},
  togglePlus(){this.setData({showPlus:!this.data.showPlus})},
  async activatePlus(){if(await confirm('开启 PLUS 体验','有效期 7 天，每个账号可体验一次。','领取体验')){await api.post('/me/trial');await this.reload()}},
  async gift(){await api.post('/shop/plus/toy');await this.reload()},
  async buyGood(e){
    const g=this.data.market.items.find(x=>x.id===e.currentTarget.dataset.id)
    if(!await confirm('兑换'+g.title,g.price+' 金币兑换 '+g.quantity+' 件，当前余额 '+this.data.balance+'。','确认兑换'))return
    await api.post('/shop/goods/'+g.id+'/buy')
    await this.reload()
  },
  async useGood(e){
    const id=e.currentTarget.dataset.id
    const result=await api.post('/shop/goods/'+id+'/use')
    if(result.card){await confirm('回想这个词',result.card.en,'看释义').then(show=>{if(show)wx.showModal({title:result.card.en,content:result.card.zh,showCancel:false})})}
    if(id==='ball')this.setData({playing:true})
    await this.reload()
    if(id==='ball'){clearTimeout(this.toyTimer);this.toyTimer=setTimeout(()=>{if(!this.disposed)this.setData({playing:false})},2200)}
  },
  onUnload(){clearTimeout(this.toyTimer)},
  async fetchView(){
    const [wallet,shop,clinic,market]=await Promise.all([api.get('/wallet'),api.get('/shop'),api.get('/clinic/preview'),api.get('/shop/goods')])
    const offer=clinic.offer
    return {market,expires:market.member_until?new Date(market.member_until*1000).toLocaleDateString():'',balance:market.balance,entries:wallet.entries.map(ledgerRow),plans:purchases(wallet.entries),cursor:wallet.next_cursor,goods:shop.items,
      plan:offer,planWords:offer?.words.join('、')||'',planOwned:!!offer?.owned}
  },
  async more(){
    const wallet=await api.get('/wallet',{cursor:this.data.cursor})
    const entries=[...this.data.entries,...wallet.entries.map(ledgerRow)]
    this.setData({balance:wallet.balance,entries,plans:purchases(entries),cursor:wallet.next_cursor})
  },
  async item(e){
    const g=this.data.goods[e.currentTarget.dataset.i],path='/shop/'+encodeURIComponent(g.id)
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
    if(!plan.owned){
      if(!await confirm('兑换错词处方？',plan.words.join('、')+' · '+plan.price+' 金币','兑换'))return
      try{await api.post('/clinic/'+plan.plan_id+'/redeem')}finally{await this.reload()}
    }
    wx.navigateTo({url:'/pages/clinic/clinic?id='+encodeURIComponent(plan.plan_id)})
  },
  openPlan(e){wx.navigateTo({url:'/pages/clinic/clinic?id='+encodeURIComponent(e.currentTarget.dataset.id)})},
  review(){wx.navigateTo({url:api.roundUrl({source:'wrong',mode:'review'})})}
},["buyGood","useGood","activatePlus","gift","more", "getPlan", "item", "answer"])
