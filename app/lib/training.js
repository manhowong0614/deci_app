const {api}=require('./screen')
const games=[]
const ability={M:'词义',F:'音形',U:'语境搭配'}
function url(page,params={}){return page==='session'?'/gameplay/word-match/word-match':'/pages/'+page+'/'+page+'?'+api.query(params)}
function path(book,unit){const root='/training/books/'+encodeURIComponent(book);return unit?root+'/units/'+encodeURIComponent(unit):root+'/map'}
function sessionPath(){throw Error('原动物挑战已下线，请进入首课单词消消乐')}
async function start(){throw Error('原动物挑战已下线，请进入首课单词消消乐')}
module.exports={games,ability,url,path,sessionPath,start,gateRows:()=>[],actionHint:()=>''}
