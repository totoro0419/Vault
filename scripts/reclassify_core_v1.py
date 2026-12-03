import csv,json,re,collections,pathlib,subprocess
from pathlib import Path
P=Path("data/reclassification");P.mkdir(exist_ok=True)
def load(p):return json.loads(Path(p).read_text())
def gitfile(p):return json.loads(subprocess.check_output(["git","show","origin/content/vocabulary-classification:"+p]))
old=gitfile("data/classification/vocabulary.json")
oldtax=gitfile("data/classification/taxonomy.json")
manifest=load("content/core-images/manifest.json")
cores={}
for f in manifest["files"]:
    data=load(f)
    if isinstance(data,dict):data=data.get("words",data.get("entries",data.get("items")))
    for x in data:
        k=(x["section"],int(x["id"]))
        assert k not in cores,k
        cores[k]=x
assert len(cores)==len(old)==3016
spec="""verb
存在・時間:存在|出現|消滅|開始|継続|終了
移動・位置:接近|離脱|進行|到達|通過|方向転換|配置
力・作用:押す|引く|保持|解放|接触|抵抗
形成・変化:生成|破壊|変形|増減|発達|改善|悪化
構造・関係:結合|分離|包含|構成|対応|置換
所有・移転:獲得|所有|喪失|授受|交換|供給
因果・制御:誘発|促進|抑制|許可|強制|保護|管理
認識・思考:知覚|認識|記憶|理解|推論|判断|識別
情報・伝達:表現|伝達|説明|質問|要求|主張|応答
心理・意志:感情|欲求|好悪|意図|選択|決意
行為・達成:試行|実行|利用|対処|努力|達成|失敗
生命・身体:生命維持|生理|身体動作|摂取|回復
noun
人間・生命:人物|集団|生物|身体|器官|生命活動
物体・物質:物質|材料|道具|機器|人工物|容器
自然・環境:地形|水域|気象|宇宙|自然現象
時間・空間:時点|期間|順序|場所|方向|境界
数量・構造:数|量|尺度|部分|全体|構成|種類
性質・状態:特徴|能力|状態|程度|差異
関係・仕組み:関係|規則|体系|制度|組織
作用・変化:行為|過程|移動|変化|発生|消滅
因果・目的:原因|結果|条件|目的|手段|障害
認識・知識:知識|概念|思想|判断|根拠|理解
情報・表現:言語|情報|記録|伝達|作品
心理・価値:感情|意志|欲求|価値|評価
社会・生活:文化|教育|経済|政治|法律|生活
adjective
物理的性質:形状|大きさ|材質|色|温度|感触
時間・空間的性質:新旧|持続|速度|位置|方向|距離
数量・程度:多寡|強弱|過不足|完全性
構造・関係:同異|類似|独立|依存|包含|対応
状態・機能:安定性|活動性|能力|利用可能性|健康
認識・判断:真偽|確実性|明確さ|可能性|必然性
心理・性格:感情|意欲|態度|性格|知性
価値・評価:善悪|重要性|難易度|適切性|魅力|危険性
属性・所属:出自|所属|専門領域|社会的属性
adverb
時間:時点|頻度|継続|順序
空間:位置|方向|距離
様態:方法|速度|態度
程度・範囲:強調|弱化|数量|限定|焦点
判断:確実性|推量|評価
論理・談話:追加|対比|因果|結論|言い換え
疑問・関係:疑問|関係|指示
preposition
空間的関係:位置|接触|包含|起点|経路|到達点
時間的関係:時点|期間|前後
抽象的関係:対象|手段|原因|目的|比較|付帯
conjunction
並列関係:追加|選択|対比
従属関係:時間|原因|結果|条件|目的|譲歩|比較
内容関係:命題|間接疑問
pronoun
指示・参照:人称|再帰|相互|指示|不定|疑問|関係
determiner
特定・数量:冠詞|指示|所有|数量|範囲
auxiliary
文法機能:時制|相|態|疑問|否定
意味機能:可能|推量|義務|許可|意志|仮定
numeral
数量・順序:基数|序数
interjection
感情・応答:感情表出|応答|挨拶
particle
文法機能:不定詞標識|否定|その他の文法機能"""
names={p["id"]:p["label"] for p in oldtax["parts_of_speech"]}
tax={"schema_version":2,"provisional":True,"sources":oldtax["sources"],"parts_of_speech":[]}
cats=[]
for line in spec.splitlines():
    if ":" not in line:
        pos=line; p={"id":pos,"label":names[pos],"groups":[]};tax["parts_of_speech"].append(p);continue
    gl,cl=line.split(":");gid=f'{pos}-{len(p["groups"])+1:02}'
    g={"id":gid,"label":gl,"categories":[]};p["groups"].append(g)
    for i,label in enumerate(cl.split("|"),1):
        c={"id":f"{gid}-{i:02}","label":label};g["categories"].append(c);cats.append(dict(c,pos=pos,group=gid,group_label=gl))
