const {register,api}=require('../../lib/screen')
const maps=require('../../lib/map')
const appearance=require('../../lib/appearance')
register({
  async fetchView(){
    const [me,books,seen,wrong,rounds,shop,market]=await Promise.all([api.get('/me'),api.get('/books'),api.all('/words',{filter:'seen'}),api.all('/words',{filter:'wrong'}),api.all('/leaderboard/personal',{period:'all'}),api.get('/shop'),api.get('/shop/goods')])
    const book=books.items.find(b=>b.id===me.book_id)
    const remaining=me.member_until-me.server_time
    const member=remaining>0
    const report=member?await api.get('/me/report'):null
    return {looks:market.looks,me,member,days:Math.max(0,Math.ceil(remaining/86400)),used:me.trial_used,coins:me.balance,
      badge:shop.items.find(item=>item.equipped)?.title||'',
      identity:me.source_book?me.source_book.category_name:me.stage?maps.stageNames[maps.stages.indexOf(me.stage)]+'生':'待选择',bookName:me.source_book?.title_zh||(book?book.edition+' · '+book.volume:'去设置'),
      growth:maps.growth(me.growth),learned:seen.length,wrong:wrong.length,rounds:rounds.length,recent:report?.rounds??null,weak:!!report?.weak_count,
      rate:report?.total?Math.round(100*report.correct/report.total)+'%':'—'}
  },
  async setLight(e){await appearance.setPreference(this,'light',e.currentTarget.dataset.value)},
  operations(){wx.navigateTo({url:'/pages/operations/operations'})},
  appearance(){wx.navigateTo({url:'/pages/settings/settings?view=appearance'})},
  settings(){wx.navigateTo({url:'/pages/settings/settings'})},
  shop(){wx.navigateTo({url:'/pages/shop/shop'})},
  library(){wx.switchTab({url:'/pages/library/library'})},
  notebook(){wx.navigateTo({url:'/pages/notebook/notebook'})},
  async activate(){await api.post('/me/trial');await this.reload()},
  weak(){wx.navigateTo({url:api.roundUrl({source:'weak',mode:'review'})})}
},["activate", "setLight"])
