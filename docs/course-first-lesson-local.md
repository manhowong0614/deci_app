# 首课新素材 · 小程序单词消消乐

## 本册录入进度

已从这本北京出版社三年级上册的两套词表交叉核对并入库。全册有 8 个 Unit、28 课、160 条词表记录。Unit 1、2、3、5、6、7 分别有 23、27、26、28、28、28 条，Unit 4 和 Unit 8 为复习单元，教材未单列新词。

- 本地课程试练已开放 28 课的认词、听力、拼写、口语、词组和句子。消消乐在同一单元内可直接切课，完整课程入口可切换 8 个 Unit。单元和课次各自保留局面。Unit 4、Unit 8 的四课复用此前的词表，不作为新词计数。
- 同步保存了课文、活动及附录的 77 页文字层，其中 56 页对应 28 课、21 页是单元页、字母和语音专题、文化、歌曲等补充页。保留文件页与印刷页定位。对话气泡顺序、图文关系和段落切分都还要按原页核对，当前不作为已审校文本发布。
- 教材原声未提供。本地听力和口语以明确标记的合成示范运行，不能作为正式听说发布凭证。录音仅在小程序临时回听，不上传、不自动评分。

录入工具 `tools/capture-course-book.py` 从用户提供的文件校验 SHA-256 后提取内容，将采集产物放在本地忽略目录，不提交原文或教材文件。配置好 `pdfplumber` 后可复跑。

```powershell
# deci_app，替换为用户提供的教材原件路径
python 'tools/capture-course-book.py' --pdf '<原件路径>' --output '.tmp/course-book-intake/book.json'

# deci_manage，须先建好原有首课试练数据库
& '.venv\Scripts\python.exe' -c "from deci.course_book import import_book; print(import_book('instance/deci-course-lab.sqlite3','../deci_app/.tmp/course-book-intake/book.json','unit1'))"
& '.venv\Scripts\python.exe' -c "from deci.course_book import import_book; print(import_book('instance/deci-course-lab.sqlite3','../deci_app/.tmp/course-book-intake/book.json','all'))"
```

`course_book_schema.sql` 是独立数据库中的新增采集表。原先的局、封面、音标和 OSS 音频引用保留。`GET /deci/v1/course-preview/lessons` 返回课次目录、录入词数以及可玩配对数，不暴露待审的课文转写。

当前入口为微信开发者工具运行项目后的「学习 → 三年级上册 · 六类训练」。也可选同名编译模式，直达 `gameplay/course-practice/course-practice`。原来的单词消消乐仍可单独进入。局内无需微信登录，不写原学习进度、地图星级、金币或排行榜。早期 20 题的试练样包仍保留为原始素材，整册课程由新题卡和课次目录驱动。

## 全册可练试稿

- 认词、听力和拼写分别有 182 个训练位置，其中 160 条全册新词表、22 个复习位。词组、组句和跟读每课各 1 个，分别有 28 个，总计 630 个训练位置。复习用词复用已学词的音频，不重复生成。
- `output/deci-course-lesson1/book-practice-content.json` 记录按原页核对的短词组、独立整句、中文提示和复习选词。保存整册文字层不等于把所有对话、活动与阅读逐项做成题目。
- 181 段新增合成示范在私有 OSS 读回校验。它们按单元、课次、词或句子目录保存，复用 7 段首课原有示范。不在本地留存媒体文件。语音仅为本地试练，放量前要做教研审校、音频验收和微信真机验收。

生成并验证整册试稿（在 `deci_manage` 中运行，示例路径为相邻工作区）

```powershell
$env:PYTHONPATH = (Resolve-Path '.tools/deci-oss-deps').Path
& '.venv\Scripts\python.exe' 'tools/prepare_course_practice.py' --phase all --db-file 'instance/deci-course-lab.sqlite3' --capture '../deci_app/.tmp/course-book-intake/book.json' --examples '../deci_app/output/deci-course-lesson1/book-practice-content.json' --voice-index '../deci_app/.tmp/course-book-intake/practice-voice-index.json' --oss-config '<受控配置文件>'
& '.venv\Scripts\python.exe' 'tools/check_course_practice.py'
```

`--phase unit1` 可先生成四课试练，不改原有局。检查脚本在独立临时库上完整开局并完成 168 局，不把验收数据写入现用库。真机麦克风、声音可懂度和正式版权／教研审批不在这轮自动化结论中。

