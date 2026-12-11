const {register,api}=require('../../lib/screen')
function shown(garden,now=garden.at){
  return garden.plots.map(plot=>{
    const seconds=plot.ready_at?Math.max(0,plot.ready_at-now):0
    return {...plot,seconds,status:plot.status==='growing'&&!seconds?'ready':plot.status}
  })
}
register({
  data:{garden:null,plots:[],tab:'field',question:null,feedback:''},
  patch(garden){
    this.clock=Date.now()-garden.at*1000
    return {garden,plots:shown(garden),calendar:garden.calendar.map(item=>({...item,label:item.day.slice(5).replace('-','/')})),
      nextReward:garden.milestones.find(item=>!item.unlocked),decoration:garden.milestones.filter(item=>item.unlocked).pop()}
  },
  async fetchView(){return this.patch(await api.get('/garden'))},
  onShow(){
    clearInterval(this.timer)
    this.timer=setInterval(()=>{
      if(this.data.garden&&this.data.plots.some(item=>item.status==='growing'))this.setData({plots:shown(this.data.garden,Math.floor((Date.now()-this.clock)/1000))})
    },1000)
    this.timer.unref?.()
  },
  onHide(){clearInterval(this.timer)},onUnload(){clearInterval(this.timer)},
  tabTo(e){this.setData({tab:e.currentTarget.dataset.tab,question:null,feedback:''})},
  companion(){wx.switchTab({url:'/pages/station/station'})},
  learn(){getApp().globalData.returnToGarden=true;wx.switchTab({url:'/pages/home/home'})},
  material(){wx.navigateTo({url:'/pages/settings/settings?view=material'})},
  first(){const plot=this.data.plots.find(item=>item.status==='empty');if(plot)return this.act({currentTarget:{dataset:{index:plot.index}}})},
  async act(e){
    const plot=this.data.plots.find(item=>item.index===Number(e.currentTarget.dataset.index))
    if(!plot||plot.status==='locked')return
    this.setData({feedback:''})
    if(plot.status==='empty'){
      const result=await api.post('/garden/plant',{plot:plot.index})
      this.setData({...this.patch(result),feedback:'种下了！答对可以浇水，成熟后就能收获。'})
      return
    }
    const action=plot.status==='ready'?'harvest':'water'
    if(action==='water'&&(plot.watered||!this.data.garden.water_left)){
      this.setData({feedback:'今天已照料，等词苗成熟后再来收获。'});return
    }
    this.setData({question:{...plot,action}})
  },
  closeQuiz(){this.setData({question:null,feedback:''})},
  async answer(e){
    const question=this.data.question
    if(!question)return
    const result=await api.post('/garden/care',{plot:question.index,plant_id:question.id,action:question.action,choice:e.currentTarget.dataset.id})
    this.setData({...this.patch(result.garden),question:result.correct?null:question,
      feedback:result.correct?(result.harvested?'收获 1 枚词果！':'浇水成功，成熟时间减少 10 秒。')+' '+result.word.en+' · '+result.word.zh:'还差一点。选错不扣种子，不扣浇水次数，可以再试。'})
  }
},['act','answer'])