mapping="""nl:人物 集団
nm:人物 集団
nT:関係
nR:特徴 評価 価値
nN:文化
nM:思想 文化
no:制度 生活 障害
noF:状態 関係 価値
nn:場所 組織 政治
nW:制度 政治 組織
ns:規則 法律
nt:行為 障害 関係
nE:教育 知識
nr:人物 組織 行為
np:経済 量
nq:経済 人工物 行為
nh:身体 器官
nU:生命活動
ni:状態 生命活動
nj:状態 障害
njS:状態
nk:行為 手段 生活
nx:物質 材料
nV:人工物 生活 行為
nw:道具 人工物
nY:容器
nv:場所 人工物
nvP:場所 人工物
nu:移動 機器 過程
nZ:行為 生活
nd:地形 水域 場所
ne:気象 宇宙 自然現象
nf:生物
nfB:生物 部分 構成
ng:生物 材料
nO:自然現象 状態 障害
nc:物質 自然現象 量
nP:材料 道具 人工物
nPY:手段 過程 人工物
nF:知識 行為 根拠
nG:機器 情報
na:時点
naD:期間 順序
nb:場所 方向 境界
nQ:自然現象 特徴
nH:量 数
nhM:尺度 数
ny:部分 全体 構成
nI:特徴 種類 差異
nA:概念 根拠 判断 知識 理解 思想
nB:情報 伝達
nmD:記録
nC:言語
nD:作品
nz:欲求 意志 感情
nzA:感情
nX:感情 状態
nK:目的 結果 意志
nL:手段 過程 行為
nJ:変化 発生 原因 結果
nS:障害 条件
vf:知覚
vh:認識 記憶
vg:理解 判断 推論
vgP:推論
vI:識別 対応
vF:認識 判断
va:伝達 表現
vaS:表現
vd:説明 伝達
vb:要求
vc:主張 応答
ve:表現 応答
vC:表現
vR:表現
vu:感情 好悪
vv:誘発 感情
vvD:誘発 感情
vi:意図 欲求 試行
vy:結合 保護 対応
vN:対処 判断
vm:進行 通過 到達
vmF:離脱 到達
vG:方向転換 進行
vn:身体動作
vo:保持 押す 引く 接触
voU:利用 変形
vq:配置 包含
vt:生理 回復
vH:摂取 生命維持
vD:存在 出現 消滅
vM:開始 終了
vl:継続 保持 存在
vk:生成 変形
vE:改善 悪化 回復
vA:増減
vz:発達 出現 変形
vp:結合 分離 構成
vL:誘発 促進
vK:離脱 分離 解放
vj:実行 達成
vP:実行
vJ:対処 抵抗
vw:管理 許可 抑制 強制
vwL:管理 強制
vx:抵抗 保護 破壊
vr:獲得 所有 交換
vs:授受 供給
vB:交換 授受
aa:形状 大きさ
ab:多寡 大きさ
abP:多寡 過不足
ac:材質 感触 安定性
aE:色 形状
ad:温度 感触
af:位置 方向 距離
at:対応 依存
ay:安定性 活動性
aiL:速度
ae:新旧 持続
aq:所属 社会的属性
aqG:位置 出自
ar:出自 社会的属性
as:健康
aS:専門領域
aL:専門領域
ai:感情
ah:態度
aj:意欲 性格
ag:知性 能力
az:善悪
an:同異 類似
al:確実性 真偽
am:難易度 明確さ
av:真偽 明確さ
ak:重要性
au:適切性 利用可能性
aP:魅力
ao:善悪 魅力
ap:危険性 強弱
aw:強弱
ax:可能性 必然性
da:時点 順序
db:頻度 継続
dg:位置 方向
dc:強調 弱化 数量
dd:確実性 推量 評価
de:方法 速度 態度
di:疑問 関係
dh:限定 焦点 追加
df:因果 結論 対比 言い換え
p1:位置 接触 包含
p2:起点 経路
p0:到達点
p3:時点 期間 前後
p4:対象 手段 比較 原因 目的 付帯
c1:追加 選択
c2:条件
c3:対比 譲歩
c4:原因 結果 目的
c5:時間
c6:比較
c7:命題 間接疑問
r1:人称
r5:再帰
r3:指示
r4:疑問 関係
r2:不定
t1:冠詞
t3:指示 所有
t2:数量 範囲
m1:基数
m2:序数
x4:時制 相 態 疑問 否定
x1:可能 推量
x2:義務 許可
x3:意志 仮定
j1:応答 挨拶 感情表出
o1:不定詞標識
o2:否定"""
prefs={k:v.split() for k,v in (l.split(":") for l in mapping.splitlines())}
pat="""存在:存在|その場にある|そこにある|あり続け
出現:現れ|姿を見せ|浮かび出|生じ始
消滅:消え|なくな|滅び|絶え
開始:始め|始ま|着手
継続:続け|続く|持続|維持
終了:終え|終わ|停止|打ち切|やめ
接近:近づ|接近|寄り|近寄
離脱:離れ|離す|引き離|逃れ|去る|抜け出
進行:進む|進め|巡る|移動|歩く|走る
到達:到達|たどり着|届く|行き着
通過:通過|通り抜|横切|越える|経由
方向転換:向きを変|方向を変|曲が|反転|回転
配置:配置|位置に置|据え|並べ|立てかけ
押す:押し|押す|圧力|突く
引く:引き|引く|引っ張|引寄|牽引
保持:保持|保つ|握る|つかむ|抱える
解放:解放|自由に|放す|放つ|ほどく
接触:接触|触れ|触る|当たる|打つ
抵抗:抵抗|抗う|立ち向|逆ら|耐える
生成:作り出|生み出|生成|作る|産む|形成
破壊:壊|破壊|砕|潰|裂|損な
変形:形を変|変形|曲げ|折り|形づく|加工
増減:増え|増や|減ら|減る|拡大|縮小|高め|低め
発達:発達|成長|育つ|発展|成熟
改善:改善|良く|直す|修正|向上
悪化:悪化|悪く|劣化|衰え
結合:結び|つな|接合|合わせ|一体に|合流
分離:分け|切り離|分離|切り分|ばらばら|区切
包含:含む|内に|包み|覆う|取り囲|収め
構成:構成|組み立|組織化|成り立
対応:対応|合致|釣り合|一致|適合
置換:置き換|取り替|代わり|入れ替
獲得:得る|手に入|獲得|受け取|取り入
所有:所有|属する|持って|自分のもの
喪失:失う|失われ|手放
授受:渡す|与える|贈る|受け渡|送る
交換:交換|取引|売買|売る|買う
供給:供給|提供|補う|満たす
誘発:引き起こ|誘発|生じさせ|起こさせ|もたら
促進:促す|促進|速め|後押し|励ます
抑制:抑え|抑制|妨げ|阻む|制限
許可:許す|認める|許可|認可
強制:強制|強いる|従わせ|無理に
保護:守る|保護|防ぐ|かば
管理:管理|統制|制御|監督|支配|運営
知覚:見る|見える|見つめ|聞く|感じ取|嗅|味わ
認識:気づ|認識|意識|見いだ|知る
記憶:覚える|思い出|記憶|忘れ
理解:理解|把握|わかる|学ぶ|意味をつか
推論:推論|推測|予測|見通|推し量|仮定
判断:判断|吟味|評価|考慮|信じ|確かめ
識別:識別|区別|見分け|分類|違いを
表現:表す|表現|描|書く|声を|演じ|示す
伝達:伝える|伝達|知らせ|告げ|届け
説明:説明|明らかに|述べ|解き明か
質問:問う|質問|尋ね|聞き出
要求:要求|求める|頼む|命じ|勧め|指示
主張:主張|訴え|論じ|反対|断言
応答:応答|答える|返す|応じ
感情:感情|心が|心の|怒り|悲し|喜び|不安|恐れ|驚
欲求:欲|望む|欲し|願う
好悪:好む|嫌う|好き|嫌い|愛する
意図:意図|つもり|企て|目指|計画
選択:選ぶ|選び|選択
決意:決意|決心|覚悟|決める
試行:試す|試み|挑む
実行:行う|実行|実施|働く|活動|行動
利用:使う|利用|活用|用いる
対処:対処|処理|対応する|切り抜け
努力:努力|励む|努め|力を尽く
達成:達成|成し遂げ|成功|実現
失敗:失敗|しくじ|果たせ
生命維持:生き|生命|養う|育て
生理:呼吸|眠る|排出|血|体内|発汗
身体動作:身を|身体|体を|腕|脚|手足|姿勢|身振
摂取:食べ|飲む|摂取|口に
回復:回復|癒|治る|治す
人物:人物|人$|者$|役$|人間|担う人
集団:集団|仲間|一団|集まり|人々|家族
生物:生物|動物|植物|菌|鳥|魚|虫
身体:身体|体そのもの|肉体
器官:器官|臓器|体の部位|目$|耳$|骨|筋肉
生命活動:生命活動|呼吸|生理|成長|代謝|繁殖
物質:物質|元素|液体|気体|固体|化合物
材料:材料|素材|原料|木材|繊維
道具:道具|用具|器具
機器:機器|装置|機械|電気
人工物:人工物|製品|建物|衣服|構造物
容器:容器|入れ物|袋|箱|瓶
地形:地形|山|谷|斜面|陸地|地表|土壌
水域:水域|川|海|湖|池
気象:気象|天候|雨|雪|風|雲|気候
宇宙:宇宙|天体|星|惑星
自然現象:自然現象|光|音|熱|エネルギー|波|放射|災害
時点:時点|瞬間|時刻|日時|日$|その時|時期
期間:期間|時間の幅|間の長さ|継続時間|年月
順序:順序|順番|段階|前後|次
場所:場所|区域|領域|地点|土地|空間
方向:方向|方角|向き|方へ
境界:境界|端|縁|限界|外周|区切り
数:個数|数値|番号|数える|整数
量:分量|量|多さ|少なさ|総量|不足
尺度:尺度|単位|測定|基準量|度合い
部分:一部|部分|断片|断面
全体:全体|総体|全量
種類:種類|型|類型|分類|タイプ
特徴:特徴|性質|属性|特性
能力:能力|技能|力を持|できる力|才能
状態:状態|状況|ありさま|様子|調子
程度:程度|度合|強さ|深さ
差異:差異|違い|隔たり|差$
関係:関係|つながり|結びつき|相互
規則:規則|規範|決まり|ルール
体系:体系|仕組み|システム|構造
制度:制度|慣例|社会的な仕組み
組織:組織|機関|団体|会社|機構
行為:行為|行動|すること|活動
過程:過程|手順|プロセス|進行
移動:移動|移り|運搬|旅
変化:変化|変わり|変動
発生:発生|生まれ|出現
原因:原因|きっかけ|根本|理由
結果:結果|成果|帰結|生じたもの
条件:条件|前提|要件
目的:目的|目標|狙い|意図
手段:手段|方法|やり方
障害:障害|困難|妨げ|危険|問題
知識:知識|知っている|学識
概念:概念|観念|考え方|意味
思想:思想|信念|信仰|哲学
根拠:根拠|証拠|裏付け
言語:言語|言葉|単語|語句|文法
情報:情報|知らせ|内容|データ
記録:記録|文書|書物|書類|証明書
作品:作品|芸術|物語|楽曲|詩
意志:意志|意思|意向|決意
価値:価値|重要性|尊さ
評価:評価|評判|価値判断
文化:文化|慣習|伝統|儀式|宗教
教育:教育|学習|学校|授業
経済:経済|金融|金銭|貨幣|商業|取引|市場
政治:政治|統治|政府|国家|権力
法律:法律|法的|法令|権利|義務
生活:生活|暮らし|日常|習慣|余暇
形状:形|輪郭|平ら|丸|曲が|厚
大きさ:大き|小さ|広|狭|長さ|高さ|規模
材質:材質|素材|物質|固い|硬い
色:色|光|明る|暗い
温度:温度|熱|冷|暖|暑
感触:感触|柔ら|粗|滑ら|味|触
新旧:新し|古|以前|最近|若い
持続:持続|続|一時的|永久|長期
速度:速度|速|遅|迅速
位置:位置|場所|内側|外側|上部|下部|近く
距離:距離|離れ|遠い|近い
多寡:多い|少ない|豊富|希少|数が
強弱:強い|弱い|強さ|強度|激し
過不足:過剰|不足|余分|足り|十分
完全性:完全|すべて|全体|欠け|不完全
同異:同じ|異なる|違い|別の
類似:似|類似|共通
独立:独立|単独|自立|自由
依存:依存|頼|従属|基づ
安定性:安定|一定|揺ら|固定
活動性:活動|動く|活発|働く|静止
利用可能性:利用でき|使える|入手可能
健康:健康|病気|身体|健全
真偽:真実|偽|本物|真の|正し
確実性:確実|確か|間違いなく|確定
明確さ:明確|明らか|曖昧|はっきり
可能性:可能|あり得|できる|見込み
必然性:必然|避けられ|不可欠|必要
意欲:意欲|やる気|望む|熱心
態度:態度|振る舞|接する|向き合
性格:性格|性向|気質|人柄
知性:知性|賢|知的|愚か
善悪:善|悪|道徳|正義|公正
重要性:重要|大切|優先|重大
難易度:難|容易|簡単|複雑
適切性:適切|ふさわ|適合|相応
魅力:魅力|美しい|好ま|心地|快い
危険性:危険|安全|有害|脅威
出自:出身|由来|生まれ|国籍
所属:所属|属する|関する
専門領域:専門|科学|技術|医学|言語|物理|化学
社会的属性:社会|階級|身分|職業|公的
頻度:頻度|何度|繰り返|しばしば|常に
方法:方法|仕方|やり方|様に|ように
強調:強調|非常に|極め|とても|強め
弱化:少し|やや|弱め|ほぼ
数量:数量|数|量|割合
限定:限定|だけ|のみ|限る
焦点:焦点|特に|注目|こそ
推量:推量|おそらく|たぶん|見込み
追加:追加|加える|さらに|もまた|並べ
対比:対比|対照|一方|逆|しかし
因果:因果|理由|原因|そのため
結論:結論|したがって|結果として
言い換え:言い換|つまり|すなわち
疑問:疑問|問う|何|どの
指示:指示|指し示|その|この
起点:起点|出発|源|から
経路:経路|通って|沿って|通過
到達点:到達|向かう|行き先|先へ
前後:前後|より前|より後
対象:対象|向け|関する
比較:比較|比べ|同程度
付帯:伴う|一緒|付随
譲歩:譲歩|にもかかわらず|でも
命題:命題|内容|ことを
間接疑問:間接疑問|かどうか
人称:話し手|聞き手|第三者|人称
再帰:自身|自分自身
相互:互い|お互い
不定:不特定|何か|誰か
冠詞:特定|冠詞|一つの
範囲:範囲|全て|すべて|各
時制:時制|過去|未来|現在
相:進行|完了
態:受動|能動
否定:否定|ない|打ち消
可能:可能|できる
義務:義務|しなければ
仮定:仮定|もし
基数:個|数量|数
序数:番目|順番
感情表出:感情|驚|喜び
挨拶:挨拶|あいさつ
不定詞標識:不定詞
その他の文法機能:文法"""
patterns={k:re.compile(v) for k,v in (l.split(":",1) for l in pat.splitlines())}
exact={
"verb":{"pull":"引く","draw":"引く","drag":"引く","attract":"引く","extract":"引く","withdraw":"引く","push":"押す","approach":"接近","arrive":"到達","reach":"到達","depart":"離脱","remove":"分離","detach":"分離","separate":"分離","observe":"知覚","see":"知覚","look":"知覚","watch":"知覚","understand":"理解","grasp":"理解","comprehend":"理解","anticipate":"推論","foresee":"推論","consider":"判断","roam":"進行"},
"preposition":{"in":"包含","on":"接触","at":"位置","to":"到達点","from":"起点","through":"経路","along":"経路","into":"到達点","onto":"到達点","of":"対象","with":"付帯","by":"手段","for":"目的","during":"期間","since":"起点","until":"到達点","before":"前後","after":"前後","between":"位置","among":"包含","under":"位置","over":"位置","above":"位置","below":"位置","against":"接触","about":"対象","without":"付帯"},
"conjunction":{"and":"追加","or":"選択","but":"対比","if":"条件","unless":"条件","although":"譲歩","though":"譲歩","whereas":"対比","because":"原因","so":"結果","that":"命題","whether":"間接疑問","when":"時間","while":"時間"},
"adverb":{"thus":"結論","afterward(s)":"順序","however":"対比","therefore":"結論"},
"determiner":{"a":"冠詞","an":"冠詞","the":"冠詞","my":"所有","your":"所有","his":"所有","her":"所有","our":"所有","their":"所有"},
"auxiliary":{"can":"可能","could":"可能","may":"許可","might":"推量","must":"義務","should":"義務","will":"意志","would":"仮定","shall":"意志","be":"相","have":"相","do":"疑問"}}
bypos=collections.defaultdict(list)
for c in cats:bypos[c["pos"]].append(c)
oldpos={c["id"]:p["id"] for p in oldtax["parts_of_speech"] for g in p["groups"] for c in g["categories"]}
def choose(pos,core,previous,word):
    pref=prefs.get(previous,[])
    scored=[]
    for c in bypos[pos]:
        label=c["label"];matches=patterns.get(label,re.compile(re.escape(label))).findall(core)
        hit=sum(min(6,max(2,len(m))) for m in matches)+(4 if label in core else 0)
        prior=(4 if pref and pref[0]==label else 3 if label in pref else 0)
        manual=100 if exact.get(pos,{}).get(word)==label else 0
        scored.append((manual+hit+prior,hit,manual,c))
    scored.sort(key=lambda t:t[0],reverse=True)
    return scored[0],scored[1] if len(scored)>1 else (0,0,0,None)
