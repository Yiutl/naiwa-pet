from pathlib import Path as _Path
REPO = _Path(__file__).resolve().parents[1]
import json
L = []
def add(t, **k): L.append(dict(t=t, **k))
W='work'; Y='moyu'; O='off'
# ---- 上班（闲着冒一句）----
for t in ['上班。', '……在上班。别看我。', '今天已经赚了¥{earned}。继续。', '离下班还有{left}。忍。', '键盘声，挺好听。', '工位是我的家。……不是。',
          '我也在努力。努力站着。', '报告，奶蛙在岗。', '老板画的饼，我吃了。没饱。', '喝口水。', '这个需求，很需求。', '开会了吗。没开就好。',
          '一分钟¥{perMin}。在动。', '要不要摸会儿鱼。我什么都没说。', '你在忙。我在看你忙。', '加油。不加班的那种加油。', '今天进度{pct}。']:
    add(t, mode=W)
add('早。打工。', mode=W, part=['早上', '上午'])
add('上午的脑子，还没开机。', mode=W, part='上午')
add('下午了。眼皮好重。', mode=W, part='下午')
add('下午三点，最困。', mode=W, hour=[14, 16])
add('刚开工。赚了¥{earned}。不多。', mode=W, pct=[0, 0.1], w=1.5)
add('早饭钱，回本了。', mode=W, pct=[0.1, 0.2], w=1.5)
add('过半了。今天。', mode=W, pct=[0.5, 0.6], w=2)
add('最后一点了。撑住。', mode=W, pct=[0.9, 1.01], w=2)
add('还有{left}。收拾东西了吗。', mode=W, leftMin=[10, 30], w=2.5)
add('倒数。别接新活。', mode=W, leftMin=[0, 10], w=3)
add('快了快了。还有{left}。', mode=W, leftMin=[0, 30], w=2)
add('周一。不想说话。', mode=W, dow=1, w=2)
add('周三。一半了。', mode=W, dow=3)
add('周五。坚持住。', mode=W, dow=5, w=2)
add('周五下午，心已经下班了。', mode=W, dow=5, part=['下午', '傍晚'], w=3)
add('周末还上班？……抱抱。', mode=W, weekend=True, w=3)
add('夜班。辛苦了。我陪你。', mode=W, part=['深夜', '晚上'], w=3)
# ---- 摸鱼 ----
for t in ['嘘。在摸。', '摸了{moyu}，赚了¥{moyuEarned}。', '这{moyu}，老板买单。哟齁齁齁', '我把风。你继续。', '老板来了？！……没有。',
          '左边没人。右边没人。', '摸鱼的钱，最香。', '带薪发呆，是门艺术。', '嘘——有脚步声。……是我的。', '再摸五分钟。就五分钟。',
          '工作群在闪。别看。', '哟齁齁齁', '你摸鱼，我放哨。分工明确。', '摸鱼赚的¥{moyuEarned}，分我一半。', '屏幕切回去的快捷键，记得吗。']:
    add(t, mode=Y)
add('刚开摸。别慌。', mode=Y, moyuMin=[0, 3], w=2)
add('摸了{moyu}了。专业。', mode=Y, moyuMin=[30, 90], w=2)
add('{moyu}了。这已经是带薪休假。', mode=Y, moyuMin=[90, 100000], w=3)
add('快下班了还摸？……对，就该摸。', mode=Y, leftMin=[0, 30], w=2.5)
add('周五摸鱼，天经地义。', mode=Y, dow=5, w=2)
add('周一就开摸。有前途。', mode=Y, dow=1, w=2)
# ---- 下班 / 休息日 ----
for t in ['下班了。工资已到账（心里）。', '下班。人生开始。', '哟齁齁齁', '不上班的奶蛙，是快乐的奶蛙。', '躺。', '工作？什么工作。',
          '我宣布，今天结束了。', '自由。', '今天不想当人。当奶蛙。']:
    add(t, mode=O, status=['after', 'off', 'invalid', 'before'])
