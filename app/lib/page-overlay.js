// Custom tab bars render in their own component layer in WeChat.
function sync(page){
  const hidden=!!(page.data?.lobbyMode||page.data?.authOpen||page.data?.quickMaterialsOpen)
  page.getTabBar?.()?.setOverlayHidden?.(hidden)
}
module.exports={sync}
