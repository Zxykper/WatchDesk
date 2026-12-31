// Shared by the market picker and direct workspace links. Independent of the app release number.
;(()=>{
 const key='watchdesk.privacy',version='terms:1.0|privacy:2.2|disclaimer:1.0'
 const terms=[
 [
  "协议适用范围",
  "本协议适用于观澜 WatchDesk 网页、主屏幕应用和 Windows 版。你与提供当前服务的运营者依本协议使用和提供服务。项目开发者为 zxy、Penguin，项目联系邮箱为 watchdesk.dev@gmail.com。使用第三方部署时，请核实站点运营者及其补充条款。"
 ],
 [
  "服务用途与使用条件",
  "观澜提供行情展示、公式分析、预警、回测、AI 投研辅助和模拟交易工具。服务不代客理财、不保管资金、不执行真实交易，也不根据你的完整财务状况评估投资是否适合你。请在具备相应民事行为能力时使用；需要监护人同意的，请先获得同意并在其指导下使用。"
 ],
 [
  "行情数据的使用",
  "行情可能延迟、缺失、暂停或被修订。请自行核对行情源、时间、交易时段和授权范围。访问工具不代表取得行情的实时使用权、转售权或再分发权。未经许可，不得绕过数据源的授权或访问限制，也不得超出许可范围批量抓取、转售或传播数据。"
 ],
 [
  "AI、第三方服务与费用",
  "AI 功能由你选择使用。发送前请核对接收方、费用、请求内容和密钥处理方式。连接测试和模型调用可能由服务商计费。自定义 AI 请求经当前站点服务器转发。请勿提交你无权提供的资料。你应核实生成的报告、代码和公式，再决定是否采纳。"
 ],
 [
  "使用规则与资料管理",
  "请遵守适用法律、市场规则和第三方许可。不得利用服务操纵市场、传播误导性信息、冒用他人身份或干扰系统运行。请妥善管理设备和密钥，备份重要公式、日志和研究资料。你对自有资料享有的权利不因导入而转移。软件及第三方内容的使用范围以各自授权为准。"
 ],
 [
  "隐私与风险确认",
  "《隐私政策》说明信息处理方式和可用的选择。《免责声明》说明行情、AI 与投资风险。确认已读不代替通知权限、发送 AI 请求或依法需要的其他单独授权。你可在设置中心重新阅读三份文件。"
 ],
 [
  "服务变更与停止使用",
  "维护、接口调整、第三方限制或安全事件可能影响部分功能。你可以停止使用服务。清除确认记录会重新显示本组文件，不会删除其他资料、撤回已发送的请求或取消第三方订阅。文件有实质变更时会再次提示；如不同意，可暂不进入并联系运营者。"
 ],
 [
  "责任与争议处理",
  "你可在确认前要求运营者解释涉及你重大利益的条款。双方依法承担各自责任，本协议不排除依法不得限制的权利或责任。如有争议，可先联系运营者协商，也可依法向有关部门投诉或向有管辖权的法院起诉。"
 ]
]
 const disclaimer=[
 [
  "投资可能损失本金",
  "证券价格可能因市场波动、流动性不足、汇率、政策变化、停牌或退市而大幅变化。你可能损失部分或全部本金。杠杆交易的损失还可能超过初始投入。请依据自身财务状况和风险承受能力独立决策，必要时咨询具有相应资质的专业人士。"
 ],
 [
  "行情可能延迟或缺失",
  "网络、交易所授权、接口限流和缓存会影响行情时效。页面刷新时间不一定是成交时间。数据源切换或断网时，页面可能显示缓存快照、上一交易日收盘价或不完整的 K 线。不同来源的复权、盘前盘后和成交量口径可能不同。工具不保证固定延迟、逐笔完整或连续可用。"
 ],
 [
  "交易前请独立核实",
  "请核对证券代码、市场、币种、报价时间、来源及延迟标记，并向交易所或有授权的券商核实价格和交易状态。图表价格、盘口、预估成本及预警价格均不保证可以成交。数据冲突或来源不明时，请先核实再作决策。"
 ],
 [
  "AI 投研可能出错",
  "AI 可能编造事实、数字、公告和出处，误读财务报表，遗漏最新事件或生成含错误及未来数据的公式。语言流畅、附带引用或多次回答一致都不代表内容准确。请对照原始公告、公司披露和独立数据逐项核验，切勿仅凭 AI 输出下单。"
 ],
 [
  "指标、预警与回测局限",
  "未收盘信号会变化，历史标记可能重绘。预警可能因休市、断网、休眠、页面关闭或权限设置而迟到、遗漏或重复。回测受样本选择、参数拟合、费用和滑点假设影响。模拟盘不能完整还原排队、流动性或实际成交限制。历史和模拟收益不预示未来表现。"
 ],
 [
  "服务边界与法定责任",
  "行情、排名、信号、AI 报告和模拟结果仅供学习与研究，不构成个性化投资建议、买卖指令或收益承诺。你自行作出投资决定并承担相应市场风险。本声明不免除依法不得免除的责任，包括因人身损害以及因故意或重大过失造成财产损失而依法应承担的责任。"
 ]
]
 const sections=[
 [
  "适用范围与联系",
  "本政策说明观澜 WatchDesk 网页、主屏幕应用和 Windows 版如何处理信息。项目开发者为 zxy、Penguin，联系邮箱为 watchdesk.dev@gmail.com。自行搭建或第三方托管时，实际提供站点的运营者负责说明该站点的托管、日志、保存期限和联系渠道。请先核实当前网址及运营者。"
 ],
 [
  "首次访问与本机记录",
  "打开网页时，提供页面的服务器会收到连接地址、请求路径及浏览器发送的必要请求头。应用读取语言、外观和政策确认记录。确认版本保存在此站点的浏览器或桌面配置中，两市共用。清除记录、换设备或政策版本更新后会再次提示。确认仅表示已阅读，不会代你开启通知或向 AI 发送内容。"
 ],
 [
  "工作台与交易记录",
  "为恢复工作台和提供分析，应用在当前设备的站点存储中保存自选及分组、布局、公式、画线、预警与快照、选股和回测设置、交易计划、交易日志、模拟账户及收藏的投研内容。导入文件由应用在本地解析。模拟盘仅用于练习，不向券商提交订单。交易、持仓和财务信息可能敏感，请勿在共享设备上留下不必要的记录。"
 ],
 [
  "行情、搜索和外部数据源",
  "进入工作台后，搜索、行情预热、自动刷新、补取和下载可将搜索词、证券代码、市场、周期、日期或复权参数发送到当前站点服务器。服务器按需向东方财富、腾讯、新浪、巨潮资讯、Yahoo Finance 等查询，故障切换时可能请求多个来源。上游能看到请求参数及发起连接的网络地址。选用富途 OpenD 时服务器连接其所在主机的 OpenD，授权由富途管理。"
 ],
 [
  "本机与公网部署的区别",
  "本机版默认由本机服务处理请求。使用公网网址时，运营者及其托管服务可能接触 IP 地址、请求时间、路径、查询参数和错误记录。行情缓存和手动保存的选股日线存放在服务端，使用同一实例的人可能共享这些数据。请勿把公共实例当作私人存储。前台版本检查访问当前站点，主屏幕应用还可能缓存静态资源。"
 ],
 [
  "可选 AI 与跨境传输",
  "获取模型、测试连接或发起 AI 请求时，按操作发送必要的凭据、模型或请求内容。预设云服务如 OpenAI、DeepSeek、Google Gemini 由浏览器直连。自定义服务通过当前站点服务器转发，服务器可接触密钥、目标地址、请求和回复。Ollama 预设访问浏览器所在设备的本机地址。应用不把 AI 密钥或自定义地址写入偏好或备份。"
 ],
 [
  "发送前的选择",
  "投研默认不附带持仓。请检查将发送的问题、公式、行情、日志或自行勾选的持仓，移除身份信息和无关财务信息。不使用 AI 不影响看盘。行情、托管和 AI 服务可能在境外处理信息，地点、留存和使用规则取决于接收方。请先核对其政策及运营者说明。需要另行授权的处理不由本次确认替代。"
 ],
 [
  "通知、备份与安全",
  "预警通知可能在桌面或锁屏显示证券和触发内容。可在应用、浏览器或系统设置中关闭。导出的备份、图表和日志由你保管，可能含有交易或策略资料。请限制设备和文件访问，使用可信的 HTTPS 站点。请勿在公开问题区上传密钥、完整备份或未脱敏截图。"
 ],
 [
  "保存期限与清除",
  "设备记录通常保留至你删除、覆盖或清除站点数据，部分记录按数量上限滚动替换。Windows 版卸载后个人目录可能保留。普通缓存按限额或手动清理，选股日线、交易日志、模拟账户及导出文件需分别处理。清除浏览器数据不会删除服务器、第三方或备份中的副本。清除前请先导出需要的资料。"
 ],
 [
  "你的权利、未成年人及更新",
  "你可以在相应模块查阅、更正、导出或删除可管理的记录，停止使用可选服务，或联系实际运营者申请访问、复制、更正、删除、撤回同意或提出异议。请说明站点、时间范围和诉求，勿发送密码或密钥。未成年人请在监护人指导下使用，未满十四周岁请勿提交个人信息。政策有实质变化时将更新版本并重新提示。"
 ],
 [
  "Windows 版本检查",
  "确认后，桌面版默认在启动时和每 6 小时向 GitHub 获取更新清单，可在设置中心关闭。GitHub 会收到连接地址和必要请求头。更新检查不上传自选、交易记录或密钥。下载和安装分别确认，程序备份保存在本机。确认升级或回退时，支持更新管理中心的版本会用当前 Windows 账户加密保存两市自选、布局、公式、策略、交易日志和模拟账户等本机记录。快照不上传，不随程序备份清理，保留至你手动删除。"
 ],
 ["可选账号与同步","游客无需登录。主动请求验证码、注册、登录或重置密码时，所选服务接收邮箱、网络连接信息及相应的验证码或密码。根据运营者配置，Google Apps Script 和 Gmail 或 Resend 处理收件地址和邮件内容以发送验证码。服务保存邮箱的带密钥摘要和加盐密码哈希。打开含 Google 登录按钮的登录或注册界面或选择绑定时，浏览器将连接 Google 身份服务。同步服务验证身份令牌、邮箱和 Google 账号标识，保存账号标识的带密钥摘要。连接码仅短时有效。解除绑定后删除关联，保留邮箱账号和云端副本。首次登录及恢复登录后自动加密同步，退出后停止。设备保存同步摘要及版本。两端修改冲突时自动采用云端版本，覆盖前在本机保存快照。同步范围包括 A 股、美股和虚拟货币的自选与分组、工作台布局及模拟账户 1–3（含委托和成交）。各市场独立保存，虚拟货币按交易所分账。设备加密内容，服务管理加密材料，能够解密。服务保存密文、市场、类别、版本和时间。本机记住进入方式。登录默认仅限当前页面。自愿选择保持登录时，网页通过受保护的 Cookie、Windows 通过系统加密存储设备授权，最长 30 天。服务端保存授权摘要、账号关联和到期时间。共用设备请勿勾选。退出账号可撤销本机授权，重置密码或解除绑定会撤销全部设备授权。关闭账号中心保留本页登录，刷新、切换市场或退出后本机资料保留。注销删除该服务上本账号各市场在线记录。旧密钥账号记录不会自动关联或删除。日志与备份保留期限请咨询运营者。"]
]
 function read(store){
   try{return window[store].getItem(key)===version}catch{return false}
 }
 const accepted=read('localStorage')||read('sessionStorage')
 const root=document.documentElement
 if(!accepted)root.classList.add('privacyPending')
 const documents=[['terms','用户协议',terms],['privacy','隐私政策',sections],['disclaimer','免责声明',disclaimer]]
 const readSeconds=10
 function show(first,initial='terms'){
   const dialog=document.createElement('dialog')
   dialog.id='privacyNotice'
   dialog.setAttribute('aria-labelledby','privacyTitle')
   dialog.setAttribute('translate','no')
   function add(parent,tag,label,id){
     const el=document.createElement(tag)
     if(label)el.textContent=window.i18n.t(label)
     if(id)el.id=id
     parent.append(el)
     return el
   }
   const header=add(dialog,'div')
   add(header,'h2','协议与风险提示','privacyTitle')
   if(first&&window.watchDeskNativeNotifications&&window.chrome?.webview){
     const check=add(header,'button','检查更新','privacyUpdate')
     check.type='button'
     check.title=i18n.t('连接 GitHub 检查更新，不会自动安装')
     check.onclick=()=>window.chrome.webview.postMessage('watchdesk-ota:check')
   }
   const meta=add(header,'div')
   const group=add(header,'div',null,'legalChoices')
   group.setAttribute('role','group')
   group.setAttribute('aria-labelledby','privacyTitle')
   const body=add(dialog,'article',null,'privacyText')
   body.tabIndex=0
   const choices=documents.map(([id,label])=>{
     const b=add(group,'button',label,id+'Choice')
     b.setAttribute('aria-controls','privacyText')
     b.onclick=()=>select(id)
     return b
   })
   let current
   function select(id){
     current=id
     meta.textContent='WatchDesk · '+i18n.t('文件版本')+(id==='privacy'?' 2.2 · 2026-12-31':' 1.0 · 2026-12-27')
     const [,title,rows]=documents.find(d=>d[0]===id)
     choices.forEach((b,i)=>b.setAttribute('aria-pressed',String(documents[i][0]===id)))
     body.replaceChildren()
     body.setAttribute('aria-label',i18n.t(title))
     add(body,'strong','行情可能延迟，AI 投研可能出错。投资可能损失全部本金。')
     const host=add(body,'p')
     host.textContent=i18n.t('当前站点')+' · '+location.host
     for(const [i,[heading,paragraph]] of rows.entries()){
       const h=add(body,'h3')
       h.textContent=(i+1)+'. '+i18n.t(heading)
       add(body,'p',paragraph)
     }
     body.scrollTop=0
   }
   select(initial)
   const footer=add(dialog,'div',null,'legalFooter')
   const status=add(footer,'div',null,'privacyStatus')
   status.setAttribute('role','status')
   const actions=add(footer,'div',null,'privacyActions')
   const secondary=add(actions,'button',first?'暂不进入':'清除确认记录','privacySecondary')
   const primary=add(actions,'button',first?'确认并进入':'关闭文件','privacyPrimary')
   let consent,seconds=0,reachedEnd=false
   if(first){
     const label=document.createElement('label')
     label.id='legalConfirm'
     consent=add(label,'input',null,'legalConsent')
     consent.type='checkbox'
     consent.autocomplete='off'
     add(label,'span','我同意《用户协议》，并已阅读《隐私政策》和《免责声明》。')
     footer.prepend(label)
     primary.disabled=true
     // Consent unlocks after the agreement has been on screen for readSeconds and scrolled to its end.
     consent.disabled=true
     const update=()=>{
       if(!consent.disabled)return
       if(current==='terms'&&body.clientHeight&&body.scrollTop+body.clientHeight>=body.scrollHeight-4)reachedEnd=true
       const left=readSeconds-seconds
       if(left<=0&&reachedEnd){
         clearInterval(timer)
         consent.disabled=false
         primary.textContent=i18n.t('确认并进入')
       }else if(current!=='terms')primary.textContent=i18n.t('请先阅读用户协议')
       else primary.textContent=left>0?i18n.t(`请阅读用户协议（${left} 秒）`):i18n.t('请将用户协议拉到底部')
     }
     const timer=setInterval(()=>{
       if(current==='terms'&&!document.hidden)seconds++
       update()
     },1000)
     body.addEventListener('scroll',update)
     group.addEventListener('click',update)
     update()
     consent.onchange=()=>{primary.disabled=!consent.checked;status.textContent=''}
   }
   function pause(){
     consent.checked=false
     primary.disabled=true
     status.textContent=i18n.t('已暂停启动。可关闭此页面，或继续阅读后再决定。')
   }
   secondary.onclick=()=>{
     if(first)return pause()
     if(!confirm(i18n.t('清除确认记录并重新加载？未保存的内容会丢失，自选和交易记录不受影响。')))return
     for(const store of ['localStorage','sessionStorage']){
       try{window[store].removeItem(key)}catch{}
     }
     if(read('localStorage')||read('sessionStorage'))status.textContent=i18n.t('无法清除确认记录，请检查站点存储设置。')
     else location.reload()
   }
   primary.onclick=()=>{
     if(!first)return dialog.close()
     if(!consent.checked)return
     for(const store of ['localStorage','sessionStorage']){
       try{window[store].setItem(key,version)}catch{continue}
       if(read(store)){location.reload();return}
     }
     status.textContent=i18n.t('无法保存确认记录，请允许本站使用浏览器存储后重试。')
   }
   dialog.oncancel=e=>{if(first){e.preventDefault();pause()}}
   dialog.onclose=()=>dialog.remove()
   document.body.append(dialog)
   dialog.showModal()
   body.focus({preventScroll:true})
 }
 window.deskPrivacy={accepted}
 document.addEventListener('DOMContentLoaded',()=>{
   if(!accepted){
     show(true)
     window.chrome?.webview?.postMessage?.('watchdesk-ready')
   }else{
     const bridge=window.chrome?.webview
     if(bridge&&window.watchDeskNativeNotifications){
       const byId=id=>document.getElementById(id)
       const page=byId('otaPage')
       if(page){
         const t=s=>i18n.t(s),send=cmd=>bridge.postMessage('watchdesk-ota:'+cmd)
         const center=byId('otaCenter'),check=byId('otaCheck'),auto=byId('otaAuto'),download=byId('otaDownload')
         const safe=!!window.watchDeskOtaSafe
         let view='history',catalog=null,busy=false
         const node=(tag,text)=>{
           const el=document.createElement(tag)
           el.textContent=text
           return el
         }
         let notice,watchDialogs
         function removeNotice(){
           watchDialogs?.disconnect()
           notice?.remove()
           notice=null
         }
         function showNotice(data,error){
           if(safe)return
           removeNotice()
           const card=notice=document.createElement('aside')
           card.id='otaNotice'
           card.dataset.offer=data.id||''
           card.setAttribute('role','status')
           const heading=node('strong',error?t('更新失败 · 请重试'):
             (data.install?t('下载完成'):t('发现新版本'))+' v'+data.version)
           const close=node('button','×')
           close.type='button'
           close.setAttribute('aria-label',t('关闭'))
           card.append(heading,close)
           function finish(accept){
             if(card!==notice)return
             removeNotice()
             if(!error)send('reply:'+data.id+':'+(accept?'accept':'later'))
           }
           close.onclick=()=>finish(false)
           if(error)card.append(node('p',error))
           else{
             card.append(node('small',data.size))
             const lines=node('ul','')
             const parts=data.notes.split(/\s+\/\s+(?=[A-Za-z])/)
             const notes=parts.length===2&&/[\u4e00-\u9fff]/.test(parts[0])?parts[i18n.lang==='en'?1:0]:data.notes
             for(const line of notes.split(/[\r\n]+|[；;]\s*/)){
               const value=line.replace(/^\s*[-•*]\s*/,'').trim()
               if(value)lines.append(node('li',value))
             }
             if(lines.childElementCount)card.append(lines)
             if(data.install)card.append(node('p',t('请先保存编辑。安装前将加密备份本机数据，完成后重启观澜。')))
             const actions=node('div',''),primary=node('button',data.install?t('安装并重启'):t('立即更新')),later=node('button',t('稍后再说'))
             primary.type=later.type='button'
             primary.className='on'
             primary.onclick=()=>finish(true)
             later.onclick=()=>finish(false)
             actions.append(primary,later)
             card.append(actions)
           }
           // A modal makes siblings inert. Keep the notice in its active subtree.
           function mount(){
             if(card!==notice)return
             const modals=[...document.querySelectorAll('dialog[open]')].filter(d=>d.matches(':modal'))
             const parent=modals.find(d=>d.contains(document.activeElement))||modals.at(-1)||document.body
             if(card.parentElement===parent)return
             if(card.showPopover)card.popover='manual'
             parent.append(card)
             if(card.showPopover)try{card.showPopover()}catch{card.removeAttribute('popover')}
           }
           watchDialogs=new MutationObserver(mount)
           watchDialogs.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']})
           mount()
         }
         function toggle(btn,on,title,detail){
           btn.setAttribute('aria-pressed',String(on))
           btn.replaceChildren(node('strong',t(title)),node('small',t(detail)))
         }
         function lock(value){
           busy=value
           for(const b of [center,check,...page.querySelectorAll('#otaRows button')])b.disabled=value
         }
         function render(){
           const rows=byId('otaRows'),summary=byId('otaSummary')
           rows.replaceChildren()
           if(!catalog)return
           const data=catalog[view]
           const hint=view==='files'?t('只补回缺失记录，不覆盖已有资料。'):view==='backups'?t('回退前会验证签名并备份当前版本。'):t('最近 100 条记录')
           summary.textContent=hint+(view==='history'?'':' · '+(view==='files'?catalog.snapshots:catalog.programs))+(catalog.invalid?' · '+t('未识别')+' '+catalog.invalid:'')
           if(!data.length)rows.append(node('p',t('暂无记录')))
           data.forEach((entry,i)=>{
             const row=document.createElement('article'),info=document.createElement('div')
             const file=view==='files',protectedItem=file?i===0:entry.protect
             const versions=[entry.from,entry.to].filter(Boolean).join(' → ')
             info.append(node('strong',file?entry:view==='history'?entry.action:'v'+entry.from),
               node('small',file?'':view==='history'?[entry.date,versions].filter(Boolean).join(' · '):entry.date+' · '+entry.size))
             if(protectedItem)info.append(node('small',t('最新备份已保护')))
             row.append(info)
             function action(label,op){
               const token=catalog.token,b=node('button',t(label))
               b.type='button';b.disabled=busy
               b.onclick=()=>send('action:'+op+':'+token+':'+i)
               row.append(b)
             }
             if(file)action('补回缺失数据','restore')
             if(view==='backups'&&entry.older)action('回退','rollback')
             if(view!=='history'&&!protectedItem)action('删除',file?'purge':'delete')
             rows.append(row)
           })
         }
         for(const tab of page.querySelectorAll('[data-view]'))tab.onclick=()=>{
           view=tab.dataset.view
           for(const b of page.querySelectorAll('[data-view]'))b.setAttribute('aria-pressed',String(b===tab))
           render()
         }
         byId('otaVersion').textContent=document.querySelector('.brandVer').textContent
         const showDownload=on=>toggle(download,on,'自动下载更新',on?'已开启 · 自动检查发现新版时下载，安装前确认':'已关闭 · 下载前询问')
         const show=on=>toggle(auto,on,'自动检查更新',on?'已开启 · 启动时及每 6 小时检查':'已关闭 · 仅手动检查')
         show(true);showDownload(false)
         auto.onclick=()=>send(auto.getAttribute('aria-pressed')==='true'?'off':'on')
         download.onclick=()=>send(download.getAttribute('aria-pressed')==='true'?'download-off':'download-on')
         check.onclick=()=>send('check')
         center.onclick=()=>send(safe?'center':'catalog')
         if(safe){
           center.textContent=t('打开原生窗口')
           byId('otaViews').hidden=true
         }
         page.addEventListener('ota-visible',()=>{if(!safe&&!busy)send('catalog')})
         bridge.addEventListener('message',e=>{
           const msg=e.data
           if(typeof msg!=='string'||!msg.startsWith('ota:'))return
           if(msg.startsWith('ota:offer:'))showNotice(JSON.parse(msg.slice(10)))
           if(msg.startsWith('ota:dismiss:')&&notice?.dataset.offer===msg.slice(12))removeNotice()
           if(msg.startsWith('ota:error:'))showNotice({},msg.slice(10))
           if(msg==='ota:open')page.dispatchEvent(new Event('ota-open'))
           if(msg==='ota:download-on'||msg==='ota:download-off')showDownload(msg==='ota:download-on')
           if(msg==='ota:on'||msg==='ota:off')show(msg==='ota:on')
           if(/^ota:available:(?:\d+\.\d+\.\d+(?:\.[1-9]\d?)?)?$/.test(msg)){
             const version=msg.slice(14)
             for(const el of [byId('preferencesOpen'),byId('otaNav'),byId('otaBadge')])el?.classList.toggle('otaAvailable',!!version)
             byId('otaBadge').textContent=version?t('发现新版本')+' v'+version:''
           }
           if(msg.startsWith('ota:state:')){
             const s=JSON.parse(msg.slice(10))
             lock(s.checking||s.listing)
             byId('otaVersion').textContent='v'+s.current
             if(s.status)byId('otaStatus').textContent=s.status
             const meter=byId('otaMeter')
             meter.hidden=!s.checking&&s.percent!==100
             if(s.percent)meter.value=s.percent
             else meter.removeAttribute('value')
             byId('otaRate').textContent=s.rate
             byId('otaNotes').hidden=!s.notes
             byId('otaNotes').textContent=s.notes
           }
           if(msg.startsWith('ota:catalog:')){
             catalog=JSON.parse(msg.slice(12))
             render()
           }
           if(msg==='ota:catalog-error'){
             catalog=null;render();byId('otaSummary').textContent=t('无法读取备份记录，请重试。')
           }
         })
         if(!safe)send('embedded')
       }
       if(page)bridge.postMessage('watchdesk-ota:ready')
     }
     for(const [id] of documents){
       const open=document.getElementById(id+'Open')
       if(open)open.onclick=()=>show(false,id)
     }
   }
 })
})()

