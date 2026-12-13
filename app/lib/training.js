const {api}=require('./screen')
const games=[]
const ability={M:'词义',F:'音形',U:'语境搭配'}
function url(page,params={}){return '/pages/'+page+'/'+page+'?'+api.query(params)}
function path(book,unit){const root='/training/books/'+encodeURIComponent(book);return unit?root+'/units/'+encodeURIComponent(unit):root+'/map'}
module.exports={games,ability,url,path,gateRows:()=>[],actionHint:()=>''}
