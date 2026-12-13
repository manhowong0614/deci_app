const names=require('./game-names')
const games = {
  'word-label': {title:names['word-label'], prop:'🏷️', scene:'标签铺', brief:'按中文提示，写出英文标签。', placeholder:'输入一个英文单词'},
  'phrase-note': {title:names['phrase-note'], prop:'🗒️', scene:'便签墙', brief:'看提示，补齐常用搭配。', placeholder:'输入缺少的词'},
  'word-form': {title:names['word-form'], prop:'🛠️', scene:'修理站', brief:'读整句，把提示词变成合适的词形。', placeholder:'输入句中需要的词形'},
  'sentence-gap': {title:names['sentence-gap'], prop:'🎒', scene:'补给站', brief:'结合整句的意思，写出缺少的词。', placeholder:'输入缺少的词'},
  'sentence-repair': {title:names['sentence-repair'], prop:'🔎', scene:'校对室', brief:'重写整句，修好大写和句末标点。', placeholder:'输入校对后的完整句子', multiline:true},
  postcard: {title:names['postcard'], prop:'💌', scene:'明信片邮局', brief:'按中文和英文开头写一句话，再对照教材词库的例句。', placeholder:'写下你的完整英文句子', multiline:true, compare:true},
}
const route = '/gameplay/writing-desk/writing-desk'
const entry = id => `${route}?game=${encodeURIComponent(id)}`

module.exports = {games, route, entry}
