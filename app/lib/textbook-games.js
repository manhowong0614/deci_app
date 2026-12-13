const {image}=require('./image-assets')
const names=require('./game-names')
const activities = {
  match: [names['match'],'消除词卡','点英文词卡，再点对应的中文卡。答对后两张卡一起消除。'],
  maze: [names['maze'],'词义岔路','选对释义，找到下一段路。'],
  sorting: [names['sorting'],'分类屋','按题目提示，把单词分到正确的类别。'],
  courier: [names['courier'],'快递站','先听包裹上的单词，再把它送到正确的中文释义。'],
  fireworks: [names['fireworks'],'烟花广场','从听到的声音认出单词拼写。'],
  'sound-scout': [names['sound-scout'],'侦察台','把三个信号听完，找出和其他两个不同的声音。'],
  mine: [names['mine'],'饼干屋','按从左到右的顺序补齐单词里挖掉的元音。'],
  detective: [names['detective'],'侦探桌','找出错写的字母，再写出完整单词。'],
  'word-vault': [names['word-vault'],'密码门','根据中文词义和字母提示，拼出英文密码。'],
  radio: [names['radio'],'电台录音室','先听示范，再跟读并回听。'],
  relay: [names['relay'],'接力台','看情境和中文提示，先说自己的英文表达，再和示范对照。'],
  'picture-reporter': [names['picture-reporter'],'森林新闻台','看图和播报提示，先用英文播报，再回听对照。'],
  claw: [names['claw'],'抓抓机','按中文提示抓出正确的英语搭配。'],
  blocks: [names['blocks'],'搭配工坊','按正确顺序把词组的各部分拼起来。'],
  'phrase-spotlight': [names['phrase-spotlight'],'聚光剧场','在教材词库例句里标出整段搭配。'],
  camera: [names['camera'],'相机工作室','根据句意，把陈述句或问句的词卡按正确顺序排好。'],
  comic: [names['comic'],'漫画编辑室','读中文场景，给气泡选一条对应的英语台词。'],
  'sentence-canvas': [names['sentence-canvas'],'画板','读原句，给画板留下原句实际写出的两处细节。'],
  'meaning-switch': [names['meaning-switch'],'变色屋','结合英文上下文和中文提示，选合适的词。'],
  'sound-spell': [names['sound-spell'],'打字台','先听，再完整默写单词。'],
  'listen-order': [names['listen-order'],'小火车轨道','先听整句，再按录音顺序排列词块。'],
  'word-rebuild': [names['word-rebuild'],'重建工坊','把常见字母组合和单字母拼回单词。'],
  'phrase-edit': [names['phrase-edit'],'搭配站','从常用介词里选一个，把教材词组接起来。'],
  'question-order': [names['question-order'],'问句小桥','根据中文，把教材词库里的完整问句排好。'],
  'sentence-translate': [names['sentence-translate'],'摆渡码头','读完英文，选能完整表达句意的中文。'],
  'double-context': [names['double-context'],'故事门','读两个教材例句，写出它们共同缺少的词。'],
}

const limitedGames = new Set(['listen-order','question-order','sentence-translate','double-context'])
const games = Object.fromEntries(Object.entries(activities).map(([id,[title,scene,brief]])=>[id,{title,scene,brief,cover:image(`/assets/game-covers/${id}.jpg`),textbook:true,limited:limitedGames.has(id)}]))
module.exports = {games}