add('今天赚了¥{earned}。花掉。', mode=O, status='after', w=2)
add('{week}。不认识老板。', mode=O, weekend=True, w=2)
add('周末还开电脑？', mode=O, weekend=True, status='off', w=2)
add('今天休息。像一块年糕。', mode=O, status='off', w=1.5)
add('{time}了。睡吧。', mode=O, part='深夜', w=3)
add('熬夜会变成奶蛙。', mode=O, part='深夜', w=3)
add('还不睡？我先睡了。', mode=O, part='深夜', w=3)
add('屏幕太亮了。眼睛要。', mode=O, part='深夜', w=2)
add('晚上好。吃了吗。', mode=O, part='晚上', w=1.5)
add('晚饭吃什么。', mode=O, part=['傍晚', '晚上'], w=1.5)
add('周五晚上。哟齁齁齁', mode=O, dow=5, part=['傍晚', '晚上'], w=3)
add('周日晚上。……不想明天。', mode=O, dow=0, part=['傍晚', '晚上', '深夜'], w=3)
add('早。今天不上班？好。', mode=O, status='off', part='早上', w=2)
add('还有{untilStart}上班。再躺会儿。', mode=O, status='before', hour=[5, 24], w=3)
add('还没上班。不算我迟到。', mode=O, status='before', hour=[5, 24], w=1.5)
# 午休（模式算下班）
add('午休。饭呢。', mode=O, status='lunch', w=2)
add('吃饱了才有力气摸鱼。', mode=O, status='lunch', w=2)
add('午睡十分钟。不叫我也行。', mode=O, status='lunch', w=1.5)
add('午休不算钱。所以要吃好。', mode=O, status='lunch', w=1.5)
# ---- 点它 ----
for t in ['干嘛。', '嗯？', '……', '别戳。', '在。', '哟齁齁齁']:
    add(t, on='click')
add('点我不加工资。', on='click', mode=W)
add('嘘！小声点。', on='click', mode=Y)
add('下班了还点？行，陪你。', on='click', mode=O)
add('{time}了还不睡？', on='click', part='深夜', w=2)
# ---- 鼠标停在身上 ----
for t in ['看什么。', '……哦。', '盯。', '我也在看你。']:
    add(t, on='hover')
add('看我不如看文档。', on='hover', mode=W)
add('看我可以，别被老板看到。', on='hover', mode=Y)
# ---- 睡醒 / 梦话 ----
for t in ['！！谁。', '……没睡。在想事情。', '几点了。', '醒了。……没醒。']:
    add(t, on='wake')
add('梦里在上班。吓醒了。', on='wake', mode=W, w=2)
add('梦到摸鱼被抓。还好是梦。', on='wake', mode=Y, w=2)
add('下班了还叫醒我。', on='wake', mode=O)
for t in ['Zzz…', '……工资……', '……再睡五分钟……', '……饭……', '……别开会……', '……哟齁……']:
    add(t, on='sleep')
# ---- 模式切换 ----
for t in ['唉。上班了。', '开工。不想。', '又是打工的一天。']:
    add(t, on='enter:work')
add('周一。开工。唉。', on='enter:work', dow=1, w=2)
add('午休结束。……唉。', on='enter:work', hour=[12, 15], w=2)
for t in ['嘘。开摸。', '我把风。', '摸鱼模式，启动。']:
    add(t, on='enter:moyu')
for t in ['摸完了。装忙。', '收。', '好，继续假装上班。']:
    add(t, on='exit:moyu')
for t in ['下班！！哟齁齁齁', '下班了。工资已到账（心里）。', '跑了跑了。']:
    add(t, on='enter:off', status='after')
add('干饭。', on='enter:off', status='lunch', w=2)
add('午饭！', on='enter:off', status='lunch', w=2)
add('不是上班时间。摸什么鱼。', on='moyu:outside')
# ---- 撑伞 / 落地 / 把风 ----
for t in ['飘。', '伞是自己带的。', '慢慢落。']:
    add(t, on='float')
for t in ['落地。', '稳。']:
    add(t, on='land')
for t in ['左边，安全。', '右边，安全。', '老板来了？！……没有。']:
    add(t, on='lookout')
# ---- 1.4：下班倒计时 ----
for t in ['还有{left}。表呢。', '看表。还有{left}。', '收拾东西。还剩{left}。', '倒计时：{left}。', '再撑{left}。']:
    add(t, on='countdown', w=1)