## 音标与教材区别

原教材首课词表只给词形和词义。IPA 来自词典核对，按具体词形和口音入表，文字读音与开发用的合成音频分别保存。首课实际 6 条核心词表对应 7 个英文词形，因为 `hello` 和 `hi` 各有自己的 IPA。此外保存首课正文示例词 `my` 的 IPA，不计成教材第 7 条。词组或整句不通过拼词音标伪造转写。

音标文件位于 `output/deci-course-lesson1/v2/phonetics.json`。消消乐棋盘只显示词或中文，完局复习才展示 IPA 和点听。这样学生不会在配对时看到额外线索。棋盘取 6 个主词，`hello/hi` 对应同一条词条，只出 `hello` 一张英文卡。

## 建表与数据范围

实际使用服务端 `instance/deci-course-lab.sqlite3`，只连接独立的 SQLite 库，不向现有 MySQL `deyan` 写新表或旧记录。SQLite 中的教材结构、词形、义项、IPA、题库和练习记录不变。封面和音频只存 OSS 对象键、媒体类型、字节数及 SHA-256，不存文件内容。已移除原来的素材 BLOB，原有局记录保持不变。原始整册教材不复制进该首课数据库。实际 SQLite 建表文件和评审用 MySQL 草案均已逐表、逐字段加注释。

从 `deci_manage` 目录执行，导入只访问这个文件。相同样包重复导入不会生成重复记录，若不同样包占用同一教材版本，则拒绝覆盖。

```powershell
& '.venv\Scripts\python.exe' -c "from deci.course_lab import import_lesson; print(import_lesson('instance/deci-course-lab.sqlite3','../deci_app/output/deci-course-lesson1/v2'))"
```

服务仍使用原启动配置。启动前设置 `DECI_COURSE_LAB_DB` 为上述文件的绝对路径，`DECI_COURSE_OSS_CONFIG` 指向受控的 `[OSS]` 配置，并保证服务端能导入 `alibabacloud_oss_v2`。本机使用后端 `.tools/deci-oss-deps` 中已有的 SDK。小程序仍从本地 API 请求私有素材，服务端从 OSS 取回到内存并校验，不生成文件缓存，不把 OSS 密钥或签名放到小程序。移除课程数据库开关并重启服务即可撤下入口，不影响现有教材。

## OSS 目录

```text
deci/
  course-materials/v1/bjpress-en-grade3a-2024-ed1/unit-01/
    covers/unit/                           # 单元封面
    covers/lesson-01/                      # 第 1 课封面
    lesson-01/audio/words/en-US/           # 单词与音频档位
    lesson-01/audio/phrases/en-US/         # 词组
    lesson-01/audio/sentences/en-US/       # 整句
  game-assets/v1/word-match/audio/         # 循环背景、成功、错误、过关
```

按用途命名，文件名尾部附短哈希，版本更新不会覆盖已用对象。21 个现行对象全部为私有，逐个回读校验。完整对象键、类型、字节数、哈希见 `output/deci-course-lesson1/v2/oss-manifest.json`。四类游戏音频为得词样包原创合成，不使用外部音乐。错配音效预先设入独立播放器，错配时降低背景音，让提示音更容易听清。统一声音按钮可静音，离开页面停止播放。试听或联调时无需把媒体下载到仓库。

「提示」现在只打开本课英中词表，不标记任何卡片，也不消耗次数。关闭后继续原局。

## 复跑

```powershell
# deci_manage
& '.venv\Scripts\python.exe' -m pytest -q tests/test_course_lab.py tests/test_free_training.py tests/test_application.py

# deci_app，先启动 127.0.0.1:9004
node --test tests/course-word-match.cjs
```

自动化覆盖独立入库和重复导入、素材读取、开局与续局、错配与提示、6 对消除、音标复习及重玩。重复请求和并发提交不会重复增加消除数。Node 测试驱动小程序页面逻辑连实际 HTTP，音频播放器使用测试替身。新页面的 WXML 和 WXSS 已通过微信原生编译器。`tests/course-word-match-devtools.cjs` 供已启动自动化端口的微信开发者工具做界面联调，本次模拟器未响应页面自动化命令，未完成该项视觉联调。
