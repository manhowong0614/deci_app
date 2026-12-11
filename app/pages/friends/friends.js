const {register,api}=require('../../lib/screen')
const root='/friends/duels'
const valid=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v)
register({
  data:{duel:null,invite:null},
  onLoad(q){this.invite=valid(q.id)?q.id:null},
  async fetchView(){
    if(this.invite){
      try{return {duel:await api.get(root+'/'+this.invite),invite:this.invite}}
      catch(e){if(e.code!=='NOT_FOUND')throw e;return {duel:null,invite:this.invite}}
    }
    const result=await api.get(root)
    return {duel:result.duel,invite:null}
  },
  async create(){
    const duel=await api.post(root)
    this.invite=null
    this.setData({duel,invite:null})
  },
  async accept(){
    this.setData({duel:await api.post(root+'/'+this.invite+'/join')})
  },
  async answer(e){
    const round=this.data.duel
    if(!round?.current)return
    this.setData({duel:await api.post(root+'/'+round.id+'/answers',{
      question_id:round.current.id,choice_id:e.currentTarget.dataset.id})})
  },
  material(){wx.navigateTo({url:'/pages/settings/settings?view=material'})},
  onShareAppMessage(){
    const round=this.data.duel
    return round?{title:'来得词 · 闯词关，和我一起挑战 5 词',path:'/pages/friends/friends?id='+round.id}:
      {title:'得词 · 闯词关 · 和我一起学单词',path:'/pages/home/home'}
  }
},['create','accept','answer'])