// A modal makes siblings inert. Keep caption controls inside the active dialog.
if(window.deskFrame&&window.chrome?.webview)document.addEventListener('DOMContentLoaded',()=>{
 const root=document.documentElement,bar=document.querySelector('body>header')
 const caption=document.createElement('aside'),box=document.createElement('div'),edge=document.createElement('div')
 if(!caption.showPopover)return
 caption.id='deskCaption';caption.popover='manual'
 caption.append(document.createTextNode('WatchDesk'))
 box.id='windowKeys'
 edge.className='deskEdge'
 edge.onmousedown=e=>{if(!e.button){e.preventDefault();chrome.webview.postMessage('frame:edge')}}
 // Never mark a popover as a native drag region. Its backdrop spans the viewport.
 function captionHit(e){
   const area=e.currentTarget
   if(!e.isTrusted||e.button!==0||!root.classList.contains('deskNative')||root.classList.contains('deskFull'))return false
   if(e.target!==area&&!(area===bar&&e.target.closest('#brandLockup')))return false
   const r=area.getBoundingClientRect()
   return e.clientY>=r.top&&e.clientY<Math.min(r.bottom,46)&&e.clientX>=r.left&&e.clientX<r.right
 }
 for(const area of [caption,bar].filter(Boolean)){
   area.addEventListener('dblclick',e=>{
     if(captionHit(e))chrome.webview.postMessage('frame:toggle')
   })
   area.addEventListener('mousedown',e=>{
     if(!captionHit(e))return
     const stop=()=>{
       window.removeEventListener('mousemove',move,true)
       window.removeEventListener('mouseup',stop,true)
       window.removeEventListener('blur',stop)
     }
     const move=event=>{
       if(!(event.buttons&1))return stop()
       if(Math.hypot(event.clientX-e.clientX,event.clientY-e.clientY)<4)return
       stop()
       chrome.webview.postMessage('frame:drag')
     }
     window.addEventListener('mousemove',move,true)
     window.addEventListener('mouseup',stop,true)
     window.addEventListener('blur',stop)
   })
 }
 let state='normal'
 const names={min:'最小化',toggle:'最大化',close:'关闭',restore:'还原'}
 for(const key of ['min','toggle','close']){
  const b=document.createElement('button')
  b.type='button';b.dataset.action=key
  b.onclick=()=>chrome.webview.postMessage('frame:'+key)
  box.append(b)
 }
 function labels(){
  for(const b of box.children){
   const k=b.dataset.action
   b.title=i18n.t(names[k==='toggle'&&state==='max'?'restore':k])
   b.setAttribute('aria-label',b.title)
  }
 }
 function layout(){
  const dialog=document.querySelector('#privacyNotice[open]')||document.querySelector('#cloudPanel[open]')
  const full=narrow.matches||state==='full'
  root.classList.toggle('deskFull',full)
  root.classList.toggle('deskMax',state==='max')
  bar?.classList.toggle('framed',!full)
  box.classList.toggle('max',state==='max')
  labels()
  if(full||(!dialog&&bar)){
   if(caption.matches(':popover-open'))caption.hidePopover()
   if(bar&&box.parentNode!==bar)bar.append(box,edge)
   caption.remove()
  }else{
   caption.firstChild.data=dialog?.id==='cloudPanel'?'':'WatchDesk'
   const owner=dialog||document.body
   if(caption.parentNode!==owner)owner.append(caption)
   if(box.parentNode!==caption)caption.append(box,edge)
   if(!caption.matches(':popover-open'))caption.showPopover()
  }
 }
 const narrow=matchMedia('(max-width:720px)')
 function activate(){
  root.classList.toggle('deskNative',!narrow.matches)
  layout()
  chrome.webview.postMessage(narrow.matches?'frame:standard':'frame:ready')
 }
 narrow.addEventListener('change',activate)
 new MutationObserver(labels).observe(root,{attributes:true,attributeFilter:['lang']})
 const observer=new MutationObserver(layout)
 const panel=document.getElementById('cloudPanel')
 if(panel)observer.observe(panel,{attributes:true,attributeFilter:['open']})
 // The privacy dialog is inserted and removed as a direct child of body.
 new MutationObserver(items=>{
  if(items.some(m=>[...m.addedNodes,...m.removedNodes].some(n=>n.id==='privacyNotice')))layout()
 }).observe(document.body,{childList:true})
 chrome.webview.addEventListener('message',e=>{
  if(!['frame:max','frame:normal','frame:full'].includes(e.data))return
  state=e.data.slice(6);layout()
 })
 activate()
})
