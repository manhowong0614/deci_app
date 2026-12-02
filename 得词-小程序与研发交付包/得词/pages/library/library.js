const {register,api}=require('../../lib/screen')
const filters=['seen','saved','wrong']
register({
  data:{tabs:['学过的词','我的收藏','错题本'],tab:0,query:''},
  async fetchView(){
    const lists=await Promise.all(filters.map(filter=>api.all('/words',{filter})))
    this.groups=lists
    const group=lists[this.data.tab]
    return {counts:lists.map(rows=>rows.length),size:group.length,rows:this.filterRows(group,this.data.query)}
  },
  filterRows(rows,q){const term=q.trim().toLowerCase();return rows.filter(w=>(w.en+' '+w.zh).toLowerCase().includes(term))},
  tabTap(e){const tab=Number(e.currentTarget.dataset.i),rows=this.groups[tab];this.setData({tab,rows,size:rows.length,query:''})},
  search(e){const query=e.detail.value;this.setData({query,rows:this.filterRows(this.groups[this.data.tab],query)})},
  clearSearch(){this.search({detail:{value:''}})},
  async save(e){
    const w=this.data.rows[e.currentTarget.dataset.i]
    await api.put('/words/'+encodeURIComponent(w.sense_id)+'/bookmark',{saved:!w.saved})
    await this.reload()
  },
  train(){wx.navigateTo({url:api.roundUrl(this.data.tab===2?{source:'wrong',mode:'review'}:{source:'saved',mode:'flash'})})},
  dictionary(){wx.navigateTo({url:'/pages/dictionary/dictionary'})},
  home(){wx.switchTab({url:'/pages/home/home'})}
},["save"])
