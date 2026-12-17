// Custom tab bars render in their own component layer in WeChat.
function hidden(data){
  return !!(data?.lobbyMode||data?.learningDialog||data?.authOpen||data?.quickMaterialsOpen||data?.loading)
}
function sync(page){
  page.getTabBar?.()?.setOverlayHidden?.(hidden(page.data))
}
module.exports={sync,hidden}
