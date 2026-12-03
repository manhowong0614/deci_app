const {api}=require('./screen')
const gradeNames=['一年级','二年级','三年级','四年级','五年级','六年级','初一','初二','初三']
const states={not_enrolled:'尚未报名',ready:'今日可开始',maintenance:'今日维护',active:'进行中',completed:'已完成',abandoned:'已放弃',expired:'已到期',cancelled:'已取消'}
const boardStates={settled:'已定榜',provisional:'临时榜单',maintenance:'尚未开放',cancelled:'已取消',awaiting_settlement:'等待定榜',upcoming:'尚未开赛'}
const finals={pending:'决赛名单尚未冻结',qualified:'已获决赛资格',not_qualified:'未入围决赛',forfeited:'已放弃原决赛席位'}
const reasons={below_threshold:'至少答对 8 题才能入榜',no_completed_score:'本场没有已完成成绩',not_qualified:'普通日赛成绩未计入决赛榜'}
const kindNames={meaning:'词义选择',listening:'听音选择',spelling:'字母拼写'}
const seconds=ms=>(Math.max(0,Number.isFinite(ms)?ms:0)/1000).toFixed(3)
const roundPath=(id,suffix='')=>'/daily/rounds/'+encodeURIComponent(id)+suffix
function submissionId(){return 'daily-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)+'-'+Math.random().toString(36).slice(2)}
// A download alone is insufficient: wait for the local player to decode it.
async function preload(media){
  const path=await new Promise((resolve,reject)=>wx.downloadFile({url:api.resource(media.url),timeout:12000,
    success:r=>r.statusCode===200&&r.tempFilePath?resolve(r.tempFilePath):reject(new Error('音频下载失败，未正式开局不消耗机会')),
    fail:()=>reject(new Error('音频下载失败，未正式开局不消耗机会'))}))
  await new Promise((resolve,reject)=>{
    const audio=wx.createInnerAudioContext()
    let settled=false
    const done=error=>{if(settled)return;settled=true;clearTimeout(timeout);audio.destroy();error?reject(error):resolve()}
    const timeout=setTimeout(()=>done(new Error('音频加载超时，未正式开局不消耗机会')),12000)
    audio.onCanplay(()=>done())
    audio.onError(()=>done(new Error('音频无法播放，未正式开局不消耗机会')))
    audio.src=path
  })
  return {id:media.id,url:media.url,path}
}
module.exports={gradeNames,states,boardStates,finals,reasons,kindNames,seconds,roundPath,submissionId,preload}
