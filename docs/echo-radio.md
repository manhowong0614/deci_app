# 栗栗回声电台 · 口语试练

小程序重新编译后，从「学习工具 → 栗栗回声电台」进入。微信开发者工具也可以选择同名编译模式，页面路径为 `gameplay/echo-radio/echo-radio`。

1. 先听完教材句子的合成示范，再按「开始录音」跟读。麦克风权限只在点击录音后申请。
2. 一题最多同时留两段临时录音。可以分别回听、删掉一段再录。不强制录两段。
3. 完整回听后，选「用这段点亮电台」。电台亮灯表示这一句完成了跟读和自我对照，不评发音分数，也不计地图星级。

覆盖北京出版社《英语 三年级上册》全册 28 课的本地口语题池，每课一句。换课或重新进入可以恢复对应一局的播放或结算状态。录音文件只在当前页面临时回放，退出、删除或完成时释放，服务器只接收片段标识与时长，不接收录音或设备路径。参考音频继续读取既有私有 OSS 教学样音，不冒充教材原声。

## 验证与边界

- 后端要求先听范读，然后回听对应片段才接受确认。同一提交重试不重复完成，不接受录音路径或内容。
- 真实本地 HTTP、OSS 示范音频、原生小程序编译均已验证。测试应答模拟了麦克风授权、录音事件和回听事件，微信真机的首次隐私弹窗、麦克风以及音质未验收。微信原生录音接口可参考[腾讯云录音说明](https://www-sg.tencentcloud.com/zh/document/product/1219/57739)。

```powershell
# deci_manage
& '.venv\Scripts\python.exe' -m pytest -q tests/test_echo_radio.py tests/test_letter_mine.py tests/test_sound_courier.py tests/test_course_lab.py tests/test_free_training.py tests/test_application.py
& '.venv\Scripts\python.exe' 'tools/check_course_practice.py'

# deci_app，先启动本地 9004
node --test tests/echo-radio.cjs tests/published-games.cjs tests/letter-mine.cjs tests/sound-courier.cjs tests/course-word-match.cjs
```
