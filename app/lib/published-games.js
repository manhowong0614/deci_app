const {image}=require('./image-assets')
const names=require('./game-names')
const writing=require('./writing-games')
const textbook=require('./textbook-games')
const retiredGames=new Set(['question-order','picture-reporter','word-label'])
// Scoring still distinguishes written production from recognition and assembly.
const catalogue=[
  ['recognize','识词','认词','books',['match','maze','sorting','meaning-switch']],
  ['listen','听力','听音','sound',['courier','fireworks','sound-scout','sound-spell','listen-order']],
  ['spell','拼写','拼词','search',['mine','detective','word-vault','word-rebuild']],
  ['speak','口语','跟读','friends',['radio','relay','picture-reporter']],
  ['phrase','词组','搭配','gift',['claw','blocks','phrase-spotlight','phrase-edit']],
  ['sentence','句子','组句','layout',['camera','comic','sentence-canvas','question-order','sentence-translate']],
  ['write','写作','写作','books',['word-label','phrase-note','word-form','sentence-gap','sentence-repair','postcard','double-context']]
]
const allGroups=catalogue.map(([id,label,lobbyLabel,icon,ids])=>({id,label,lobbyLabel,
 games:ids.map(id=>({id,name:names[id],icon,route:id==='match'?'/gameplay/word-match/word-match?mode=textbook':writing.entry(id),
  cover:image('/assets/game-covers/'+id+'.jpg'),limited:!!textbook.games[id]?.limited}))}))
const entries=Object.fromEntries(allGroups.flatMap(group=>group.games.map(game=>[game.id,game])))
const byContent={spell:['word-form'],phrase:['phrase-note'],sentence:['sentence-gap','sentence-repair','postcard','double-context']}
const groups=allGroups.filter(group=>group.id!=='write').map(group=>({...group,
 games:[...group.games,...(byContent[group.id]||[]).map(id=>entries[id])].filter(game=>!retiredGames.has(game.id))
}))
// Preserve preview aliases while routing every game to the current shared surfaces.
const previews={"match":"match","word-match":"match","maze":"maze","word-maze":"maze","sorting":"sorting","word-sorting":"sorting","meaning-switch":"meaning-switch","courier":"courier","sound-courier":"courier","fireworks":"fireworks","sound-fireworks":"fireworks","sound-scout":"sound-scout","sound-spell":"sound-spell","listen-order":"listen-order","mine":"mine","letter-mine":"mine","detective":"detective","letter-detective":"detective","word-vault":"word-vault","word-rebuild":"word-rebuild","radio":"radio","echo-radio":"radio","relay":"relay","conversation-relay":"relay","picture-reporter":"picture-reporter","claw":"claw","phrase-claw":"claw","blocks":"blocks","action-blocks":"blocks","phrase-spotlight":"phrase-spotlight","phrase-edit":"phrase-edit","camera":"camera","sentence-camera":"camera","comic":"comic","comic-dialogue":"comic","sentence-canvas":"sentence-canvas","question-order":"question-order","sentence-translate":"sentence-translate","word-label":"word-label","phrase-note":"phrase-note","word-form":"word-form","sentence-gap":"sentence-gap","sentence-repair":"sentence-repair","postcard":"postcard","double-context":"double-context"}
module.exports={groups,allGroups,entries,previews,games:groups.flatMap(group=>group.games)}
