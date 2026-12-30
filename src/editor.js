;(function(){
// Identifier index from https://help.tdx.com.cn/gspt/docs/markdown/redword/functionlist.html
const official=new Set(`ABS ACOS ACTINVOL ACTOUTVOL ADVANCE ALIGNRIGHT AMA AMO AMOUNT AND
ASIN ATAN AUTOFILTER AVEDEV AVGBIDPX AVGOFFERPX BACKSET BARSCOUNT BARSLAST BARSLASTCOUNT
BARSLASTS BARSNEXT BARSSINCE BARSSINCEN BARSTATUS BETA BETAEX BETAVALUE BETWEEN BIDCANCELVOL
BIDORDERVOL BLOCKSETNUM BUY BUYAVGPRICE BUYBARS BUYPOSITION BUYPRICE BUYPROFITLOSS BUYSHORT BUYSHORTBARS
BUYSHORTPRICE BUYSHORT_BUY BUYVOL C CALCSTOCKINDEX CANSELLGP CANUSEMONEY CANUSEPOSITION CAPITAL CEILING
CIRCLEDOT CLOSE CLOSEALLD CLOSEALLK CLOSEPROFIT CLOUDREF.T? CODE CODELIKE COLORSTICK CON2STR
CONST COS COST COSTEX COUNT COVAR CROSS CROSSDOT CURRBARSCOUNT CURRENTEQUITY
CUR_BUYORDER CUR_SELLORDER DATE DATETODAY DAY DAYSTOTODAY DAYTODATE DCLOSE DECLINE DEVSQ
DHIGH DIVFACTOR DLOW DMA DOPEN DOTLINE DOWNNDAY DPZSCODE DPZSNAME DRAWABOVE
DRAWBAND DRAWBMP DRAWGBK DRAWGBK_DIV DRAWICON DRAWKLINE DRAWLINE DRAWNULL DRAWNUMBER DRAWNUMBER_DIF
DRAWNUMBER_FIX DRAWRECTREL DRAWSL DRAWTEXT DRAWTEXT_FIX DTPRICE DVOL DYBLOCK DYNAINFO(10) DYNAINFO(100)
DYNAINFO(101) DYNAINFO(102) DYNAINFO(103) DYNAINFO(104) DYNAINFO(105) DYNAINFO(106) DYNAINFO(107) DYNAINFO(108) DYNAINFO(109) DYNAINFO(11)
DYNAINFO(110) DYNAINFO(111) DYNAINFO(117) DYNAINFO(118) DYNAINFO(119) DYNAINFO(12) DYNAINFO(13) DYNAINFO(14) DYNAINFO(15) DYNAINFO(16)
DYNAINFO(17) DYNAINFO(18) DYNAINFO(19) DYNAINFO(20) DYNAINFO(21) DYNAINFO(22) DYNAINFO(23) DYNAINFO(24) DYNAINFO(25) DYNAINFO(26)
DYNAINFO(27) DYNAINFO(28) DYNAINFO(29) DYNAINFO(3) DYNAINFO(30) DYNAINFO(31) DYNAINFO(34) DYNAINFO(35) DYNAINFO(36) DYNAINFO(37)
DYNAINFO(38) DYNAINFO(39) DYNAINFO(4) DYNAINFO(40) DYNAINFO(49) DYNAINFO(5) DYNAINFO(50) DYNAINFO(51) DYNAINFO(52) DYNAINFO(53)
DYNAINFO(54) DYNAINFO(55) DYNAINFO(57) DYNAINFO(58) DYNAINFO(59) DYNAINFO(6) DYNAINFO(60) DYNAINFO(61) DYNAINFO(62) DYNAINFO(63)
DYNAINFO(64) DYNAINFO(65) DYNAINFO(66) DYNAINFO(67) DYNAINFO(68) DYNAINFO(69) DYNAINFO(7) DYNAINFO(70) DYNAINFO(71) DYNAINFO(72)
DYNAINFO(73) DYNAINFO(74) DYNAINFO(75) DYNAINFO(76) DYNAINFO(77) DYNAINFO(78) DYNAINFO(79) DYNAINFO(8) DYNAINFO(80) DYNAINFO(81)
DYNAINFO(82) DYNAINFO(83) DYNAINFO(84) DYNAINFO(85) DYNAINFO(86) DYNAINFO(88) DYNAINFO(89) DYNAINFO(9) DYNAINFO(90) DYNAINFO(91)
DYNAINFO(92) DYNAINFO(93) DYNAINFO(94) DYNAINFO(95) DYNAINFO(96) DYNAINFO(99) EMA EVERY EXIST EXISTR
EXP EXPMA EXPMEMA EXTDATA_USER EXTERNSTR EXTERNVALUE FEERATE FGBKZSCODE FGBLOCK FGBLOCKNUM
FILTER FILTERX FINANCE(1) FINANCE(10) FINANCE(101) FINANCE(102) FINANCE(11) FINANCE(12) FINANCE(13) FINANCE(15)
FINANCE(16) FINANCE(17) FINANCE(18) FINANCE(19) FINANCE(2) FINANCE(20) FINANCE(21) FINANCE(22) FINANCE(23) FINANCE(24)
FINANCE(25) FINANCE(26) FINANCE(27) FINANCE(28) FINANCE(29) FINANCE(3) FINANCE(30) FINANCE(31) FINANCE(32) FINANCE(33)
FINANCE(34) FINANCE(35) FINANCE(36) FINANCE(37) FINANCE(38) FINANCE(39) FINANCE(4) FINANCE(40) FINANCE(41) FINANCE(42)
FINANCE(43) FINANCE(44) FINANCE(45) FINANCE(46) FINANCE(47) FINANCE(48) FINANCE(49) FINANCE(5) FINANCE(50) FINANCE(51)
FINANCE(52) FINANCE(53) FINANCE(54) FINANCE(55) FINANCE(56) FINANCE(57) FINANCE(58) FINANCE(59) FINANCE(6) FINANCE(60)
FINANCE(61) FINANCE(62) FINANCE(63) FINANCE(64) FINANCE(65) FINANCE(66) FINANCE(67) FINANCE(68) FINANCE(69) FINANCE(7)
FINANCE(8) FINANCE(80) FINANCE(81) FINANCE(82) FINANCE(83) FINANCE(84) FINANCE(85) FINANCE(86) FINANCE(87) FINANCE(88)
FINANCE(89) FINANCE(9) FINANCE(90) FINANCE(91) FINANCE(99) FINDHIGH FINDHIGHBARS FINDLOW FINDLOWBARS FINDSTR
FLOOR FORCAST FRACPART FREEMONEY FROMOPEN GETNAMEOFCODE GNBKZSCODE GNBLOCK GNBLOCKNUM H
HHV HHVBARS HHVLLV HIGH HKSHORTVOL HOD HORCALC HOUR HQCRBK HYBLOCK
HYSJL HYSYL HYZSCODE HY_INDEXA HY_INDEXADV HY_INDEXC HY_INDEXDEC HY_INDEXH HY_INDEXL HY_INDEXO
HY_INDEXV IF IFC IFF IFN INBLOCK INDEXA INDEXADV INDEXC INDEXDEC
INDEXH INDEXL INDEXO INDEXV INSORT INSUM INTPART ISBUYORDER ISJYDATE ISLASTBAR
ISLASTBUY ISLASTBUYSHORT ISLASTSELL ISLASTSELLSHORT IST0CODE ISVALID IVOLAT L L2_AMO L2_VOL
L2_VOLNUM LARGEINTRDVOL LARGEOUTTRDVOL LARGETRDINNUM LARGETRDOUTNUM LAST LASTSIGNAL LEVEL1HYBLOCK LFS LINESTICK
LINETHICK LLV LLVBARS LN LOCALDAYNUM LOD LOG LONGCROSS LOW LOWRANGE
LWINNER MA MACHINEDATE MACHINEWEEK MAINBUSINESS MAINZSHQ MARGINRATE MAX MAX6 MEMA
MIN MIN1 MIN15 MIN30 MIN5 MIN6 MIN60 MINDIFF MINUTE MOD
MONTH MOREHYBLOCK MULAR MULTIPLIER NAMEINCLUDE NAMELIKE NDAY NEWSAR NODRAW NOFRAME
NOT NOTEXT O OFFERCANCELVOL OFFERORDERVOL OPEN OR ORDERBUY ORDERSELL PARTLINE
PEAK PEAKBARS PERIOD PLOYLINE POINTDOT POW PPART PREVIOUSEQUITY PROFITLOSS PWINNER
QHJSJ RAND RANGE REF REFDATE REFV REFX REFXV RELATE REVERSE
RGB ROUND ROUND2 SAFESCORE SAR SARTURN SEASON SECTOTIME SELL SELLAVGPRICE
SELLBARS SELLPOSITION SELLPRICE SELLPROFITLOSS SELLSHORT SELLSHORTBARS SELLSHORTPRICE SELLVOL SELL_SELLSHORT SETCODE
SGN SHAPE_LONG SHAPE_MID SHAPE_SHORT SIGN SIGNALS_QS SIGNALS_SYS SIGNALS_USER SIN SLOPE
SMA SPLIT SPLITBARS SQRT STD STDDEV STDP STICK STICKLINE STKNAME
STR2CON STRCAT STRCAT6 STRCMP STRLEN STRSPACE SUBSTR SUM SUMBARS SUMBARSX
TAN TDXDLL1 TDXDLL10 TDXDLL2 TDXDLL3 TDXDLL4 TDXDLL5 TDXDLL6 TDXDLL7 TDXDLL8
TDXDLL9 TESTSKIP TFILT TFILTER TIME TIME2 TIMETOSEC TMA TODAYBUY TODAYSELL
TOKENWORD TOPRANGE TOTALAVGPRICE TOTALBARSCOUNT TOTALCAPITAL TOTALFZNUM TOTALHQINFO TOTALMARGIN TOTALMMORAMO TOTALMMPAMO
TOTALPOSITION TQFLAG TR TRADEINNUM TRADENUM TRADEOUTNUM TROUGH TROUGHBARS TTFILTER UNDERCODE
UNDERLYC UPDOWN UPNDAY USEDDATANUM USERFUNC0 USERFUNC1 USERFUNC2 USERFUNC3 USERFUNC4 V
VALUEWHEN VAR VAR2STR VARCAT VARCAT6 VARP VOL VOLINSTK VOLSTICK WEEK
WEEKDAY WEEKOFYEAR WINNER WMA XMA YEAR ZDBLOCK ZDBLOCKNUM ZHBLOCK ZHBLOCKNUM
ZIG ZIGA ZSBLOCK ZSBLOCKNUM ZSTJJ ZTPRICE`.split(/\s+/))
const functions={
 DRAWABOVE:['','文字与图标在指定位置上方'],NOFRAME:['','隐藏信号文字背景'],
 FROMOPEN:['','以快照时间计算开盘分钟数，午休暂停'],
 BLOCKSETNUM:['板块名称','仅自选股或 MY.分组名，图表末根'],
 HORCALC:['板块,数据项,方式,权重','自选股或 MY.分组名，100–106，平均仅等权 2'],
 INSUM:['板块,指标,输出,方式','分组内 MA、KDJ、MACD 输出统计，末根'],
 INSORT:['板块,指标,输出,方式','分组内指标排名，0 降序，1 升序'],
 PLOYLINE:['条件,价格','连接相邻条件点，历史可能重绘'],POLYLINE:['条件,价格','连接相邻条件点，历史可能重绘'],
 NOTEXT:['','输出名前缀，隐藏图例读数'],
 ALIGNRIGHT:['X','有效序列右对齐'],REFXV:['X,N','向后引用并平滑'],XMA:['X,N','向未来偏移半个窗口，尾部留空'],
 IFC:['条件,A,B','按末根条件选择整条序列，两支均计算'],TFILT:['X,D1,M1,D2,M2','只保留日期与时间区间内的数据'],
 TTFILTER:['买开,卖平,卖开,买平,模式','多空配对，0 全部，1–4 指定方向'],
 BETA:['N','相对基准指数的收益贝塔'],BETAEX:['X,Y,N','协方差除以 Y 方差'],
 SAR:['N,S,M','抛物转向，步长与上限为百分数'],SARTURN:['N,S,M','向上 1，向下 -1，未转向 0'],
 ZIG:['K,N','按百分比转向，K 为 0–3'],ZIGA:['K,X','按绝对价差转向，K 为 0–3'],
 PEAKBARS:['K,N,M','距第 M 个波峰的周期数'],TROUGHBARS:['K,N,M','距第 M 个波谷的周期数'],
 WEEKOFYEAR:['','ISO 周序号'],CODE:['','A 股代码'],STKNAME:['','当前 A 股名称'],SETCODE:['','深 0、沪 1、京 2'],
 NULLIF:["X,Y","相等时返回空值，否则取 X"],
 ISNULL:["X","空值返回 1"],
 IFNULL:["X,Y","空值取 Y"],
 IFERROR:["X,Y","无效数值取 Y，不忽略语法错误"],
 NZ:["X[,Y]","空值取 Y，默认 0"],
 NVL:["X,Y","空值取 Y"],
 COALESCE:["X,Y,…","第一个非空值"],
 SGN:["X","符号值"],
 STRSPACE:["文本","追加一个空格"],
 HOD:["X,N","当前值从高到低的名次"],
 LOD:["X,N","当前值从低到高的名次"],
 TOPRANGE:["X","连续最高的周期数"],
 LOWRANGE:["X","连续最低的周期数"],
 FINDHIGH:["X,N,M,T","N 周期前 M 根中第 T 高值"],
 FINDLOW:["X,N,M,T","N 周期前 M 根中第 T 低值"],
 FINDHIGHBARS:["X,N,M,T","距第 T 高值的周期数"],
 FINDLOWBARS:["X,N,M,T","距第 T 低值的周期数"],
 HHVLLV:["X,T,N1,N2","区间极值，0 最高、1 最低"],
 MULAR:["X,N","滚动累乘，0 为累计"],
 REFV:["X,N","平滑引用前值"],
 SUMBARSX:["X,A","累加达到 A 的周期数，不足留空"],
 EXPMEMA:["X,N","满 N 个有效周期后显示 EMA"],
 AMA:["X,A","自适应均线，0 ≤ A < 1"],
 STDDEV:["X,N","按样本标准差计算"],
 DATETODAY:["日期","从 1990-12-19 起的天数"],
 DAYTODATE:["天数","转换为通达信日期"],
 TIMETOSEC:["HHMMSS","时分秒转秒数"],
 SECTOTIME:["秒数","秒数转时分秒"],
 NAMEINCLUDE:["字符串","当前 A 股名称包含指定文本"],
 REFDATE:["X,日期","引用指定日期的值，仅图表"],
 TOTALBARSCOUNT:["","样本总周期数，仅图表"],
 CURRBARSCOUNT:["","距末根的周期数，末根为 1，选股限竞价分支"],

 NAMELIKE:['名称前缀','当前 A 股名称匹配'],CODELIKE:['代码前缀','A 股代码匹配'],DYNAINFO:['编号','快照字段限末根，8、15、37 按日线取值'],GPJYVALUE:['25,1,0','近五日 09:30 分时成交量（手）'],PERIOD:['','A 股日线为 5'],
 DARKFLOW:['','A 股日线暗盘资金（元），近 5 个交易日，盘后发布'],LIGHTFLOW:['','A 股日线明盘资金（元），近 5 个交易日，盘后发布'],
 BARSTATUS:['','首根 1、末根 2、其他 0'],DCLOSE:['','以当前周期收盘价近似'],BARSNEXT:['条件','到下次成立的周期数，仅图表'],REFX:['X,N','引用未来 N 周期，仅图表'],
 PEAK:['K,N,M','第 M 个波峰，历史会重绘'],TROUGH:['K,N,M','第 M 个波谷，历史会重绘'],
 FILTERX:['条件,N','反向过滤，仅图表，历史会重绘'],TFILTER:['买,卖,模式','交替过滤，0 双向、1 买、2 卖'],
 DRAWNUMBER_FIX:['条件,X,Y,对齐,数值','固定位置显示数字'],PARTLINE:['数值,颜色,方向','分段变色线，方向 0 或 1'],DRAWSL:['条件,价格,斜率,长度,方向','绘制斜线，方向 0 右 1 左 2 双向'],
 DRAWRECTREL:['左,上,右,下,颜色','按千分比绘制矩形'],DRAWGBK:['条件,颜色1,颜色2,方向,0,0','透明渐变背景，不支持图片'],
 LWINNER:['N,价格','最近 N 日换手筹码获利比例估算'],PWINNER:['N,价格','按 N 日前筹码分布估算获利比例'],
 COSTEX:['价格一,价格二','两价之间筹码加权平均成本估算'],
 WD_MAINNET:['','主力净额（元）'],WD_XLNET:['','超大单净额（元）'],WD_LNET:['','大单净额（元）'],
 WD_MNET:['','中单净额（元）'],WD_SNET:['','小单净额（元）'],
 WINNER:['价格','估算获利比例，需日线换手率'],COST:['百分位','估算持仓成本，0 至 100'],
 INDEXC:['','大盘收盘价'],INDEXO:['','大盘开盘价'],INDEXH:['','大盘最高价'],INDEXL:['','大盘最低价'],INDEXV:['','大盘成交量，股'],INDEXA:['','大盘成交额，元'],
 AMOUNT:['','成交额，元'],AMO:['','成交额，元'],CAPITAL:['','估算流通股本，手，仅末根'],TOTALCAPITAL:['','估算总股本，手，仅末根'],
 INBLOCK:['板块名称','交易板块按证券代码识别，ST 和行业限图表'],FINANCE:['编号','财报编号与数据依赖详见函数兼容库'],HYBLOCK:['','行业名称，限图表'],
 STRCAT:['A,B','拼接文字'],STRCAT6:['A,B,C,D,E,F','拼接六段文字'],VARCAT:['A,B','拼接文字序列'],VARCAT6:['A,B,C,D,E,F','拼接六段文字序列'],
 CON2STR:['X,N','转为保留 N 位小数的文字'],VAR2STR:['X,N','数值序列转文字'],STR2CON:['文字','文字转数字'],STRLEN:['文字','字符数'],SUBSTR:['文字,位置,长度','截取文字，从 1 开始'],STRCMP:['A,B','文字相等'],FINDSTR:['文字,子串','是否包含子串'],

 EXPMA:['X,N','指数平均，与 EMA 同义'],MEMA:['X,N','平滑均线，权重 1/N'],TMA:['X,A,B','前值乘 A 加当前值乘 B'],
 TR:['','真实波幅'],DATE:['','年月日减去 19000000'],YEAR:['','年份'],MONTH:['','月份'],DAY:['','日'],WEEKDAY:['','星期，周日为 0'],
 TIME:['','分钟线时分'],TIME2:['','分钟线时分秒'],HOUR:['','小时'],MINUTE:['','分钟'],
 UPDOWN:['X','与前值比较，升 1 平 0 降 -1'],UPNDAY:['X,N','连续上涨 N 次（支持动态周期）'],DOWNNDAY:['X,N','连续下降 N 次（支持动态周期）'],NDAY:['X,Y,N','连续 N 根 X 大于 Y（支持动态周期）'],
 EXISTR:['条件,A,B','前 A 至 B 根内曾成立（支持动态偏移）'],LAST:['条件,A,B','前 A 至 B 根持续成立（支持动态偏移）'],BARSLASTS:['条件,N','距倒数第 N 次成立'],BARSSINCEN:['条件,N','距窗口内首次成立（支持动态周期）'],
 IFF:['条件,A,B','同 IF'],IFN:['条件,A,B','真取 B，假取 A'],ISVALID:['X','是否为有效数字'],
 RANGE:['X,A,B','严格满足 A < X < B'],BETWEEN:['X,A,B','在两端点之间，含端点'],
 ZTPRICE:['参考价,比例','涨停价，按分取整'],DTPRICE:['参考价,比例','跌停价，按分取整'],
 MAX6:['A,B,C,D,E,F','六项最大值'],MIN6:['A,B,C,D,E,F','六项最小值'],
 SLOPE:['X,N','线性回归斜率'],FORCAST:['X,N','回归线当前拟合值'],AVEDEV:['X,N','平均绝对偏差'],DEVSQ:['X,N','离均差平方和'],
 COVAR:['X,Y,N','总体协方差'],RELATE:['X,Y,N','相关系数'],
 ROUND2:['X,N','保留 N 位小数'],MOD:['X,Y','除法余数'],FRACPART:['X','小数部分'],REVERSE:['X','相反数'],
 SIN:['X','正弦'],COS:['X','余弦'],TAN:['X','正切'],ASIN:['X','反正弦'],ACOS:['X','反余弦'],ATAN:['X','反正切'],
 MA:['X,N','简单移动平均'],EMA:['X,N','指数移动平均，零周期按 1 期兼容'],SMA:['X,N,M','加权移动平均'],
 REF:['X,N','前 N 根的值'],HHV:['X,N','区间最高值'],LLV:['X,N','区间最低值'],SUM:['X,N','区间求和'],
 CONST:['X','末值回填，可能重绘'],BACKSET:['条件,N','向前回填 N 根，可能重绘'],FILTER:['条件,N','过滤后续 N 根信号'],
 SUMBARS:['X,A','向前累计达到 A 的周期数'],BARSSINCE:['条件','距首次成立的周期数'],
 DRAWLINE:['条件1,价格1,条件2,价格2,延长','两点连线，可能重绘'],DRAWBAND:['A,颜色1,B,颜色2','绘制色带'],
 DRAWNUMBER:['条件,位置,数值','数字标记'],DRAWKLINE:['H,O,L,C','绘制 K 线'],RGB:['R,G,B','色带颜色'],
 DRAWTEXT_FIX:["条件,X,Y,对齐,'文字'",'相对坐标固定文字'],
 EVERY:['条件,N','连续 N 根成立'],EXIST:['条件,N','最近 N 根内曾成立（支持动态周期）'],LONGCROSS:['A,B,N','连续低于后上穿（支持动态周期）'],
 VALUEWHEN:['条件,X','上次成立时的数值'],BARSCOUNT:['X','首个有效值以来的周期数'],BARSLASTCOUNT:['条件','连续成立次数'],
 STD:['X,N','样本标准差'],STDP:['X,N','总体标准差'],VAR:['X,N','样本方差'],VARP:['X,N','总体方差'],WMA:['X,N','线性加权平均'],DMA:['X,A','动态移动平均，权重 0 至 1'],
 SQRT:['X','平方根'],POW:['X,Y','乘方'],LN:['X','自然对数'],LOG:['X','常用对数'],EXP:['X','指数函数'],INTPART:['X','截取整数部分'],ROUND:['X','四舍五入'],CEILING:['X','向上取整'],FLOOR:['X','向下取整'],SIGN:['X','符号'],
 HHVBARS:['X,N','距最近最高值的周期数'],LLVBARS:['X,N','距最近最低值的周期数'],
 COUNT:['条件,N','条件成立次数'],BARSLAST:['条件','距上次成立的周期数'],CROSS:['A,B','A 上穿 B'],
 IF:['条件,A,B','条件选择'],ABS:['X','绝对值'],MIN:['A,B','较小值'],MAX:['A,B','较大值'],NOT:['条件','逻辑非'],
 DRAWTEXT:["条件,价格,'文字'",'文字标记'],DRAWICON:['条件,价格,编号','编号 1–49，部分使用近似符号'],STICKLINE:['条件,A,B,宽度,空心','宽度 -1 为细线，或 0–10（可用 1.8），0 实心 / 1 空心']
}
function lex(source){
 const items=[]
 for(const m of source.matchAll(/\{[^}]*\}?|"[^"\n]*"|'[^'\n]*'?|[a-zA-Z_\u4e00-\u9fff【】▲▼◆★][a-zA-Z0-9_\u4e00-\u9fff【】▲▼◆★]*|\d+(?:\.\d+)?|\.\d+|:=|>=|<=|<>|!=|==|&&|\|\||\s+|./gu)){
   const word=m[0],key=word.toUpperCase()
   const type=word.startsWith('{')?'comment':(word.startsWith("'")||word.startsWith('"'))?'string':Object.hasOwn(functions,key)?'fn':
    /^(O|H|L|C|V|OPEN|HIGH|LOW|CLOSE|VOL|DRAWNULL|AND|OR)$/.test(key)?'field':
    /^(COLOR\w+|LINETHICK\d|NODRAW|STICK)$/.test(key)?'style':/^[.\d]/.test(word)?'number':''
   items.push({word,type,start:m.index})
 }
 return items
}
function completions(source,pos,manual){
 const before=source.slice(0,pos)
 if(/\{[^}]*$/.test(before)||((before.split('\n').at(-1).match(/'/g)||[]).length%2))return []
 const prefix=before.match(/[a-zA-Z_0-9\u4e00-\u9fff【】▲▼◆★]+$/)?.[0]||''
 if(!prefix&&!manual)return []
 return Object.keys(functions).filter(k=>k.startsWith(prefix.toUpperCase())).map(k=>({key:k,start:pos-prefix.length}))
}
// Binary fingerprints identify observed layouts only. Names come from the filename.
function inspectFormula(filename,bytes){
 const name=filename.replace(/\.[^.]+$/,'')
 const tn6=/\.tn6$/i.test(filename)
 const hex=Array.from(bytes.slice(0,48),x=>x.toString(16).padStart(2,'0')).join('')
 const families={'88515b5909f04dae':'A','3f8a19976da13614':'B','a097bc1eb60c00aa':'C'}
 const family=families[hex.slice(0,16)]
 const marker='00f736f388946906'
 if(tn6&&family){
   if(bytes.length<48||bytes.length%8||hex.slice(32,48)!==marker||hex.slice(64)!==marker.repeat(2))throw Error('文件不完整或变体不受支持')
   return {name,family,size:bytes.length,source:null}
 }
 if(!bytes.length||bytes.length>48000)throw Error('文本为空或超过 48 KB')
 let source
 try{
   if(bytes[0]===255&&bytes[1]===254)source=new TextDecoder('utf-16le',{fatal:true}).decode(bytes)
   else if(bytes[0]===254&&bytes[1]===255)source=new TextDecoder('utf-16be',{fatal:true}).decode(bytes)
   else try{source=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
   catch{source=new TextDecoder('gb18030',{fatal:true}).decode(bytes)}
 }catch{throw Error('不支持的二进制文件或文本编码')}
 if(!source.trim()||/[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(source))throw Error('无法识别为公式文本')
 if(tn6&&!/[:：]|(?:STICKLINE|DRAWICON|DRAWTEXT)\s*\(/i.test(source))throw Error('未知 TN6 格式')
 return {name,source,size:bytes.length}
}
const restricted=new Set('ZIG ZIGA PEAKBARS TROUGHBARS XMA REFXV ALIGNRIGHT IFC TOTALBARSCOUNT REFDATE BARSTATUS PEAK TROUGH BARSNEXT REFX CONST BACKSET FILTERX DRAWLINE PLOYLINE POLYLINE ISLASTBAR CURRBARSCOUNT'.split(' '))
const basic=new Set('OPEN HIGH LOW CLOSE VOL O H L C V DRAWNULL COLORSTICK VOLSTICK LINESTICK CROSSDOT CIRCLEDOT POINTDOT DOTLINE NODRAW STICK LINETHICK AND OR NOT'.split(' '))
// The official index includes punctuation and parameterized field numbers.
// Keep syntax separate from callable functions and local extensions.
const syntax=new Set('# + - * / < > <= >= = == != <> && | $ ( ) , : := " . ; {'.split(' '))
const currentField=/^DYNAINFO\((3|4|5|6|7|10|11|12|13|14|17|20|21|22|23|58|59)\)$/
const chartFields=new Set(['FROMOPEN','BLOCKSETNUM','HORCALC','INSUM','INSORT'])
const financeHints={
 2:'交易所编号',36:'股东权益比估算 %',40:'不复权流通市值估算（元）',
 9:'资产负债率%',11:'流动资产',13:'无形资产',15:'流动负债',16:'少数股东权益',17:'资本公积金',18:'每股公积金估算',
 31:'未分配利润',32:'每股未分配利润估算',
 10:'总资产',12:'固定资产',19:'股东权益',22:'应收账款',24:'投资收益',25:'经营现金流量净额',26:'现金及现金等价物净增加额',
 27:'存货',28:'利润总额',29:'税后利润估算',37:'报告季度',
 1:'总股本（股）',3:'A 股板块类型',7:'流通 A 股（股）',20:'营业收入',21:'营业成本',23:'营业利润',
 30:'归母净利润',33:'年化每股收益估算',34:'每股净资产',38:'基本每股收益',43:'利润同比',44:'营收同比',46:'自由流通股本'
}
function groupOf(name){
 if(syntax.has(name)||['||','AND','OR','NOT'].includes(name))return '语法与运算'
 if(/^FINANCE|^FINVALUE|^FINONE|CAPITAL|^GPJY|^DYNAINFO/.test(name))return '财务与动态行情'
 if(/WINNER|COST|FLOW|^WD_.*NET|^L2_|^LEVEL2|^BID|^ASK/.test(name))return '筹码与资金'
 if(/^DRAW|STICK|COLOR|DOT|LINETHICK|NODRAW|^RGB/.test(name))return '绘图与样式'
 if(/^(INDEX|OPEN|CLOSE|HIGH|LOW|VOL|AMOUNT|AMO|[OHLCV]$)|BLOCK|CODE|NAME/.test(name))return '行情与证券'
 if(/DATE|TIME|DAY|YEAR|WEEK|MONTH|PERIOD|HOUR|MINUTE/.test(name))return '时间与周期'
 if(/STR|CON2/.test(name))return '字符串'
 return '计算与其他'
}
function catalog(){
 const names=new Set([...official,...Object.keys(functions),...basic,...syntax,'||','VOLUME',...Object.keys(financeHints).map(n=>'FINANCE('+n+')')])
 return [...names].sort().map(name=>{
   const def=Object.hasOwn(functions,name)?functions[name]:null
   let status='未支持',desc=def?.[1]||'尚未实现'
   if(syntax.has(name)||name==='||'){
     status=['$','|'].includes(name)?'未支持':['.','#','"'].includes(name)?'有限支持':'已接入'
     desc=status==='未支持'?'尚未实现':status==='有限支持'?'仅支持部分指标与周期引用':'公式语法符号'
   }else if(name==='VOLUME'){status='已接入';desc='成交量'}
   else if(name==='CLOUDREF.T?'){status='缺少数据';desc='未接入云端引用'}
   else if(['GNBLOCK','DYBLOCK','FGBLOCK','ZDBLOCK'].includes(name)){status='缺少数据';desc='识别字段，缺少板块信息时文字留空'}
   else if(['COSTEX','LWINNER','PWINNER'].includes(name))status='近似支持'
   else if(restricted.has(name))status='重绘风险'
   else if(chartFields.has(name))status='依赖数据'
   else if(name==='DYNAINFO(37)'){status='近似支持';desc='逐日换手率换算'}
   else if(currentField.test(name)){status='依赖数据';desc='同日快照，仅图表末根'}
   else if(/^(FINANCE|DYNAINFO)\(/.test(name)){
     const ok=name.startsWith('FINANCE(')?Object.hasOwn(financeHints,name.slice(8,-1)):/^DYNAINFO\((8|15)\)$/.test(name)
     status=!ok?'缺少数据':/^FINANCE\((7|18|26|29|32|33|36|40)\)$/.test(name)?'近似支持':'依赖数据'
     desc=ok?(financeHints[name.slice(8,-1)]||functions.DYNAINFO[1]):'尚未接入该字段'
   }else if(def||basic.has(name)){
     if(!def)desc='行情字段、运算符或绘图样式'
     status=/^(COST|WINNER|DRAWGBK|DRAWICON|DRAWSL|SAR|SARTURN|TTFILTER|ZTPRICE|DTPRICE|DCLOSE)$/.test(name)?'近似支持':
       /^(WD_.*NET|PERIOD|DARKFLOW|LIGHTFLOW|INDEX.|BETA|AMO|AMOUNT|NAMELIKE|NAMEINCLUDE|CODELIKE|GPJYVALUE|DYNAINFO|FINANCE|INBLOCK|.*BLOCK|.*CAPITAL|SETCODE|STKNAME|CODE)$/.test(name)?'依赖数据':'已接入'
   }else if(/^(L2_|LEVEL2|FINANCE|DYNAINFO|GPJY|BID|ASK|HQ|EXTERN|ADVANCE|DECLINE)/.test(name)){
     status='缺少数据';desc='未接入对应数据'
   }
   return {name,status,desc,group:groupOf(name),args:def?.[0]||'',official:official.has(name)||syntax.has(name)}
 })
}
function localRepair(text){
 const protectedParts=[]
 let s=text.replace(/\{[^}]*\}|'[^'\n]*'|"[^"\n]*"|‘[^’\n]*’|“[^”\n]*”/g,x=>{
   if(/^'¡¾[\x20-\xff]+¡¿'$/.test(x)){
     try{x=new TextDecoder('gb18030',{fatal:true}).decode(Uint8Array.from(x,c=>c.charCodeAt(0)))}catch{}
   }
   if(x.startsWith('‘'))x="'"+x.slice(1,-1)+"'"
   if(x.startsWith('“'))x='"'+x.slice(1,-1)+'"'
   return '\u0001'+(protectedParts.push(x)-1)+'\u0002'
 })
 s=s.replace(/[，；：（）＋－＊／＝＜＞]/g,c=>String.fromCharCode(c.charCodeAt(0)-65248))
   .replace(/\\(?=[*<>]|[ \t]*(?:\r?\n|$))/g,'')
   .replace(/\b(IIF|CEIL|POWER)(?=\s*\()/gi,k=>({IIF:'IF',CEIL:'CEILING',POWER:'POW'})[k.toUpperCase()])
   .replace(/(\)|\bNODRAW|\bLINETHICK\d+|\bDOTLINE)[ \t]*(?=NODRAW\b|COLOR[A-Z0-9]+\b|LINETHICK\d+\b|DOTLINE\b)/gi,'$1,')
   .replace(/([\w)\u4e00-\u9fff】])[ \t]*(?=\r?\n[ \t]*(?:[\w\u4e00-\u9fff【】▲]+\s*:|(?:STICKLINE|DRAWICON|DRAWTEXT)\s*\())/gi,'$1;')
 s=s.split(';').map(x=>{
   const balance=(x.match(/\(/g)||[]).length-(x.match(/\)/g)||[]).length
   return balance===1?x.trimEnd()+')'+x.slice(x.trimEnd().length):x
 }).join(';')
 if(/[\w)\u4e00-\u9fff】]\s*$/.test(s))s=s.trimEnd()+';'+s.slice(s.trimEnd().length)
 return s.replace(/\u0001(\d+)\u0002/g,(_,i)=>protectedParts[i]??_)
}
function suggestPane(out,bars){return tdx.paneDrawings(out,bars)===out?'sub':'main'}
const supportByName=new Map(catalog().map(x=>[x.name,x]))
function inspectCompatibility(source){
 const tokens=lex(source).filter(t=>t.type!=='comment'&&t.word.trim())
 const items=new Map(),defined=new Set()
 let line=1,from=0,lineStart=0
 for(let i=0;i<tokens.length;i++){
   const {word,start}=tokens[i],name=word.toUpperCase(),next=tokens[i+1]?.word
   for(;from<start;from++)if(source[from]==='\n'){line++;lineStart=from+1}
   if(next===':='||next===':'){defined.add(name);continue}
   let field=name,end=start+word.length,entry=supportByName.get(name)
   if(next==='#'&&/^(O|OPEN|H|HIGH|L|LOW|C|CLOSE|V|VOL|VOLUME|AMO|AMOUNT)$/.test(name)&&tokens[i+2]){
     const last=tokens[i+2]
     field=name+'#'+last.word.toUpperCase()
     end=last.start+last.word.length
     const ref=globalThis.tdx?.periodReference('"'+field+'"')
     entry={status:ref?'有限支持':'未支持',desc:ref?.desc||'暂不支持此跨周期引用'}
     i+=2
   }else if(name.startsWith('"')){
     const custom=/^"([^".#]+)\.([^".#]+)"$/.exec(name)
     const ref=custom&&globalThis.lookupStudy?.(custom[1])?{desc:'本地指标互引，仅供图表使用'}:globalThis.tdx?.periodReference(name)
     entry={status:ref?'有限支持':'未支持',desc:ref?ref.desc+'，逐根试算':'暂不支持此跨周期引用'}
   }else{
     if(!/^[A-Z_][A-Z_0-9]*$/.test(name)||['AND','OR','NOTEXT'].includes(name))continue
     if(next!=='('&&(!entry||defined.has(name)||entry.args||basic.has(name)||name==='VOLUME'))continue
     if(['FINANCE','DYNAINFO'].includes(name)&&next==='('&&/^\d+$/.test(tokens[i+2]?.word)&&tokens[i+3]?.word===')'){
       field=name+'('+Number(tokens[i+2].word)+')'
       end=tokens[i+3].start+1
       entry=supportByName.get(field)||{status:'缺少数据',desc:'尚未接入该字段'}
     }
   }
   const location={start,length:end-start,line,column:start-lineStart+1}
   if(items.has(field)){items.get(field).locations.push(location);continue}
   let status=entry?.status||'未支持'
   if(name==='CURRBARSCOUNT'&&/GPJYVALUE|DYNAINFO/i.test(source))status='有限支持'
   else if(chartFields.has(field)||currentField.test(field)||status==='重绘风险'||['CAPITAL','TOTALCAPITAL','HYBLOCK'].includes(field))status='仅图表'
   else if(status==='依赖数据'||status==='近似支持')status='有限支持'
   items.set(field,{name:field,status,desc:entry?.desc||'暂未接入此函数',...location,locations:[location]})
 }
 return [...items.values()]
}
function dataHint(name,bars){
 const id=Number(/^FINANCE\((\d+)\)$/.exec(name)?.[1])
 const key=globalThis.tdx?.financeFields?.[id]
 if(key){
   const table=globalThis.tdx.financeTable(id)
   if(id===37&&bars.some(b=>b.tdxReport?.date))return ''
   if(!bars.some(b=>Number.isFinite(b[table]?.[key])))return '样本缺少对应财报字段，请加载 A 股日线并核对公告日期'
 }
 if((id===1||id===7||id===40)&&!bars.some(b=>b.tdxEquity?.[id===1?'total':'listed']>0))return '样本缺少已公告的股本变动记录'
 if(id===46&&!bars.some(b=>b.tdxFree>0))return '样本缺少已公告的自由流通股本'
 if(['GPJYVALUE','DYNAINFO(15)'].includes(name)&&!bars.some(b=>b.tdxOpen))return '样本缺少对应交易日的开盘竞价记录'
 if(['COST','WINNER','COSTEX','LWINNER','PWINNER'].includes(name)&&!bars.some(b=>Number.isFinite(b.turn)))return '筹码估算需要含换手率的不复权日线'
 if(['AMO','AMOUNT'].includes(name)&&!bars.some(b=>Number.isFinite(b.amount)))return '样本缺少逐根成交额'
 if(/^(INDEX[OHLCVA]|BETA)$/.test(name)&&!bars.some(b=>Number.isFinite(b.tdxIndex?.[name==='INDEXA'?'amount':name==='BETA'?'c':name.at(-1).toLowerCase()])))return '样本缺少同期指数行情'
 if(globalThis.tdx?.flowKeys?.[name]&&!bars.some(b=>Number.isFinite(b.tdxNet?.[tdx.flowKeys[name]])))return '样本缺少当日资金净额，请加载 A 股日线'
 if(['DARKFLOW','LIGHTFLOW'].includes(name)&&!bars.some(b=>Number.isFinite(b.tdxFlow?.[name==='DARKFLOW'?'dark':'light'])))return '样本缺少盘后资金数据'
 return ''
}
function readTable(bytes){
 let source
 try{source=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
 catch{source=new TextDecoder('gb18030',{fatal:true}).decode(bytes)}
 const rows=source.trim().split(/\r?\n/),sep=rows[0].includes('\t')?'\t':','
 const cells=row=>row.split(sep).map(v=>v.trim().replace(/^"([^"]*)"$/,'$1').trim())
 const [header,...labels]=cells(rows.shift())
 if(!/^(日期|时间|date|datetime)$/i.test(header)||!labels.length||labels.some(x=>!x)||new Set(labels).size!==labels.length)throw Error('首列需为日期，后续列使用唯一输出名')
 const expected=[],dates=new Set()
 for(const row of rows){
   const [raw,...values]=cells(row)
   const date=raw.replace(/^(\d{4})[/-]?(\d{2})[/-]?(\d{2})(.*)$/,'$1-$2-$3$4')
   if(!/^\d{4}-\d\d-\d\d( \d\d:\d\d(:\d\d)?)?$/.test(date)||dates.has(date)||values.length!==labels.length)throw Error('对照表日期重复或格式错误')
   dates.add(date)
   values.forEach((s,i)=>{
     if(!s||s==='--')return
     if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(s)||!Number.isFinite(+s))throw Error('样本对照数据无效')
     expected.push({date,label:labels[i],value:+s})
     if(expected.length>1000)throw Error('对照表需含 1 至 1000 个数值')
   })
 }
 if(!expected.length)throw Error('对照表需含 1 至 1000 个数值')
 return expected
}
function readCases(bytes){
 const list=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
 if(!Array.isArray(list)||!list.length||list.length>200)throw Error('样本包需包含 1 至 200 个公式')
 return list.map(item=>{
   const {name,source,expected,symbol,period,tolerance=0.0001}=item||{}
   if(typeof name!=='string'||!name.trim()||name.length>100||typeof source!=='string')throw Error('样本名称或源码无效')
   const text=inspectFormula(name+'.txt',new TextEncoder().encode(source))
   if(!Number.isFinite(tolerance)||tolerance<0||
      symbol!=null&&typeof symbol!=='string'||period!=null&&typeof period!=='string'||
      expected!==undefined&&(!Array.isArray(expected)||!expected.length||expected.length>1000||
      expected.some(p=>!p||typeof p.date!=='string'||!p.date||typeof p.label!=='string'||!p.label||!Number.isFinite(p.value))))throw Error('样本对照数据无效')
   return {...text,name:name.trim(),expected,symbol,period,tolerance}
 })
}
function comparePoints(lines,bars,item,symbol,period){
 const index=new Map(),outputs=new Map()
 bars.forEach((bar,i)=>index.set(bar.date,index.has(bar.date)?null:i))
 for(const line of lines)outputs.set(line.label,outputs.has(line.label)?null:line)
 const mismatch=item.symbol!=null&&symbol!==item.symbol||item.period!=null&&period!==item.period
 const result={matched:0,different:0,missing:0,mismatch,tolerance:item.tolerance,details:[]}
 for(const {date,label,value} of item.expected){
   const i=index.get(date),actual=mismatch||i==null?null:outputs.get(label)?.values?.[i]
   if(!Number.isFinite(actual))result.missing++
   else if(Math.abs(actual-value)<=item.tolerance){result.matched++;continue}
   else result.different++
   result.details.push({date,label,expected:value,actual:Number.isFinite(actual)?actual:null})
 }
 return result
}
function samplePoints(lines,bars){
 const points=[],seen=new Set()
 for(const line of lines){
   if(!line.label||seen.has(line.label)||lines.some(x=>x!==line&&x.label===line.label))continue
   seen.add(line.label)
   for(let i=bars.length-1;i>=Math.max(0,bars.length-20);i--){
     const value=line.values?.[i]
     if(bars[i].date&&Number.isFinite(value))points.push({date:bars[i].date,label:line.label,value})
     if(points.length===1000)return points
   }
 }
 return points
}
function traceWarnings(trace){
 const warnings=[]
 if(trace.conditionOnly?.known){
   if(!trace.conditionOnly.hits)warnings.push('输出条件在样本内从未成立')
   else if(trace.conditionOnly.latest===0)warnings.push('输出条件在最新一根未成立')
 }
 if(trace.hidden.length)warnings.push('存在隐藏绘图')
 if(trace.empty)warnings.push('当前样本没有可见绘图')
 if(trace.draws?.length&&!trace.draws.some(d=>d.hits))warnings.push('样本内没有绘图信号')
 else if(trace.draws?.length&&!trace.draws.some(d=>d.latest))warnings.push('最新一根没有绘图信号')
 if(trace.steps.some(s=>s.condition&&!s.known))warnings.push('条件没有有效样本，请检查周期或缺失数据')
 return warnings
}
function diagnose(source,bars,item,symbol,period){
 const references=source.length>12000?[]:inspectCompatibility(source)
 const problems=[]
 for(const ref of references){
   const hint=dataHint(ref.name,bars)
   if(hint)ref.hint=hint
   if(ref.status!=='已接入'||hint)problems.push(ref.name+' · '+ref.status+' · '+(hint||ref.desc))
 }
 const detail={references,problems,passed:false,trace:{cleaned:item?.cleaned||0}}
 try{
   const notes={trace:detail.trace},out=compile(source,bars,notes)
   if(item&&!item.family)item.points=samplePoints(out,bars)
   if(item?.expected)detail.comparison=comparePoints(out,bars,item,symbol,period)
   detail.pane=suggestPane(out,bars)
   detail.passed=true
   detail.warnings=[...traceWarnings(detail.trace),...notes.warnings||[]]
   const split=tdx.paneDrawings(out,bars)
   if(split.length&&split!==out)detail.warnings.push('价格轴冲突，非价格输出将另绘于副图')
   problems.push(...detail.warnings)
   if(out.length===1&&out[0].kind==='line'){
     try{compile(source,bars,{analytical:true});detail.condition=true}
     catch(e){detail.condition=false;detail.warnings.push(e.message);problems.push(e.message)}
   }
 }catch(e){
   const ref=e.position!=null?references.find(r=>r.start===e.position):references.find(r=>r.hint)
   const pos=e.position??ref?.start??0
   detail.error={message:e.message,start:pos,length:ref?.length??e.length??1,line:source.slice(0,pos).split('\n').length,column:pos-source.lastIndexOf('\n',pos-1)}
   problems.unshift(e.message)
 }
 return detail
}
function compile(source,bars,notes){
 let output
 try{output=tdx(source,bars,notes)}
 catch(e){
   if(e.position!=null){
     const ref=inspectCompatibility(source).flatMap(x=>x.locations).find(loc=>loc.start===e.position)
     if(ref)e.length=ref.length
   }
   throw e
 }
 if(output.every(l=>!['signal','stick'].includes(l.kind)&&!l.values.some(Number.isFinite))){
   const refs=inspectCompatibility(source)
   const ref=refs.find(x=>dataHint(x.name,bars))||refs[0]
   let reason='没有有效值，请检查周期和数据长度'
   if(ref?.name==='FINANCE(46)')reason='当前日线缺少对应日期的自由流通股本'
   if(['GPJYVALUE','DYNAINFO(15)'].includes(ref?.name))reason='当前日线与近五日 09:30 竞价记录没有重合，请更新日线'
   if(!ref)throw Error(reason)
   throw Object.assign(Error('第 '+ref.line+' 行 · 第 '+ref.column+' 列 · '+reason),{position:ref.start,length:ref.length})
 }
 return output
}
if(typeof document==='undefined'){module.exports={readTable,readCases,comparePoints,samplePoints,diagnose,localRepair,catalog,suggestPane,inspectCompatibility,lex,completions,compile,inspectFormula};return}
const modal=$('#editor'),paint=$('#paint'),gutter=$('#gutter'),popup=$('#suggest'),error=$('#error')
const canvas=$('#edChart'),ctx9=canvas.getContext('2d')
let debounce,output=[],chosen=0,options=[],snapshot=[],bad=0,composing=false
function el(tag,text,cls){
 const n=document.createElement(tag)
 n.textContent=text
 if(cls)n.className=cls
 return n
}
function shelf(){
 const list=$('#savedItems'),filter=$('#libSearch').value.trim().toLowerCase()
 list.replaceChildren()
 library.forEach((item,i)=>{
   if(!item.name.toLowerCase().includes(filter))return
   const b=el('button','',i===+chooser.value?'on':'')
   b.append(i18n.own(el('bdi',item.name)))
   b.title=item.name+' · '+paneName(item.pane)
   b.append(el('span',paneName(item.pane)))
   b.onclick=()=>{
     chooser.value=String(i);chooser.onchange();$('#loadEntry').click();shelf()
   }
   list.append(b)
 })
 if(!list.childElementCount)list.append(el('p',filter?'没有匹配指标':'保存后可在这里载入'))
}
function scroll(){
 paint.style.width=draft.clientWidth+'px'
 paint.style.height=draft.clientHeight+'px'
 gutter.style.height=draft.clientHeight+'px'
 paint.scrollTop=gutter.scrollTop=draft.scrollTop
 paint.scrollLeft=draft.scrollLeft
}
function caret(){
 const left=draft.value.slice(0,draft.selectionStart).split('\n')
 $('#cursorInfo').textContent='行 '+left.length+'　列 '+(left.at(-1).length+1)
}
function colorize(){
 const frag=document.createDocumentFragment()
 for(const {word,type} of lex(draft.value))frag.append(type?el('span',word,'tok-'+type):document.createTextNode(word))
 frag.append('\n')
 paint.replaceChildren(frag)
 gutter.textContent=Array.from({length:draft.value.split('\n').length},(_,i)=>i+1).join('\n')
 scroll();caret()
}
function flag(n){
 bad=n
 const marker=$('#badLine')
 marker.hidden=!n
 marker.style.top=(10+24*(n-1)-draft.scrollTop)+'px'
}
let issue,escapes=[]
let activeTrace,cleanedDraft
const tabs=$('#edTabs')
function section(name){
 modal.dataset.section=name
 for(const b of tabs.children)b.setAttribute('aria-pressed',String(b.dataset.section===name))
}
tabs.onclick=e=>{if(e.target.dataset.section)section(e.target.dataset.section)}
for(const event of ['click','change'])$('#shelf').addEventListener(event,e=>{
 if(e.target.closest('#samples button,#savedItems button')||event==='change'&&e.target.id==='moreSamples')section('code')
})
function showTrace(trace,target){
 if(!trace?.steps?.length&&!trace?.hidden?.length&&!trace?.risks?.length&&!trace?.draws?.length)return
 const box=el('details',null,'conditionTrace')
 box.open=true
 box.append(el('summary',i18n.t('条件诊断')+' · '+i18n.t('最新一根')+' '+(trace.date||'—')))
 const note=text=>box.append(el('p',text))
 if(trace.cleaned)note(i18n.t('已自动清理转义')+' × '+trace.cleaned)
 for(const h of trace.hidden){
   const tip=h.kind==='DRAWLINE'?'显示此线可将 := 改为 :':h.kind==='NODRAW'?'移除隐藏样式可显示输出':'隐藏绘图赋值'
   note('L'+h.line+' · '+h.name+' · '+h.kind+' · '+i18n.t(tip))
 }
 if(trace.risks.length)note(trace.risks.join(', ')+' · '+i18n.t('历史标记可能随新数据改变，不能据此还原当时信号。'))
 const stats=s=>i18n.t('样本命中')+' '+s.hits+'/'+trace.bars+(s.last?' · '+i18n.t('最近命中')+' '+s.last:'')
 for(const d of trace.draws||[])note(d.name+' · '+stats(d)+(!d.hits&&d.triggered?' · '+i18n.t('命中但没有可绘制的价格或柱高'):''))
 const fmt=v=>Number.isFinite(v)?String(+v.toPrecision(8)):'—'
 for(const s of trace.steps){
   const b=el('button'),v=s.value
   b.type='button'
   const status=v==null?i18n.t('缺少有效值'):s.condition?i18n.t(v?'条件成立':'条件不成立'):fmt(v)
   b.append(i18n.own(el('code','L'+s.line+' · '+s.code)),el('strong',status+(s.pair?' · '+s.pair.map(fmt).join(' / '):'')))
   if(s.condition)b.append(el('small',stats(s)))
   b.onclick=()=>{if(target===draft){$('#compat').close();section('code')}lineAt(target,s)}
   box.append(b)
 }
 if(trace.truncated)note(i18n.t('仅列出前 80 项'))
 return box
}
$('#traceOpen').onclick=()=>{
 report()
 const trace=$('#compatItems .conditionTrace')
 if(trace)trace.open=true
 $('#compatItems').scrollTop=0
}
draft.addEventListener('paste',e=>{
 const text=e.clipboardData?.getData('text/plain').replace(/\r\n?/g,'\n')
 if(!text)return
 const start=draft.selectionStart,end=draft.selectionEnd
 const next=draft.value.slice(0,start)+text+draft.value.slice(end)
 let cleaned
 try{cleaned=tdx.cleanSource(next,start,start+text.length)}catch{return}
 if(cleaned===next)return
 e.preventDefault()
 const pos=start+text.length-(next.length-cleaned.length)
 draft.setRangeText(cleaned.slice(start,pos),start,end,'end')
 cleanedDraft=draft.value
 input(false)
})
const clean=$('#cleanEscapes')
clean.onclick=()=>{
 const skip=new Set(escapes)
 draft.value=draft.value.split('').filter((_,i)=>!skip.has(i)).join('')
 colorize();validate();draft.focus()
}
let validationId=0,retryReference=false
function validate(){
 const id=++validationId
 retryReference=false
 error.title='点击选中出错位置'
 $('#apply').disabled=false
 clearTimeout(debounce)
 error.textContent=''
 flag(0)
 try{
   activeTrace={cleaned:cleanedDraft===draft.value?1:0}
   $('#traceOpen').hidden=true
   const notes={bindings:[],escapes:[],trace:activeTrace}
   issue=null;clean.hidden=true
   const current=snapshot,source=draft.value
   if(mode==='D'&&typeof prepareReferences==='function'){
     const pending=prepareReferences(stock,snapshot,source)
     const active=()=>id===validationId&&modal.open&&current===snapshot&&source===draft.value
     if(pending&&/GPJYVALUE|DYNAINFO|FINANCE\s*\(\s*(1|7|40|46)\s*\)/i.test(source)){
       output=[]
       $('#apply').disabled=true
       $('#validation').textContent='正在加载公式所需的股本与竞价数据…'
       preview()
       pending.then(()=>{if(active())validate()}).catch(e=>{
         if(!active())return
         issue=e
         retryReference=true
         $('#validation').textContent=''
         error.title='重试加载'
         error.textContent=e.message+' · 点击重试'
         if($('#compat').open)paintReport()
       })
       return
     }
     pending?.then(()=>{if(active())validate()}).catch(()=>{})
   }
   output=compile(source,snapshot,notes)
   escapes=notes.escapes
   clean.hidden=!escapes.length
   const hints=['✓ 校验通过',output.length+' 项输出']
   hints.push(...traceWarnings(activeTrace))
   if(activeTrace.cleaned)hints.push('已自动清理转义')
   if(escapes.length)hints.push('已忽略 '+escapes.length+' 处转义')
   if(notes.bindings.length)hints.push('绘图赋值按 1/0 判断')
   $('#validation').textContent=hints.concat(notes.warnings||[]).join(' · ')
 }catch(e){
   output=[];issue=e
   $('#validation').textContent=''
   error.textContent=e.message
   flag(Number(e.message.match(/第 (\d+) 行/)?.[1]||0))
 }
 $('#traceOpen').hidden=!(activeTrace.steps?.length||activeTrace.hidden?.length||activeTrace.risks?.length||activeTrace.draws?.length)
 preview()
 if($('#compat').open)paintReport()
}
function preview(){renderPreview(output)}
window.addEventListener('wd-theme',()=>{if(modal.open)preview()})
function renderPreview(output){
 if(!modal.open||!canvas.clientWidth)return
 const d=devicePixelRatio,W=canvas.clientWidth,H=canvas.clientHeight
 canvas.width=W*d;canvas.height=H*d;ctx9.scale(d,d)
 const c=ctx9,legend=$('#edLegend')
 legend.replaceChildren()
 const start=Math.max(0,snapshot.length-100),bars=snapshot.slice(start)
 $('#previewInfo').textContent=output.length?'最近 '+bars.length+' 根 · '+bars.at(-1).date:'等待有效公式'
 if(!output.length)return
 const split=editing==='main'?paneDrawings(output,snapshot):[]
 const separate=split.length===output.length
 if(split.length&&!separate){output=output.filter(l=>!split.includes(l));$('#previewInfo').textContent+=' · 非价格输出另绘于副图'}
 if(separate)$('#previewInfo').textContent+=' · 自动分配独立副图'
 const main=editing==='main'&&!separate,vals=main?bars.flatMap(r=>[r.l,r.h]):[]
 for(const l of output){
   if(l.kind==='fixed'||l.kind==='hidden'||(main&&l.kind==='signal')||(l.kind==='signal'&&!signalLook(l).text))continue
   if(['hist','bar','volume'].includes(l.kind)||l.lineStick)vals.push(0)
   vals.push(...l.values.slice(start).filter(Number.isFinite),...(l.base||[]).slice(start).filter(Number.isFinite))
 }
 if(!vals.length&&output.some(l=>l.kind==='fixed'))vals.push(0,1)
 if(!vals.length){legend.textContent='当前区间没有可绘制的数值';return}
 let lo=Math.min(...vals),hi=Math.max(...vals)
 if(hi===lo){lo--;hi++}
 const pad=main?22:17,w=W-66,step=w/bars.length,x=i=>(i+.5)*step,y=v=>pad+(hi-v)/(hi-lo)*(H-2*pad)
 c.font='11px Consolas, monospace'
 function stroke(a,b,u,v,col,size=1){c.beginPath();c.moveTo(a,b);c.lineTo(u,v);c.strokeStyle=col;c.lineWidth=size;c.stroke()}
 for(let i=0;i<=3;i++){
   const v=lo+(hi-lo)*i/3
   stroke(0,y(v),w,y(v),themeColor('#202c3e'))
   c.fillStyle=themeColor('#91a1b7');c.fillText(fmt(v),w+5,y(v)+3)
 }
 if(main)bars.forEach((r,i)=>{
   const col=r.c>=r.o?up:down
   stroke(x(i),y(r.h),x(i),y(r.l),col)
   stroke(x(i),y(r.o),x(i),y(r.c)+.5,col,Math.max(1,step*.6))
 })
 for(const [j,l] of output.entries()){
   if(l.kind==='hidden')continue
   if(paintGraphic(c,l,start,start+bars.length,x,y,w,0,H,step))continue
   const col=contrast(l.color||panelColors[j%6])
   if(!l.noText&&!['signal','stick'].includes(l.kind)){
     const item=i18n.own(el('span',l.label+' '+fmt(l.values.at(-1))));item.style.color=col;legend.append(item)
   }
   c.setLineDash(l.dash||[])
   l.values.slice(start).forEach((v,i)=>{
     if(!Number.isFinite(v))return
     const k=i+start
     if(l.kind==='line'&&l.values[k-1]==null&&l.values[k+1]==null){c.fillStyle=col;c.fillRect(x(i)-2,y(v)-2,4,4)}
     if(l.kind==='signal'){
       const key=crossLabel(l),{text,color,size:fontSize}=signalLook(l)
       if(!text)return
       const py=l.above?y(v)-6:key&&main?(key==='金叉'?y(bars[i].l)+15:y(bars[i].h)-6):main?mainLabelY(bars[i],y(v),y):y(v)
       c.save()
       if(fontSize)c.font=c.font.replace(/\d+px/,fontSize+'px')
       const size=c.measureText(text).width
       c.fillStyle=color||col;c.fillText(text,Math.max(0,Math.min(w-size,x(i)-size/2)),Math.max(11,Math.min(H-2,py)))
       c.restore()
     }else if(['hist','bar','stick'].includes(l.kind)){
       const base=l.base?l.base[k]:0
       if(!Number.isFinite(base))return
       const width=Math.max(1,step*(l.size??7)/10)
       if(l.hollow){c.strokeStyle=col;c.lineWidth=1;c.strokeRect(x(i)-width/2,y(base),width,y(v)-y(base))}
       else stroke(x(i),y(v),x(i),y(base),l.kind==='hist'?(v>=0?up:down):col,width)
     }else if(l.kind==='dots'){c.fillStyle=col;c.fillRect(x(i)-1,y(v)-1,2,2)}
     else if(i&&Number.isFinite(l.values[k-1]))stroke(x(i-1),y(l.values[k-1]),x(i),y(v),col,l.thickness||1.5)
   })
   c.setLineDash([])
 }
}
function hideOptions(){popup.hidden=true;options=[]}
function suggest(manual=false){
 options=completions(draft.value,draft.selectionStart,manual)
 if(!options.length||draft.selectionStart!==draft.selectionEnd)return hideOptions()
 chosen=0
 popup.replaceChildren(...options.map(({key},i)=>{
   const b=el('button',functions[key][0]?key+'('+functions[key][0]+')':key,i?'':'on')
   b.append(el('span',functions[key][1]))
   b.onmousedown=e=>e.preventDefault()
   b.onclick=()=>insert(i)
   return b
 }))
 popup.hidden=false;popup.scrollTop=0
 const top=10+24*draft.value.slice(0,draft.selectionStart).split('\n').length-draft.scrollTop
 popup.style.top=Math.max(0,Math.min(top,$('#codeBox').clientHeight-popup.offsetHeight))+'px'
}
function insert(i){
 const {start,key}=options[i],end=draft.selectionStart
 const field=!functions[key][0]
 const add=field||draft.value[end]==='('?key:key+'()'
 draft.setRangeText(add,start,end,'end')
 const pos=start+key.length+(field?0:1)
 draft.focus();draft.setSelectionRange(pos,pos)
 hideOptions();input(false)
}
function input(auto){
 colorize();clearTimeout(debounce)
 if(auto&&!composing)suggest()
 else hideOptions()
 clean.hidden=true;issue=null
 $('#validation').textContent='校验中…';error.textContent='';flag(0)
 debounce=setTimeout(validate,200)
}
function sync(){
 section('code')
 hideOptions();clearTimeout(debounce)
 draft.scrollTop=draft.scrollLeft=0
 $('#clear').disabled=!formulas[editing]
 if(modal.open){colorize();validate()}
}
function open(){
 snapshot=rows.slice();chartSymbol=stock.name;chartPeriod=mode
 $('#edSymbol').textContent=stock.name+' · '+({D:'日线',W:'周线',M:'月线'}[mode]||mode+' 分钟')
 $('#libSearch').value='';shelf();sync()
 if(!matchMedia('(max-width:720px)').matches)draft.focus({preventScroll:true})
 draft.setSelectionRange(0,0);caret()
}
const marker=el('div','')
marker.id='badLine';marker.hidden=true;$('#sourceBox').prepend(marker)
new MutationObserver(()=>{error.hidden=!error.textContent;if(error.textContent)$('#validation').textContent=''}).observe(error,{childList:true})
error.onclick=()=>{
 if(retryReference){validate();return}
 if(!bad)return
 const a=draft.value.split('\n'),pos=a.slice(0,bad-1).join('\n').length+(bad>1?1:0)
 const start=issue?.position??pos
 draft.focus();draft.setSelectionRange(start,start+(issue?.length||a[bad-1]?.length||0));draft.scrollTop=Math.max(0,24*(bad-3))
}
draft.onscroll=()=>{scroll();flag(bad)}
draft.oninput=e=>input(e.inputType==='insertText')
draft.oncompositionstart=()=>{composing=true;hideOptions()}
draft.oncompositionend=()=>{composing=false;input(false)}
draft.onselect=draft.onkeyup=caret
draft.onclick=()=>{caret();hideOptions()}
draft.onkeydown=e=>{
 if(e.isComposing||composing)return
 if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();$('#apply').click();return}
 if(e.ctrlKey&&e.code==='Space'){e.preventDefault();suggest(true);return}
 if(popup.hidden||!options.length)return
 if(['ArrowDown','ArrowUp','Enter','Tab','Escape'].includes(e.key)){
   e.preventDefault()
   if(e.key==='Escape')return hideOptions()
   if(e.key==='Enter'||e.key==='Tab')return insert(chosen)
   popup.children[chosen].classList.remove('on')
   chosen=(chosen+(e.key==='ArrowDown'?1:-1)+options.length)%options.length
   popup.children[chosen].classList.add('on')
   popup.children[chosen].scrollIntoView({block:'nearest'})
 }else if(['ArrowLeft','ArrowRight','End','Home'].includes(e.key))hideOptions()
}
function lineAt(target,loc){
 target.focus({preventScroll:true})
 target.setSelectionRange(loc.start,loc.start+loc.length)
 target.scrollTop=Math.max(0,(loc.line-3)*(parseFloat(getComputedStyle(target).lineHeight)||24))
 if(target===draft){scroll();caret()}
}
function positionText(loc){return 'L'+loc.line+' · C'+loc.column}
function downloadJSON(data,filename){
 const a=el('a'),url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}))
 a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function diagnosticPanel(item,source,single){
 const detail=item.diagnostic,box=el('details',null,'importDetail')
 const title=el('summary','诊断详情')
 box.append(title)
 box.ontoggle=()=>{
   if(!box.open||box.childElementCount>1)return
   if(detail.comparison?.details.length){
     box.append(el('strong','日期 / 输出 · 预期 → 实际'))
     const list=el('pre')
     list.textContent=detail.comparison.details.map(p=>p.date+' / '+p.label+' · '+p.expected+' → '+(p.actual??'—')).join('\n')
     list.style.cssText='max-height:12em;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere'
     box.append(i18n.own(list))
   }
   const preview=el('textarea')
   preview.readOnly=true;preview.wrap='off';preview.value=source
   preview.setAttribute('aria-label',i18n.t('源码预览'))
   const readings=el('div',null,'diagnosticRows')
   const show=(loc,label,level)=>{
     const button=el('button',positionText(loc)+' · '+label)
     button.dataset.level=level
     button.onclick=()=>lineAt(preview,loc)
     readings.append(button)
   }
   if(detail.error)show(detail.error,detail.error.message,'error')
   for(const ref of detail.references){
     const loc=ref.locations
     show(ref,ref.name+' × '+loc.length+' · '+ref.status+' · '+(ref.hint||ref.desc),
       ref.status==='未支持'||ref.status==='缺少数据'?'error':ref.status==='已接入'?'ok':'warn')
     if(loc.length>1){
       const row=readings.lastChild
       let n=0
       row.onclick=()=>{
         const current=loc[n++%loc.length]
         row.textContent=positionText(current)+' · '+ref.name+' × '+loc.length+' · '+ref.status+' · '+(ref.hint||ref.desc)
         lineAt(preview,current)
       }
     }
   }
   box.append(preview,el('small','点击定位，重复点击查看下一处'),readings)
   const trace=showTrace(detail.trace,preview)
   if(trace)box.append(trace)
   for(const warning of detail.warnings||[])box.append(el('small',warning))
   if(detail.error){
     preview.setSelectionRange(detail.error.start,detail.error.start+detail.error.length)
     preview.scrollTop=Math.max(0,22*(detail.error.line-3))
   }
 }
 box.open=single
 return box
}
function report(){
 validate()
 paintReport()
}
function paintReport(){
 const items=inspectCompatibility(draft.value),list=$('#compatItems')
 list.replaceChildren()
 if(issue?.position!=null){
   const jump=el('button',issue.message)
   jump.dataset.level='error'
   jump.onclick=()=>{$('#compat').close();error.click()}
   list.append(jump)
 }
 for(const {name,status,desc,locations} of items){
   const b=el('button','')
   b.append(el('strong',name),el('span',status),el('small',positionText(locations[0])+' × '+locations.length+' · '+(dataHint(name,snapshot)||desc)))
   b.dataset.warn=String(status!=='已接入')
   b.dataset.level=status==='已接入'?'ok':status==='未支持'||status==='缺少数据'?'error':'warn'
   b.onclick=()=>{$('#compat').close();lineAt(draft,locations[0])}
   list.append(b)
 }
 const trace=showTrace(activeTrace,draft)
 if(trace){trace.open=!!(activeTrace.hidden.length||activeTrace.draws?.length||activeTrace.steps.some(s=>s.condition));list.prepend(trace)}
 const reasons=items.filter(x=>x.status!=='已接入'||dataHint(x.name,snapshot))
 const detail=issue?issue.message:$('#validation').textContent
 $('#compatSummary').textContent='引用 '+items.length+' 项 · 需核对 '+reasons.length+' 项 · '+[...new Set(items.map(i=>i.status))].map(s=>s+' '+items.filter(i=>i.status===s).length).join(' / ')+' · '+detail
 let usage='图表校验通过。选股、预警和回测需要单一数值条件。',useState='ok'
 if(!issue&&!output.length){usage=$('#validation').textContent;useState='warn'}
 else if(issue){usage='当前公式无法通过图表校验。请先修正报错。';useState='error'}
 else if(output.length===1&&output[0].kind==='line'){
   try{
     compile(draft.value,snapshot,{analytical:true})
     usage='当前样本可计算单一数值条件。选股、预警和回测按非零命中，请核对输出及目标数据源。'
   }catch(e){usage='图表可用，条件分析受限：'+e.message;useState='warn'}
 }
 $('#compatUse').textContent=usage
 $('#compatUse').dataset.state=useState
 $('#compatFix').onclick=()=>{
   if(!confirm('将公式复制到 AI 修复窗口。点击生成后会把源码发送给所选服务，请先移除私密信息。'))return
   $('#compat').close()
   globalThis.repairFormula(draft.value,detail,source=>{draft.value=source;sync()})
 }
 if(!$('#compat').open)$('#compat').showModal()
}
function trial(source){
 const notes={}
 const out=compile(source,snapshot,notes)
 const pane=suggestPane(out,snapshot)
 return {pane,warnings:notes.warnings||[],info:'样本通过 · 建议'+(pane==='sub'?'副图':'主图')}
}
function previewRepair(source,apply){
 const fixed=localRepair(source),before=source.split('\n'),after=fixed.split('\n')
 const diff=$('#localDiff')
 diff.replaceChildren()
 after.forEach((line,i)=>{
   if(line===before[i])return
   diff.append(el('small','第 '+(i+1)+' 行'),el('pre','− '+before[i]),el('pre','+ '+line,'newLine'))
 })
 const ok=$('#applyLocal')
 ok.disabled=source===fixed
 let info='没有可安全建议的语法修改'
 if(!ok.disabled){
   try{info=trial(fixed).info}catch(e){info='修改后仍需检查 · '+e.message}
 }
 $('#localResult').textContent=info
 ok.onclick=()=>{$('#localPreview').close();apply(fixed)}
 $('#localPreview').showModal()
}
$('#cancelLocal').onclick=()=>$('#localPreview').close()
$('#repairLocal').onclick=()=>previewRepair(draft.value,s=>{$('#compat').close();draft.value=s;sync()})
const directory=[...supportByName.values()]
const filter=$('#fnFilter'),query=$('#fnQuery'),group=$('#fnGroup')
for(const s of new Set(directory.map(x=>x.group)))group.add(new Option(s,s))
for(const s of new Set(directory.map(x=>x.status)))filter.add(new Option(s,s))
function renderDirectory(){
 const q=query.value.trim().toUpperCase().replace(/^(FINANCE|DYNAINFO)\s*\(\s*(\d+)\s*\)$/,'$1($2)')
 const items=directory.filter(x=>(!group.value||x.group===group.value)&&(!filter.value||filter.value===x.status)&&(x.name+' '+x.args+' '+x.group+' '+x.desc+' '+i18n.t(x.desc)).toUpperCase().includes(q))
 $('#fnTotal').textContent=items.length+' / '+directory.length+' 项'
 $('#fnExport').onclick=()=>downloadJSON(items,'WatchDesk-TDX.json')
 $('#fnRows').replaceChildren(...items.map(x=>{
   const row=el('div'),badge=el('span',x.status)
   badge.dataset.level=x.status==='已接入'?'ok':x.status==='未支持'?'muted':(x.status==='重绘风险'||x.status==='未来函数'||x.status==='近似支持')?'warn':'info'
   row.append(el('strong',x.name),badge,el('small',(x.official?'':'扩展 · ')+(x.args?'('+x.args+') ':'')+x.desc))
   return row
 }))
}
query.oninput=filter.onchange=group.onchange=renderDirectory
$('#fileDirectory').onclick=$('#fnDirectory').onclick=()=>{renderDirectory();$('#fnBrowser').showModal();if(!(typeof matchMedia==='function'&&matchMedia('(max-width:720px)').matches))query.focus()}
$('#fnExit').onclick=()=>$('#fnBrowser').close()
function batchTools(entries){
 const bar=$('#batchTools'),summary=el('span'),all=el('button','全选可存项'),save=el('button','保存所选'),exportBtn=el('button','导出报告')
 const samples=el('button','导出对照样本')
 samples.title=i18n.t('包含源码及最近 20 根行情的本地计算值')
 samples.onclick=()=>{
   const list=[]
   try{
     for(const item of entries){
       if(!item.diagnostic?.passed||item.family)continue
       const source=item.previewSource,expected=item.points
       if(expected?.length)list.push({name:item.name,source,symbol:chartSymbol,period:chartPeriod,expected})
       if(list.length>20)throw Error('每次最多导出 20 个样本')
     }
     if(!list.length)throw Error('没有可对照的数值')
     if(new Blob([JSON.stringify(list,null,2)]).size>4194304)throw Error('文件超过 4 MB')
     downloadJSON(list,'WatchDesk-samples.json')
   }catch(e){summary.textContent=e.message}
 }
 bar.replaceChildren(summary,all,save,samples,exportBtn)
 const selected=()=>entries.filter(x=>x.box?.checked&&!x.box.disabled)
 function update(){
   const n=selected().length
   summary.textContent=entries.length+' 份 · 可存 '+entries.filter(x=>x.box&&!x.box.disabled).length+' · 已选 '+n
   save.disabled=!n
 }
 all.onclick=()=>{
   const check=entries.some(x=>x.box&&!x.box.disabled&&!x.box.checked)
   for(const x of entries)if(x.box&&!x.box.disabled)x.box.checked=check
   update()
 }
 save.onclick=()=>{
   const added=selected(),merged=library.slice()
   const names=new Set(library.map(x=>x.name.toUpperCase())),sources=new Set(library.map(x=>x.source.trim()))
   for(const {name,source,pane} of added){
     if(names.has(name.toUpperCase())||sources.has(source.trim()))continue
     names.add(name.toUpperCase());sources.add(source.trim())
     merged.push({name,source,pane})
   }
   const n=merged.length-library.length
   if(n)persistLibrary(merged,-1,'批量保存 '+n+' 项')
   if(n&&library!==merged){summary.textContent='本地空间不足或不可用，未保存';return}
   for(const x of added){
     x.box.disabled=true;x.box.checked=false
     x.saved=sources.has(x.source.trim())
     x.label.textContent=x.result+(x.saved?' · 已入库':' · 重复跳过')
   }
   shelf();update();summary.textContent+=' · 新增 '+n
 }
 exportBtn.onclick=()=>{
   const data=entries.map(({file,result,pane,issues,diagnostic,saved})=>({file,result,pane,issues,diagnostic,saved:!!saved}))
   downloadJSON(data,'WatchDesk-公式兼容报告.json')
 }
 importRows.onchange=update
 update()
}
$('#compatOpen').onclick=report
$('#compatClose').onclick=()=>$('#compat').close()
$('#fnMenu').onclick=()=>{draft.focus();suggest(true)}
$('#libSearch').oninput=shelf
$('#importText').onclick=()=>$('#txt').click()
$('#cancelEdit').onclick=()=>modal.close()
modal.addEventListener('pointerdown',e=>{if(!popup.contains(e.target))hideOptions()})
modal.addEventListener('close',()=>{clearTimeout(debounce);hideOptions()})
const resize=new ResizeObserver(()=>{if(modal.open){scroll();preview()}})
resize.observe(canvas);resize.observe(draft)
const importDialog=$('#formulaFiles'),importRows=$('#formulaFileList')
let readBatch=0,chartSymbol,chartPeriod
$('#closeFiles').onclick=()=>importDialog.close()
$('#txt').onchange=async event=>{
 const files=[...event.target.files],batch=++readBatch,original=draft.value,pane=editing
 event.target.value=''
 if(!files.length)return
 if(files.length>200){error.textContent='每次最多选择 200 个文件';return}
 if(files.reduce((sum,f)=>sum+f.size,0)>16*1024*1024){error.textContent='单批文件总量请控制在 16 MB 内';return}
 const entries=[]
 const tables=files.filter(f=>/\.(csv|tsv)$/i.test(f.name))
 for(const file of files){
   try{
     if(tables.includes(file)){
       if(!files.some(x=>/\.(txt|tdx)$/i.test(x.name)&&x.name.replace(/\.[^.]+$/,'')===file.name.replace(/\.[^.]+$/,'')))throw Error('请同时选择同名 TXT 或 TDX')
       continue
     }
     if(file.size>4*1024*1024)throw Error('文件超过 4 MB')
     const bytes=new Uint8Array(await file.arrayBuffer())
     if(/\.json$/i.test(file.name)){
       const list=readCases(bytes)
       if(entries.length+list.length>200){error.textContent='样本包需包含 1 至 200 个公式';return}
       for(const item of list)entries.push({...item,file:file.name+' · '+item.name})
     }else{
       const item=inspectFormula(file.name,bytes)
       const refs=tables.filter(f=>f.name.replace(/\.[^.]+$/,'')===item.name)
       if(refs.length&&/\.(txt|tdx)$/i.test(file.name)){
         if(refs.length>1)throw Error('同名对照表只能选择一份')
         if(refs[0].size>4194304)throw Error('文件超过 4 MB')
         item.expected=readTable(new Uint8Array(await refs[0].arrayBuffer()))
         item.tolerance=0.0001
       }
       entries.push({...item,file:file.name})
     }
   }catch(e){entries.push({file:file.name,error:e.message})}
 }
 if(batch!==readBatch||!modal.open||pane!==editing||original!==draft.value)return
 if(entries.length>200){error.textContent='样本包需包含 1 至 200 个公式';return}
 function loadText(item,source){
   draft.value=source
   if(item.family)entryName.value=item.name
   if(importDialog.open)importDialog.close()
   sync()
   if(item.diagnostic?.error&&source===item.previewSource)lineAt(draft,item.diagnostic.error)
 }
 importRows.replaceChildren()
 const names=new Set(library.map(x=>x.name.toUpperCase())),sources=new Set(library.map(x=>x.source.trim()))
 for(const item of entries){
   if(entries.length>1&&importRows.childElementCount%4===0){
     error.textContent='本地试算 '+(importRows.childElementCount+1)+' / '+entries.length
     await new Promise(r=>setTimeout(r,0))
     if(batch!==readBatch||!modal.open||pane!==editing||original!==draft.value)return
   }
   const line=el('div',null,'fileLine'),label=el('div')
   label.append(el('strong',item.file))
   line.append(label)
   let source=item.source?.replace(/\r\n?/g,'\n'),info=item.error||'公式文本'
   if(item.family){
     const same=entries.filter(x=>x.source&&x.name===item.name)
     const saved=library.filter(x=>x.name===item.name)
     info='TN6 · 文件头 '+item.family+' · '+item.size+' 字节 · '
     if(same.length===1){source=same[0].source;info+='同名文本 '+same[0].file}
     else if(!same.length&&saved.length===1){source=saved[0].source;info+='同名本地指标'}
     else info+='待补源码'
   }
   if(source){
     source=source.replace(/\r\n?/g,'\n')
     try{
       const cleaned=tdx.cleanSource(source)
       item.cleaned=source.length-cleaned.length
       source=cleaned
     }catch{}
     if(!item.family)item.source=source
     item.previewSource=source
     const diagnostic=item.diagnostic=diagnose(source,snapshot,item,chartSymbol,chartPeriod)
     item.issues=diagnostic.problems
     if(diagnostic.passed){
       item.pane=diagnostic.pane
       info+=' · 样本通过 · 建议'+(item.pane==='sub'?'副图':'主图')
       info+=' · '+(diagnostic.condition?'可试算单一条件':'需另核对条件用途')
       const check=diagnostic.comparison
       if(check){
         if(check.mismatch)info+=' · 标的或周期不符'
         info+=' · 一致 '+check.matched+' · 差异 '+check.different+' · 缺失 '+check.missing
       }
       if(check?.details.length)info+=' · 对照未通过，仅预览'
       else if(item.family||!item.name.trim()||names.has(item.name.toUpperCase())||sources.has(source.trim()))info+=' · 仅预览或重复'
       else{
         names.add(item.name.toUpperCase());sources.add(source.trim())
         item.box=el('input');item.box.type='checkbox';item.box.setAttribute('aria-label','保存 '+item.file)
         line.prepend(item.box)
       }
     }
     if(item.issues.length)info+=' · 核对 '+item.issues.length+' 项 · '+item.issues[0]
     line.append(diagnosticPanel(item,source,entries.length===1))
     if(localRepair(source)!==source){
       const fix=el('button','修复预览')
       fix.onclick=()=>previewRepair(source,s=>loadText(item,s))
       line.append(fix)
     }
   }
   item.result=info
   item.label=el('small',info)
   label.append(item.label)
   if(item.issues?.length)label.title=item.issues.join('\n')
   if(!item.error){
     const btn=el('button',source?'载入编辑器':'补充源码')
     if(item.diagnostic?.error)btn.title=i18n.t('载入后定位首个错误')
     btn.onclick=()=>{
       if(source)loadText(item,source)
       else{
         const area=$('#fileSource')
         area.hidden=false;area.value='';area.placeholder='为 '+item.file+' 粘贴可读公式源码'
         $('#useSource').hidden=false
         $('#useSource').onclick=()=>{
           if(!area.value.trim())return
           let text=area.value
           try{
             const cleaned=tdx.cleanSource(text)
             item.cleaned=text.length-cleaned.length
             text=cleaned
           }catch{}
           item.previewSource=text
           item.diagnostic=diagnose(text,snapshot,item,chartSymbol,chartPeriod)
           item.issues=item.diagnostic.problems
           line.querySelector('.importDetail')?.remove()
           line.append(diagnosticPanel(item,text,true))
           item.result=item.label.textContent=info+' · '+(item.diagnostic.passed?'样本通过':item.diagnostic.error.message)
           btn.textContent='载入编辑器'
           btn.onclick=()=>loadText(item,text)
           area.hidden=$('#useSource').hidden=true
         }
         area.focus()
       }
     }
     line.append(btn)
   }
   importRows.append(line)
 }
 $('#fileSource').hidden=$('#useSource').hidden=true
 error.textContent=''
 batchTools(entries)
 importDialog.showModal()
}
globalThis.formulaUI={open,shelf,sync}
})()
