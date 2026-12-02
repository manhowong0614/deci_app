const {register,api}=require('../../lib/screen')
const {modes,modeName}=require('../../lib/modes')
const choices=[{id:'',name:'全部玩法'},...modes.filter(m=>m.id!=='flash'),{id:'book',name:'教材挑战'},{id:'review',name:'错词复习'}]
register({
  data:{period:0,filter:0,periods:['近七天','全部'],filters:choices.map(m=>m.name)},
  async fetchView(){
    const rows=await api.all('/leaderboard/personal',{period:this.data.period?'all':'7d',mode:choices[this.data.filter].id})
    return {rows:rows.map(r=>({...r,id:r.round_id,name:modeName(r.mode),rate:Math.round(100*r.correct/r.total),date:new Date(r.settled_at*1000).toLocaleDateString()}))}
  },
  periodTap(e){this.setData({period:Number(e.currentTarget.dataset.i)});return this.reload()},
  filter(e){this.setData({filter:Number(e.detail.value)});return this.reload()},
  receipt(e){wx.navigateTo({url:api.roundUrl({id:e.currentTarget.dataset.id})})},
  home(){wx.switchTab({url:'/pages/home/home'})}
},[])
