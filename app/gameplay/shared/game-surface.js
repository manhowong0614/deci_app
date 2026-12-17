const {activeTheme}=require('../../lib/appearance')
const {heightStyle}=require('../../lib/student-nav')
const {allGroups}=require('../../lib/published-games')

const abilities=Object.fromEntries(allGroups.flatMap(group=>group.games.map(game=>[game.id,{id:group.id,label:group.id==='write'?'写作':group.label,icon:game.icon}])))
const playgroundScenes={'sound-scout':'challenge','word-vault':'studio','picture-reporter':'station','phrase-spotlight':'market','sentence-canvas':'study'}

function paint(page){
  const prefs=wx.getStorageSync?.('deci.ui.appearance')||{}
  const night=prefs.light==='night'
  const theme=activeTheme(prefs)
  const palette=night?theme.night:theme.day
  const colors=Object.entries(palette).map(([key,value])=>`--${key}:${value}`).join(';')+
    (page.studentNavLayout?';'+heightStyle(page.studentNavLayout):'')
  const ability=abilities[page.guideId==='mine-recall'?'mine':page.guideId]||{label:'英语',icon:'books'}
  const motion=prefs.motion||'full'
  if(page.data.deciPalette!==colors||page.data.deciAbility!==ability.label||page.data.motion!==motion){
    page.setData({motion,deciPalette:colors,shopTheme:theme.shopTheme||'',deciNight:night,deciAbility:ability.label,deciAbilityId:ability.id,deciIcon:ability.icon,deciCanvas:palette.bg,
      deciScene:playgroundScenes[page.guideId]||'study'})
  }
}

module.exports={paint}
