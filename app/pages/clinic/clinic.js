const {register,api}=require('../../lib/screen')
const {cancelCheck,queueCheck}=require('../../lib/answer-completion')
register({
  onHide(){cancelCheck(this)},
  onUnload(){cancelCheck(this)},
  async fetchView(){
    if(!this.query.id)return {items:[],total:0}
    const plan=await api.get('/clinic/'+encodeURIComponent(this.query.id))
    return {items:plan.items,total:plan.items.length}
  },
  review(){wx.navigateTo({url:'/pages/spaced-review/spaced-review'})},
  type(e){
    if(this.working||this.data.report)return
    this.answers=this.answers||{}
    const id=e.currentTarget.dataset.id,value=e.detail.value
    if(this.answers[id]===value)return
    this.answers[id]=value
    this.setData({checkError:''})
    cancelCheck(this)
    if(this.data.items.every(item=>this.answers[item.item_id]?.trim().length===item.answer_length)){
      queueCheck(this,()=>this.submit())
    }
  },
  finishInput(){
    if(this.data.items.every(item=>this.answers?.[item.item_id]?.trim()))queueCheck(this,()=>this.submit())
  },
  async submit(){
    cancelCheck(this)
    if(this.data.report||this.disposed)return
    const answers=this.data.items.map(i=>({item_id:i.item_id,input:(this.answers?.[i.item_id]||'').trim()}))
    if(answers.some(a=>!a.input))return
    this.setData({checking:true,checkError:''})
    try{
      const report=await api.post('/clinic/'+encodeURIComponent(this.query.id)+'/attempts',{answers})
      if(!this.disposed)this.setData({report})
    }catch(error){if(!this.disposed)this.setData({checkError:error.message})}
    finally{if(!this.disposed)this.setData({checking:false})}
  },
  rewardShop(e){const id=e.currentTarget.dataset.id;wx.navigateTo({url:'/pages/shop/shop'+(id?'?offer='+encodeURIComponent(id):'')})},
  back(){return this.studentBack()}
},["submit"])
