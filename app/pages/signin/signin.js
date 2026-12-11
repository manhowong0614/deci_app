// Compatibility for old login links: use the home page's in-place login sheet.
require('../../lib/appearance').register({
  data:{pageError:''},
  onLoad(){getApp().globalData.authRequested=true;wx.switchTab({url:'/pages/home/home'})},
  onShow(){}
})
