# 栗栗单词饼干屋 · 首课试练

小程序重新编译后，从「学习工具 → 栗栗单词饼干屋」进入。微信开发者工具可选同名编译模式。保留内部页面路径 `gameplay/letter-mine/letter-mine`、旧局 ID 和草稿键，原有试练可以接着玩。

首版只开放北京出版社《英语 三年级上册》Unit 1 第 1 课的 `name`、`what`、`your`、`nice`、`meet`。原课程里的 `hello/hi` 仍是合法的双答案拼写题，只是没有进入饼干屋的固定印位局。

- 看中文，点击字模在面团上压出字印。点某一处空白可以先选该印位，点未确认的字印可以擦掉，再点「烤一烤」核对拼写。不再使用拖放和行进路线。
- `name` 如果印成 `naoe`，保留 `n / a / e`，只擦掉 `o`，补上 `m` 才能出炉。烤好的饼干上有刚拼对的单词，饼干盒只展示已经做好的词。两块 `e` 是两张不同的字模，拼 `meet` 时不能重复用同一张。
- 做完一盒后可选择「收起字模，独立拼写」。复练同样五个词，但没有字模也没有长度提示。盖字模与独立拼写分别记录一次拼对数和重试次数。
- 不计时，不计地图进度或金币。已确认的印位由后端保存，本地保留未提交的面团草稿。音效沿用已有私有 OSS 素材，未新增本地媒体。

## 复测

使用 `127.0.0.1:9004` 的本地课程及 OSS 配置。页面测试请求真实 HTTP 和 OSS 媒体，点击及播放器由自动化模拟，真机上的触感与音效听感尚未验收。

```powershell
# deci_manage
& '.venv\Scripts\python.exe' -m pytest -q tests/test_letter_mine.py tests/test_sound_courier.py tests/test_course_lab.py tests/test_free_training.py tests/test_application.py
& '.venv\Scripts\python.exe' 'tools/check_course_practice.py'

# deci_app
node --test tests/letter-mine.cjs tests/published-games.cjs tests/sound-courier.cjs tests/course-word-match.cjs
```
