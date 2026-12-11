const {register,api}=require('../../lib/screen')
register({
  async fetchView(){
    const plan=await api.get('/clinic/'+encodeURIComponent(this.query.id))
    return {items:plan.items,total:plan.items.length}
  },
  type(e){this.answers=this.answers||{};this.answers[e.currentTarget.dataset.id]=e.detail.value},
  async submit(){
    const answers=this.data.items.map(i=>({item_id:i.item_id,input:(this.answers?.[i.item_id]||'').trim()}))
    if(answers.some(a=>!a.input))throw new Error('请先完成每个词的拼写。')
    const report=await api.post('/clinic/'+encodeURIComponent(this.query.id)+'/attempts',{answers})
    this.setData({report})
  },
  rewardShop(e){const id=e.currentTarget.dataset.id;wx.navigateTo({url:'/pages/shop/shop'+(id?'?offer='+encodeURIComponent(id):'')})},
  back(){return this.studentBack()}
},["submit"])
