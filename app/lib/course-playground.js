const games={
 'sound-scout':{mode:'listen',title:'小得声音侦察队',badge:'听力',theme:'scout',brief:'听 3 个声音，找出不一样的那一个',win:'收到信号！',miss:'它不是落单的声音。再听听，找出和另外两个不同的那个。'},
 'word-vault':{mode:'spell',title:'小得单词密码门',badge:'拼写',theme:'vault',brief:'看词义，打出完整的英文密码',win:'咔哒，门开啦！',miss:'这把钥匙没打开门。数数格子，再试一次。'},
 'picture-reporter':{mode:'speak',title:'小得看图播报',badge:'口语',theme:'report',brief:'看图自己说，再听参考播报',win:'这一站播报完成！',miss:''},
 'phrase-spotlight':{mode:'phrase',title:'小得词组聚光灯',badge:'词组',theme:'spotlight',brief:'在整句话里框出提示的词组',win:'找到啦，聚光灯亮了！',miss:'这束光没对准。试试把词组选全，不多也不少。'},
 'sentence-canvas':{mode:'sentence',title:'小得句子画板',badge:'句子',theme:'canvas',brief:'读整句，把画面调成句子里的样子',win:'画对啦，卡片入册！',miss:'画面还不完全一样。再看句子，检查画的东西和细节。'},
}
const keys=Object.keys(games)
const route='/gameplay/course-playground/course-playground'
module.exports={games,keys,route,entry:id=>`${route}?game=${encodeURIComponent(id)}`}
