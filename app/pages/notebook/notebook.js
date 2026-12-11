const {register,api}=require('../../lib/screen')
register({
  async fetchView(){
    const notes=await api.get('/notebook')
    return {items:notes.items.map(n=>({...n,due:new Date(n.due_at*1000).toLocaleDateString()}))}
  },
  learn(){wx.switchTab({url:'/pages/home/home'})},
  async submit(e){
    const {chapter,id}=e.currentTarget.dataset
    const result=await api.post('/notebook/'+encodeURIComponent(chapter)+'/transfer',{choice_id:id})
    this.setData({feedback:result.feedback});await this.reload()
  }
},["submit"])
