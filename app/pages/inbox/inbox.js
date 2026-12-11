const {register,api}=require('../../lib/screen')
const dates=rows=>rows.map(row=>({...row,date:new Date((row.at+28800)*1000).toISOString().slice(0,16).replace('T',' ')}))
register({
  data:{items:[],unread:0,next_cursor:null,openId:''},
  async fetchView(){const page=await api.get('/inbox');return {...page,items:dates(page.items)}},
  async read(e){
    const id=e.currentTarget.dataset.id
    const row=this.data.items.find(item=>item.id===id)
    if(!row)return
    if(row.unread){
      const result=await api.post('/inbox/read',{id})
      this.setData({unread:result.unread,items:this.data.items.map(item=>item.id===id?{...item,unread:false}:item)})
    }
    this.setData({openId:this.data.openId===id?'':id})
  },
  async readAll(){await api.post('/inbox/read',{all:true});this.setData({unread:0,items:this.data.items.map(item=>({...item,unread:false}))})},
  async more(){
    const page=await api.get('/inbox',{cursor:this.data.next_cursor})
    const keys=new Set(this.data.items.map(item=>item.id))
    this.setData({items:[...this.data.items,...dates(page.items.filter(item=>!keys.has(item.id)))],next_cursor:page.next_cursor,unread:page.unread})
  },
  follow(e){
    const target=e.currentTarget.dataset.target
    if(target==='saved'||target==='wrong'){
      getApp().globalData.libraryTab=target==='saved'?1:2;wx.switchTab({url:'/pages/library/library'});return
    }
    const board=/^daily_board:(\d{4}-\d{2}-\d{2}):([1-9])$/.exec(target)
    const url=board?'/pages/daily/daily?view=board&day='+board[1]+'&grade='+board[2]:
      {daily:'/pages/daily/daily',training_wrong:'/pages/training/training?view=reviews',textbook:'/pages/settings/settings?view=material',
        'support:feedback':'/pages/account/account?view=feedback&tab=history','support:partner':'/pages/account/account?view=partner'}[target]
    if(url)wx.navigateTo({url})
  }
},['read','readAll','more'])
