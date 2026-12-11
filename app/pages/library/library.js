const {register,api}=require('../../lib/screen')
const filters=['seen','saved','wrong']
register({
  data:{bookmarkFeedback:null,tabs:['已学单词','收藏单词','错词本'],tab:0,query:''},
  async fetchView(){
    const requested=getApp().globalData.libraryTab
    if(Number.isInteger(requested)){this.setData({tab:requested,query:''});delete getApp().globalData.libraryTab}
    const [lists,trainingReview,spaced]=await Promise.all([
      Promise.all(filters.map(filter=>api.all('/words',{filter}))),
      api.get('/training/reviews').catch(()=>null),
      api.get('/spaced-review').catch(()=>null)
    ])
    this.groups=lists
    const group=lists[this.data.tab]
    return {trainingReview,spaced,counts:lists.map(rows=>rows.length),size:group.length,rows:this.filterRows(group,this.data.query)}
  },
  filterRows(rows,q){const term=q.trim().toLowerCase();return rows.filter(w=>(w.en+' '+w.zh).toLowerCase().includes(term))},
  tabTap(e){const tab=Number(e.currentTarget.dataset.i),rows=this.groups[tab];this.setData({tab,rows,size:rows.length,query:''})},
  search(e){const query=e.detail.value;this.setData({query,rows:this.filterRows(this.groups[this.data.tab],query)})},
  clearSearch(){this.search({detail:{value:''}})},
  onUnload(){clearTimeout(this.bookmarkTimer)},
  viewLearned(){this.tabTap({currentTarget:{dataset:{i:0}}})},
  async save(e){
    const w=this.data.rows[e.currentTarget.dataset.i]
    await api.put('/words/'+encodeURIComponent(w.sense_id)+'/bookmark',{saved:!w.saved})
    await this.reload()
    if(this.disposed)return
    clearTimeout(this.bookmarkTimer)
    this.setData({bookmarkFeedback:{id:w.sense_id,text:w.saved?'已取消收藏':'收藏好啦，在“收藏单词”里就能找到'}})
    this.bookmarkTimer=setTimeout(()=>{if(!this.disposed)this.setData({bookmarkFeedback:null})},2200)
  },
  train(){wx.navigateTo({url:api.roundUrl(this.data.tab===2?{source:'wrong',mode:'review'}:{source:'saved',mode:'flash'})})},
  textbookReview(){wx.navigateTo({url:'/pages/training/training?view=reviews'})},
  spacedReview(){wx.navigateTo({url:'/pages/spaced-review/spaced-review'})},
  dictionary(){wx.navigateTo({url:'/pages/dictionary/dictionary?view=words'})},
  home(){wx.switchTab({url:'/pages/home/home'})}
},["save"])