original={}
for i,line in enumerate(Path("data/basic_wordlist.txt").read_text().splitlines(),1):
    num,word=line.split("\t",1);assert int(num)==i
    original["basic",i]=word
for i,line in enumerate(Path("data/wordlist.txt").read_text().splitlines(),1):original["main",i]=line
assert len(original)==3016 and set(original)==set(cores)
rows=[]
for x in old:
    k=(x["source"],x["source_id"]);cr=cores[k];word=x["headword"]
    assert original[k]==word==cr["word"],(k,original[k],word,cr["word"])
    cc=cr["cores"];assert cc and all(isinstance(t,str) and t.strip() for t in cc),k
    top,second=choose(x["part_of_speech"],cc[0],x["minor_category"],word)
    score,hit,manual,c=top
    method="explicit" if manual else "core_keyword" if hit else "legacy_fallback"
    sec=set()
    for oid in x["secondary_categories"]:
        t,_=choose(oldpos[oid]," ".join(cc),oid,word)
        if t[3]["id"]!=c["id"]:sec.add(t[3]["id"])
    for co in cc[1:]:
        t,_=choose(x["part_of_speech"],co,"",word)
        if t[1]>=5 and t[3]["id"]!=c["id"]:sec.add(t[3]["id"])
    rows.append(dict(source=k[0],source_id=k[1],headword=word,part_of_speech=x["part_of_speech"],major_category=c["group"],minor_category=c["id"],secondary_categories=sorted(sec),cores=cc,classification_method=method,review_recommended=method=="legacy_fallback" or score-second[0]<3 or len(cc)>1,old_minor_category=x["minor_category"],old_vault_order=x["vault_order"]))