add('{left}。电脑可以准备关了。', on='countdown', leftMin=[0, 12], w=2)
add('这时候来活的，我记住你了。', on='countdown', leftMin=[0, 15], w=2)
add('{left}后，我就是自由的奶蛙。', on='countdown', leftMin=[5, 30], w=2)
add('最后{left}。不看了，看也不会变快。……再看一眼。', on='countdown', leftMin=[0, 6], w=2.5)
add('快了快了！！', on='countdown', mode=Y, leftMin=[0, 10], w=2)
add('摸到下班，完美闭环。', on='countdown', mode=Y, w=2)
add('倒数！', on='countdown:final')
add('哟齁齁齁！！！下班！！！', on='countdown:zero')
# ---- 1.4：拖文件喂奶蛙 ----
add('吃这个？', on='eat:ask')
for t in ['嗯。嚼嚼。', '吧唧吧唧。', '有点硬。', '好吃。……大概。']:
    add(t, on='eat:chew')
for t in ['咳——！！', '太大了……噎……', '呃！卡住了——']:
    add(t, on='eat:choke')
add('已消化 {size}。', on='eat:burp', w=3)
add('嗝。已消化 {size}。', on='eat:burp', w=2)
add('{size}，下肚。回收站里能找回来。', on='eat:burp')
add('已消化 {size}。肚子里一共 {count} 样东西了。', on='eat:burp', belly=[2, 3], w=2)
add('这个我不吃。', on='eat:refuse')
add('文件还在，我什么都没吃。', on='eat:refuse')
# ---- 1.4：回收站肚子 ----
add('肚子里有点东西。', belly=1, mode=O, w=1)
add('肚子有点撑。回收站该倒了。', belly=2, w=1.5)
add('我肚子里有 {count} 样东西。右键「吐出来」。', belly=[2, 3], w=1.5)
add('撑……真的撑。快清回收站。', belly=3, w=3)
add('撑死奶蛙，不偿命。', belly=3, w=2)
add('别戳了，要吐了。', on='click', belly=3, w=5)
add('呜……肚子好胀。回收站该清了。', on='belly:hint', w=3)
add('肚子……满了。右键「吐出来」。', on='belly:hint')
add('肚子一下轻了。', on='belly:down')
add('又多了点东西。', on='belly:up')
for t in ['呕——。', '吐给你看。', '回收站在那边。']:
    add(t, on='belly:spit')
# ---- 1.4：日本法定假日 ----
add('今天是{holiday}，休息。', on='holiday', holiday=True, w=4)
add('{holiday}。不上班。哟齁齁齁', on='holiday', holiday=True, w=2)
add('今天是{holiday}，休息。奶蛙也休息。', on='holiday', holiday=True)
add('{holiday}也要躺平。', holiday=True, mode=O, w=2)
add('{holiday}快乐。', holiday=True, mode=O)
add('法定假日。老板管不着。', holiday=True, mode=O, w=2)
# ---- 1.4：衣柜 ----
for oid, ts in {'santa': ['圣诞快乐。帽子是借的。', '叮叮当当。', '圣诞老人的帽子，我戴更好看。'],
                'newyear': ['新年快乐。红包呢。', '正月。福。', '福字头巾，喜庆。'],
                'sakura': ['樱花开了。我也开了。', '花见。', '头上有花，心里也有。'],
                'straw': ['夏天。草帽。', '热。草帽救我。', '想吃西瓜。'],
                'halloween': ['不给糖，就捣蛋。', '南瓜头。奶蛙版。', '万圣节快乐。'],
                'cap': ['帽子，戴上了。']}.items():
    for t in ts:
        add(t, on='outfit', outfit=oid)
        add(t, outfit=oid, w=0.25)
add('衣柜清空了。光头奶蛙。', on='outfit', outfit='none')
json.dump({'version': 1, 'note': '奶蛙台词表。on=触发方式(idle/click/hover/wake/sleep/enter:*/exit:moyu/float/land/lookout)，其余字段都是条件；数值条件写成 [最小, 最大)。可放一份 naiwa-lines.json 到用户数据目录覆盖。', 'lines': L},
          open(str(REPO / 'src/shared/lines.json'), 'w'), ensure_ascii=False, indent=1)
print(len(L))
