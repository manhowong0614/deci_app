// Shared character art; each world has its own complete day/night UI palette.
const forest={
  bg:'#c0e3f5',paper:'#fffdf3',ink:'#25452e',muted:'#52664c',line:'#d9ddb6',
  tint:'#edf5d9',accent:'#37642e',key:'#a9cd65',keyInk:'#25452e',base:'#74974d',
  warm:'#fcf5d2',cool:'#e6f4fb',brass:'#96613a',trim:'#657c53',keyWash:'#fcf5d2',gold:'#81531c',
  hero:'#315b39',heroMid:'#3d7851',heroEdge:'#559b64',heroInk:'#ffffff',heroMuted:'#f0ffe5',
  sky:'#c0e3f5',hill:'#a9cd65',hillBack:'#c5e69f',pop:'#ffcc54',berry:'#fae4d2',
  shadow:'0 4px 0 rgba(57,79,35,.2),0 6px 16px rgba(57,79,35,.06)'
}
function atNight(p){return {...p,
  bg:'#17221e',paper:'#22312a',ink:'#edf3ed',muted:'#b5c5b9',line:'#3e5145',
  tint:'#2f4538',accent:'#b5e8c8',key:'#b5e8c8',keyInk:'#193c2d',base:'#b5e8c8',
  warm:'#403d2b',cool:'#2b3d32',berry:'#463a33',keyWash:'#304b3b',gold:'#eed49a',
  hero:'#304c56',heroMid:'#3c5865',heroEdge:'#4b617b',heroMuted:'#e3f0ef',
  sky:'#283b57',hill:'#4a716e',hillBack:'#395266',pop:'#f5cf77',
  shadow:'none'
}}
Object.assign(forest,require('./ui-tokens'),{
 sun:'#ffda54',coral:'#ffb989',mint:'#dbf3b2',aqua:'#c9f1e5',edge:'#9cbd78',
 'good-bg':'#dcefd8','good-ink':'#215634','good-line':'#5a996b',
 'bad-bg':'#ffeadf','bad-ink':'#7d3927','bad-line':'#b97d61',
 'hint-bg':'#fff0bc','hint-ink':'#624b17','hint-line':'#b2944a'
})
const collections=[
  {id:'green',name:'晴空草地',symbol:'✿',motto:'把每一小步，种成大大的进步',day:forest,night:{...atNight(forest),sun:'#66582d',coral:'#754d3d',mint:'#3c573c',aqua:'#2c5552',edge:'#8bb196','good-bg':'#294836','good-ink':'#c6efd1','good-line':'#73a982','bad-bg':'#4f352d','bad-ink':'#ffd4ba','bad-line':'#bb8a71','hint-bg':'#4c4329','hint-ink':'#fce9a7','hint-line':'#a38d4b'}}
]
const shopSkins={
  dawn:{name:'晨曦手帐',
    day:{bg:'#fff1e1',paper:'#fffaf2',ink:'#5e361e',muted:'#795840',line:'#edcfad',tint:'#ffe3c2',accent:'#99442d',key:'#a74227',base:'#8c3522',warm:'#fff0be',cool:'#f2ead2',brass:'#8c562b',trim:'#906841',keyWash:'#ffe2c6',hero:'#a3442d',heroMid:'#b65b33',heroEdge:'#bb6e44',sky:'#fee5be',hill:'#efb96d',hillBack:'#f8cf8c',pop:'#ffd26b',berry:'#ffded1',edge:'#833624'},
    night:{bg:'#302530',paper:'#44323b',line:'#685050',tint:'#513b40',accent:'#ffbf98',key:'#ffbf98',keyInk:'#462519',hero:'#683f40',heroMid:'#805049',heroEdge:'#924f44',edge:'#d9a082'}},
  sky:{name:'晴空漫游',
    day:{bg:'#eaf7ff',paper:'#fbfeff',ink:'#203d60',muted:'#435c70',line:'#b9d9e8',tint:'#dff3ff',accent:'#195980',key:'#1a6397',base:'#164969',warm:'#f8f3c4',cool:'#def4ee',brass:'#744d23',trim:'#56868b',keyWash:'#d2f1f8',hero:'#255d98',heroMid:'#306ca6',heroEdge:'#3482af',sky:'#d6f0ff',hill:'#b4eccc',hillBack:'#d2f3d7',pop:'#fbe27c',berry:'#fbe3e8',edge:'#21536f'},
    night:{bg:'#152b3f',paper:'#203952',line:'#49677d',tint:'#294760',accent:'#a9e5fa',key:'#a9e5fa',keyInk:'#1c3e57',hero:'#26466d',heroMid:'#2e587f',heroEdge:'#386c93',edge:'#84bad4'}},
  nightfall:{name:'星夜手帐',
    day:{bg:'#f3efff',paper:'#fdfaff',ink:'#382950',muted:'#5f5275',line:'#dcd1f0',tint:'#e8ddfc',accent:'#573a8c',key:'#6445a1',base:'#523887',warm:'#fff0cc',cool:'#e4e5fa',brass:'#805627',trim:'#775e96',keyWash:'#e9ddff',hero:'#4e3c83',heroMid:'#6852a6',heroEdge:'#785fb2',sky:'#e8e3ff',hill:'#c4b5ee',hillBack:'#dbd3fc',pop:'#ffe59b',berry:'#f5dcf1',edge:'#513d80'},
    night:{bg:'#211d38',paper:'#312945',line:'#564c70',tint:'#473a61',accent:'#ddcaff',key:'#ddcaff',keyInk:'#362758',hero:'#403360',heroMid:'#504478',heroEdge:'#61588a',edge:'#a991d3'}}
}
module.exports={collections,shopSkins}
