// The game surfaces keep their existing typography while their gameplay is on hold.
const games=new Set(['pages/play/play','pages/session/session','gameplay/session/session'])
function typography(route){
  if(!route?.startsWith('pages/')||games.has(route))return {}
  return {'font-body':'max(28rpx,15px)','font-small':'max(24rpx,13px)','font-label':'max(26rpx,14px)'}
}
module.exports={typography}