idx={c["id"]:i for i,c in enumerate(cats)}
rows.sort(key=lambda x:(idx[x["minor_category"]],x["old_vault_order"]))
counts=collections.Counter()
for i,x in enumerate(rows,1):
    counts[x["minor_category"]]+=1;x["vault_order"]=i;x["category_order"]=counts[x["minor_category"]]
assert len({(x["source"],x["source_id"]) for x in rows})==3016
assert all(x["minor_category"] in idx and all(s in idx for s in x["secondary_categories"]) for x in rows)
report={"total":len(rows),"basic":sum(x["source"]=="basic" for x in rows),"main":sum(x["source"]=="main" for x in rows),"unique_ids":len({(x["source"],x["source_id"]) for x in rows}),"core_count":len(cores),"method_counts":dict(collections.Counter(x["classification_method"] for x in rows)),"review_recommended":sum(x["review_recommended"] for x in rows),"category_count":len(cats),"nonempty_categories":len(counts),"empty_categories":[c for c in cats if not counts[c["id"]]],"counts":dict(counts),"quality":"provisional rule-based core keyword assignment; old POS and prior-category fallback; no individual semantic validation"}
def dump(f,x): (P/f).write_text(json.dumps(x,ensure_ascii=False,indent=2)+"\n")
dump("taxonomy.json",tax);dump("validation.json",report)
(P/"vocabulary.json").write_text("[\n"+",\n".join(json.dumps(x,ensure_ascii=False,separators=(",",":")) for x in rows)+"\n]\n")
with (P/"vocabulary.csv").open("w",newline="",encoding="utf-8") as f:
    w=csv.DictWriter(f,fieldnames=list(rows[0]));w.writeheader();w.writerows({k:" | ".join(v) if isinstance(v,list) else v for k,v in x.items()} for x in rows)
