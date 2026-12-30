// SIL OFL subsets. Chinese faces contain the common Chinese character set.
// Keep Latin first so IPA and English always follow the English preference.
const root='https://hdjustice2026.oss-cn-shenzhen.aliyuncs.com/deci/fonts/'
const zh=[
  {name:'思源宋体',family:'Deci Song',fallback:'"Source Han Serif SC","思源宋体","Songti SC",STSong,SimSun,serif',hash:'31dbac6b990760e315c71c4a17a7be2dd573cca9d5554a67496331f8900aebf6',size:2227364},
  {name:'思源黑体',family:'Deci Hei',fallback:'"Source Han Sans SC","思源黑体","PingFang SC","Microsoft YaHei",sans-serif',hash:'360ea115e12dc22e4132076279b131f1314d25d6a3d5601774b5b59bb3552c8d',size:1668112}
]
const en=[
  {name:'Noto Sans',family:'Deci Latin',hash:'b562bd37aebeb92c7233ca0b39195ed1bf85cebcb05086d51ba5ae308ad576f4',size:67256},
  {name:'Noto Serif',family:'Deci Serif',hash:'2b94e17d2e75553d7176e9e43a9b18a36bcd036c8edd756b2efbb49ac4ec5b67',size:73076}
]
const display={family:'Deci Display',weight:'800',hash:'33ee90f77e68c7debbe2fe4de19102b36e094e3f317eb5e059f79dfb02644bfa',size:71772}
const requested=new Set()
function pair(state={}){
  return {english:en[state.fontEn===1?1:0],chinese:zh[state.fontZh===0?0:1]}
}
function style(state){
  const {english,chinese}=pair(state)
  const ui='"'+english.family+'","'+english.name+'","'+chinese.family+'",'+chinese.fallback
  const heading=english===en[0]?'"'+display.family+'",'+ui:ui
  return '--font-ui:'+ui+';--font-word:'+heading
}
function loadFonts(state){
  if(!wx.loadFontFace)return
  const {english,chinese}=pair(state)
  const faces=english===en[0]?[english,chinese,display]:[english,chinese]
  for(const {family,hash,size,weight} of faces){
    if(requested.has(family))continue
    requested.add(family)
    const url=root+hash+'.woff'
    const load=(src,fail)=>wx.loadFontFace({global:true,family,desc:{weight:weight||'400'},source:'url("'+src+'")',fail})
    const direct=()=>load(url,()=>{requested.delete(family);console.warn('字体不可用，使用系统字体',family)})
    // The bucket does not return CORS headers to WebView font requests.
    if(!wx.request||!wx.arrayBufferToBase64){direct();continue}
    wx.request({url,responseType:'arraybuffer',enableCache:true,timeout:15000,
      success({statusCode,data}){
        if(statusCode!==200||data?.byteLength!==size)return direct()
        load('data:font/woff;base64,'+wx.arrayBufferToBase64(data),direct)
      },
      fail:direct
    })
  }
}
module.exports={loadFonts,style,pair,zh,en}
