const {image}=require('./image-assets')
const companion=require('./companion-copy')
const dailyStates={not_enrolled:'尚未报名',ready:'今日可开始',maintenance:'今日维护',active:'比赛进行中',completed:'今日已完成',abandoned:'今日已放弃',expired:'今日已到期',cancelled:'今日已取消'}
function homeBanners(view={}){
  const {guestPreview,learning,overview,goal,hub,lottery,stationHome,dailyHome,bookTitle,source,unit}=view
  const story=stationHome?.plans?.find(p=>p.code===stationHome.story)
  return [
    {id:'learning',label:'今日学习任务',title:guestPreview?'和伙伴一起，发现新本领':learning?.title||'开始今天的学习',
      detail:guestPreview?'和小得一起玩首课单词消消乐。':[source?.title_zh||bookTitle,unit?.name].filter(Boolean).join(' · ')||learning?.detail||'选一本教材，从熟悉单词开始。',
      status:overview?'今日 '+overview.today+' / '+goal+' 词'+(hub?.review?' · 待复测 '+hub.review.available+' 项':''):'登录后记录学习进度',
      cta:guestPreview?'登录并开始':learning?.label||'去学习',image:image('/assets/journey/forest.jpg')},
    {id:'lottery',label:'每日免费惊喜',title:lottery?.receipt?'今天的惊喜，已收好':'每天一次，转出小惊喜',
      detail:lottery?.receipt?'今日已获得 '+lottery.receipt.coins+' 金币，奖励已入账。':'免费转盘赢金币，不消耗你的金币。',
      status:lottery?lottery.can_draw?'今天还有 1 次免费机会':'明天北京时间 0 点更新机会':'每天免费 1 次 · 登录后参与',
      cta:lottery?.receipt?'查看今日奖励':'去免费抽奖',image:image('/assets/themes/banner-lottery.jpg')},
    {id:'station',label:'小得成长故事',title:companion.text(story?.title||stationHome?.preview?.title||'小得在树屋等你'),
      detail:stationHome?.adopted?'一起走过 '+stationHome.days+' 个成长日，继续陪伴小得。':'成长故事、伙伴任务和树屋建设，等你探索。',
      status:stationHome?.adopted?stationHome.day_counted?'今天的成长已记录':stationHome.active_session?'还有一轮伙伴任务待继续':'去看看今天的伙伴任务':'完成有效教材练习后，可以领养小得',
      cta:stationHome?.adopted?'去看小得':'认识学习伙伴',image:image('/assets/journey/station-initial.jpg')},
    {id:'contest',label:'每日挑战赛',title:dailyHome?.state==='completed'?'今天的挑战，留下了战报':'和同年级伙伴，一起挑战',
      detail:'每天 10 题 · 词义、听力与拼写挑战',
      status:dailyHome?dailyStates[dailyHome.state]||'查看今日赛事状态':'登录后查看报名与比赛状态',
      cta:dailyHome?.state==='completed'?'查看今日战报':dailyHome?.state==='active'?'继续比赛':'进入每日挑战赛',image:image('/assets/themes/banner-contest.jpg')}
  ]
}
module.exports={homeBanners}
