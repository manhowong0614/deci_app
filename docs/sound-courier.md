# 栗栗声音快递 · 本地试练

微信开发者工具重新编译，在「学习 → 小得的游戏屋」打开「栗栗声音快递」。也可选同名的本地编译模式，页面在 `gameplay/sound-courier/sound-courier`。首页继续保留单词消消乐，不恢复旧的 24 款游戏入口。

## 玩法

1. 点「听包裹」，从头听完英文读音。包裹不展示英文，录音未听完时不会接受投递。
2. 点对应中文邮筒，或把包裹拖到邮筒。错投时同一包裹退回，可以重听或改投，不泄露答案、不倒计时扣分。正确送达后栗栗的小车继续向前。
3. 全课包裹送齐后显示送达数、一次送对数和重新投递次数。可重玩，也可换课。每课试练单独续局，不写旧教材的地图或奖励记录。

沿用北京出版社《英语 三年级上册》本地课程里的 28 课听力题池，共 182 个训练位置（含 22 个复习位置）。语音取自已入私有 OSS 的合成示范，不是教材原声。通关、正误音效复用已有素材。点「音效」只切换游戏反馈，不关闭用于作答的单词读音。

## 复测

先确认本地服务仍使用 `127.0.0.1:9004` 及课程库和 OSS 的开发配置。从各仓库根目录执行。

```powershell
# deci_manage
& '.venv\Scripts\python.exe' -m pytest -q tests/test_sound_courier.py tests/test_course_lab.py tests/test_free_training.py tests/test_application.py
& '.venv\Scripts\python.exe' 'tools/check_course_practice.py'

# deci_app
node --test tests/sound-courier.cjs tests/published-games.cjs tests/course-word-match.cjs
```

服务端在已有听力轮上区分 `sound-courier`，错投不前进，重复请求不多计。客户端测试使用真实 HTTP 和 OSS 音频字节，并模拟微信事件。已通过微信 WXML/WXSS 原生编译器检查。实际手指拖拽手感、外放与静音开关仍应在微信真机上验收。
