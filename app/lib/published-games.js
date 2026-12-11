const first={id:'course-word-match',title:'首课试练 · 单词消消乐',route:'/gameplay/word-match/word-match',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const courier={id:'course-sound-courier',title:'小得声音快递',route:'/gameplay/sound-courier/sound-courier',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const letterMine={id:'course-letter-mine',title:'小得单词饼干屋',route:'/gameplay/letter-mine/letter-mine',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const radio={id:'course-echo-radio',title:'小得回声电台',route:'/gameplay/echo-radio/echo-radio',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const claw={id:'course-phrase-claw',title:'小得词组抓抓乐',route:'/gameplay/phrase-claw/phrase-claw',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const camera={id:'course-sentence-camera',title:'小得句子魔法相机',route:'/gameplay/sentence-camera/sentence-camera',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const maze={id:'course-word-maze',title:'小得词义迷宫',route:'/gameplay/word-maze/word-maze',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const fireworks={id:'course-sound-fireworks',title:'小得声音烟花',route:'/gameplay/sound-fireworks/sound-fireworks',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const detective={id:'course-letter-detective',title:'小得字母侦探',route:'/gameplay/letter-detective/letter-detective',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const relay={id:'course-conversation-relay',title:'小得对话接力',route:'/gameplay/conversation-relay/conversation-relay',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const blocks={id:'course-action-blocks',title:'小得动作积木',route:'/gameplay/action-blocks/action-blocks',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const comic={id:'course-comic-dialogue',title:'小得漫画配台词',route:'/gameplay/comic-dialogue/comic-dialogue',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const sorting={id:'course-word-sorting',title:'小得单词分类屋',route:'/gameplay/word-sorting/word-sorting',source:'course-preview',cover:'/assets/themes/pet-meadow.jpg'}
const playground=require('./course-playground')
const extras=Object.fromEntries(playground.keys.map(key=>[key,{id:`course-${key}`,title:playground.games[key].title,
 route:playground.entry(key),source:'course-preview',cover:first.cover}]))
const groups=[
 ['recognize','认词','books',[['match',first,'单词消消乐'],['maze',maze],['sorting',sorting]]],
 ['listen','听力','sound',[['courier',courier],['fireworks',fireworks],['sound-scout',extras['sound-scout']]]],
 ['spell','拼写','search',[['mine',letterMine],['detective',detective],['word-vault',extras['word-vault']]]],
 ['speak','口语','friends',[['radio',radio],['relay',relay],['picture-reporter',extras['picture-reporter']]]],
 ['phrase','词组','gift',[['claw',claw],['blocks',blocks],['phrase-spotlight',extras['phrase-spotlight']]]],
 ['sentence','句子','layout',[['camera',camera],['comic',comic],['sentence-canvas',extras['sentence-canvas']]]],
].map(([id,label,icon,list])=>({id,label,games:list.map(([id,game,name])=>({id,name:name||game.title,icon,route:game.route}))}))
const entries=Object.fromEntries(groups.flatMap(group=>group.games.map(game=>[game.id,game])))
const previews=Object.fromEntries(Object.values(entries).map(game=>[game.route.includes('?game=')?game.id:game.route.split('/').pop(),game.id]))
module.exports={first,courier,letterMine,radio,claw,camera,maze,fireworks,detective,relay,blocks,comic,sorting,extras,groups,entries,previews,
 games:[first,courier,letterMine,radio,claw,camera,maze,fireworks,detective,relay,blocks,comic,sorting,...Object.values(extras)]}
