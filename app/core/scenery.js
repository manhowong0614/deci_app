const api=require('../lib/api')
const seed=require('./home-seed')
const resize='?x-oss-process=image/resize,w_720/format,'
const preview=resize+'webp/quality,q_76'
const fallback=resize+'jpg/quality,q_74'
const allowed=/^https:\/\/hdjustice2026\.oss-cn-shenzhen\.aliyuncs\.com\/deci\/images\/[a-f0-9]{64}\.(png|jpg|webp)$/
const isHome=id=>id===1||id===45||id===46

function period(theme,now){
  if(theme==='day'||theme==='night')return theme
  return now.getHours()>=6&&now.getHours()<18?'day':'night'
}
function nextChange(now){
  const next=new Date(now)
  const h=now.getHours()
  next.setHours(h<6?6:h<18?18:30,0,0,0)
  return next-now
}
function pick(items,last){
  const fresh=items.filter(x=>x.url!==last)
  const pool=fresh.length?fresh:items
  return pool[Math.floor(Math.random()*pool.length)]
}
function valid(x){
  return x&&allowed.test(x.url)&&typeof x.quote==='string'&&x.quote.trim()&&
    typeof x.quote_en==='string'&&x.quote_en.trim()&&typeof x.work==='string'&&x.work.trim()&&(x.author==null||typeof x.author==='string')
}
function hide(p){
  clearTimeout(p.sceneTimer)
  p.scenePeriod=null
  p.scene=null
}
// Start alongside /me. Never hold up textbook requests or wait for login.
function refresh(p,theme){
  const pending=p.sceneRequests||(p.sceneRequests={})
  if(pending[theme])return
  pending[theme]=true
  api.homeScenes(theme).then(({items})=>{
    if(p.disposed||!Array.isArray(items)||!items.every(valid))return
    const pools=p.scenePools||(p.scenePools={})
    pools[theme]=items
    if(p.scenePeriod!==theme||!p.visible)return
    if(!items.length&&p.scene){
      p.scene=null
      p.draw()
    }else if(items.length&&!p.scene&&!p.useJpeg){
      select(p,items)
      p.draw()
    }
  }).catch(()=>{}).finally(()=>{pending[theme]=false})
}
function select(p,items){
  p.scene=pick(items,p.lastImage)
  p.lastImage=p.scene?.url
  p.useJpeg=false
}
function enter(p,theme,now){
  if(p.scenePeriod!==theme){
    p.scenePeriod=theme
    select(p,p.scenePools?.[theme]||seed[theme])
    if(p.preparedPeriod!==theme)refresh(p,theme)
    p.preparedPeriod=null
  }
  clearTimeout(p.sceneTimer)
  if(p.state.theme==='system'){
    p.sceneTimer=setTimeout(()=>p.draw(),nextChange(now))
    p.sceneTimer.unref?.()
  }
  return p.scene?p.scene.url+(p.useJpeg?fallback:preview):''
}
function failed(p,url){
  if(!p.scene||url!==p.data.sceneUrl)return
  if(p.useJpeg)p.scene=null
  p.useJpeg=true
  p.draw()
}
module.exports={isHome,period,nextChange,pick,refresh,enter,hide,failed}
