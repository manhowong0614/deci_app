# 栗栗字母侦探

入口在「学习 → 学习工具 → 栗栗字母侦探」。微信开发者工具可选同名编译模式，由首页进入游戏分包。

看中文和拼错的英文，先圈出错误字母，再从三颗字母里选一颗替换。比如「名字」的路牌写成了 neme，先点第二格的 e，再换成 a。点错不扣时、不扣奖励，也不会撤掉已经圈对的位置。修好会盖上结案章，对比原样与正确拼写。走完本轮可以回看案件簿。

首版复用北京出版社《英语 三年级上册》Unit 1 的拼写素材，当前有 name、what、from、morning 和 friend 五案。与饼干屋都练拼写，但侦探侧重定位并纠正错误。半案可以继续，不写地图星级、正式学习奖励或掌握度。

本地地址为 `http://127.0.0.1:9004/deci/v1`。后端可执行 `& '.venv/Scripts/python.exe' -m pytest -q tests/test_letter_detective.py`，小程序测试执行 `node --test tests/letter-detective.cjs tests/published-games.cjs`。