md=["# Vault 再分類 暫定初版","全3016語。※は見直し推奨。意味上の個別確認は未実施。"]
for c in cats:
    md.append(f'\n### {names[c["pos"]]} / {c["group_label"]} / {c["label"]}（{counts[c["id"]]}語）')
    for x in rows:
        if x["minor_category"]==c["id"]:md.append(f'- {x["headword"]} [{x["source"]}:{x["source_id"]}] — '+ "／".join(x["cores"])+(" ※" if x["review_recommended"] else ""))
(P/"VOCABULARY.md").write_text("\n".join(md)+"\n")
(P/"README.md").write_text("""# コアイメージ基準の再分類（暫定初版）
全3016語。合意済みの3階層分類体系を維持（空分類も保持）。コアイメージ表現の規則照合、語別の明示判断、旧分類の補助を使用。品詞は旧分類を使用し、意味上の個別精査は未実施。review_recommended は優先再検討対象であり、それ以外も確定判定ではない。配列は新分類内で旧学習順を維持した暫定順。副分類は旧副分類と別コアの候補。合併・分割・再配列は後続工程。
- taxonomy.json：分類体系
- vocabulary.json / vocabulary.csv：全語の主分類・副分類・コア・元ID・判定方式
- VOCABULARY.md：分類別一覧
- validation.json：構造照合・集計
基本語はNGSL/NGSL-Sに由来。CC BY-SA 4.0の帰属・変更情報は data/SOURCES.md 参照。元リスト・コアは無変更。LEAP順は source=main、source_id 昇順。
""")
print(json.dumps({k:v for k,v in report.items() if k not in ("counts","empty_categories")},ensure_ascii=False))
