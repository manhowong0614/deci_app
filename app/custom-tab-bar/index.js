const {themes,activeTheme,tabPresentation}=require('../lib/appearance')
const icons={home:'forest',library:'books',station:'friends',mall:'shop',profile:'profile'}
const items=[
  {id:'home',text:'学习',url:'/pages/home/home'},
  {id:'library',text:'词库',url:'/pages/library/library'},
  {id:'station',text:'伙伴',url:'/pages/station/station'},
  {id:'mall',text:'奖励',url:'/pages/mall/mall',shortcut:true},
  {id:'profile',text:'我的',url:'/pages/profile/profile',shortcut:true}
].map(item=>({...item,icon:icons[item.id]}))
Component({
  data:{items,selected:'home',overlayHidden:false,...tabPresentation(themes[0],false)},
  lifetimes:{attached(){
    const prefs=wx.getStorageSync('deci.ui.appearance')||{}
    const theme=activeTheme(prefs)
    const page=getCurrentPages().slice(-1)[0],route=page?.route
    this.syncAppearance(theme,prefs.light==='night',route)
    this.setOverlayHidden(!!(page?.data?.lobbyMode||page?.data?.authOpen||page?.data?.quickMaterialsOpen))
  }},
  methods:{
    setOverlayHidden(hidden){this.setData({overlayHidden:!!hidden})},
    syncAppearance(theme,night,route){
      const selected=items.find(item=>item.url==='/'+route)?.id||this.data.selected
      this.setData({...tabPresentation(theme,night),selected})
    },
    switchSurface(e){
      const {id}=e.currentTarget.dataset
      const item=items.find(t=>t.id===id)
      if(!item||id===this.data.selected||this.switching)return
      this.switching=true
      const open=item.shortcut?wx.navigateTo:wx.switchTab
      open({url:item.url,complete:()=>{this.switching=false}})
    }
  }
})
