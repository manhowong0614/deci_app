const {activeTheme}=require('../../lib/appearance')
const {allGroups}=require('../../lib/published-games')

const abilities=Object.fromEntries(allGroups.flatMap(group=>group.games.map(game=>[game.id,{id:group.id,label:group.label,icon:game.icon}])))
const playgroundScenes={'sound-scout':'challenge','word-vault':'studio','picture-reporter':'station','phrase-spotlight':'market','sentence-canvas':'study'}

function paint(page){
  const prefs=wx.getStorageSync?.('deci.ui.appearance')||{}
  const night=prefs.light==='night'
  const theme=activeTheme(prefs)
  const palette=night?theme.night:theme.day
  const colors=Object.entries(palette).map(([key,value])=>`--${key}:${value}`).join(';')
  const ability=abilities[page.guideId==='mine-recall'?'mine':page.guideId]||{label:'英语',icon:'books'}
  if(page.data.deciPalette!==colors||page.data.deciAbility!==ability.label){
    page.setData({deciPalette:colors,deciNight:night,deciAbility:ability.label,deciAbilityId:ability.id,deciIcon:ability.icon,deciCanvas:palette.bg,
      deciScene:playgroundScenes[page.guideId]||'study'})
  }
}

module.exports={paint}
