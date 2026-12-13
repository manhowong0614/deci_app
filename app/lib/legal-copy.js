// Shared existing policy copy; displayed unchanged on the page and login sheet.
module.exports={
  openPrivacyGuide(){
    if(!wx.openPrivacyContract){wx.showToast({title:'当前微信版本不支持此入口',icon:'none'});return}
    wx.openPrivacyContract({fail:()=>wx.showToast({title:'暂未发布微信隐私保护指引',icon:'none'})})
  },
  terms:{title:'得词 · 闯词关用户协议',paragraphs:[
    '得词 · 闯词关提供单词教材、练习和学习记录。无需登录即可预览部分内容，使用个人档案、学习同步和排行榜前请登录。',
    '请妥善保管你的微信账号。好友对战仅用于学习，邀请链接应分享给你想邀请的人。',
    '未成年人可以在家长或监护人指导下使用。对服务有问题，可在「我的 → 意见反馈」或在线客服中联系。']},
  privacy:{title:'得词 · 闯词关隐私政策',paragraphs:[
    '微信登录用于识别你的得词 · 闯词关账号。昵称、头像和学习数据用于展示个人资料、同步进度及提供相应功能。',
    '麦克风仅在录音练习时按需请求。提醒需要你单独授权微信订阅。提交反馈时，请勿填写身份证件、密码或其他无关个人信息。',
    '你可以在设置中修改资料、退出登录或提交注销申请。微信小程序后台发布的隐私保护指引可通过下方按钮查看。']}
}
