const {image}=require('./image-assets')
const ready=new Map()
function prepareImage(src){
  if(!wx.getImageInfo)return Promise.resolve()
  if(!ready.has(src)){
    const task=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(new Error('场景图片加载超时，请重试')),6000)
      wx.getImageInfo({src,success:()=>{clearTimeout(timer);resolve()},fail:()=>{clearTimeout(timer);reject(new Error('场景图片暂未准备好，请重试'))}})
    }).catch(error=>{ready.delete(src);throw error})
    ready.set(src,task)
  }
  return ready.get(src)
}
async function prepareScene(scene){
  await Promise.all([prepareImage(scene.asset),...(scene.id==='R01'?[prepareImage(image('/gameplay/assets/hamster.png'))]:[])])
}
module.exports={prepareScene}
