const {register,api,confirm}=require('../../lib/screen')
function purchases(entries){
  return entries.filter(e=>e.amount<0&&e.reason.startsWith('clinic/')).map(e=>({id:e.reason.slice(7),date:new Date(e.at*1000).toLocaleDateString()}))
}
register({
  async fetchView(){
    const [wallet,shop,clinic]=await Promise.all([api.get('/wallet'),api.get('/shop'),api.get('/clinic/preview')])
    const offer=clinic.offer
    return {balance:wallet.balance,entries:wallet.entries,plans:purchases(wallet.entries),cursor:wallet.next_cursor,goods:shop.items,
      plan:offer,planWords:offer?.words.join('、')||'',planOwned:!!offer?.owned}
  },
  async more(){
    const wallet=await api.get('/wallet',{cursor:this.data.cursor})
    const entries=[...this.data.entries,...wallet.entries]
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
},["more", "getPlan", "item", "answer"])
