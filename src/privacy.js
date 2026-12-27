// Shared by the market picker and direct workspace links. Independent of the app release number.
;(()=>{
 const key='watchdesk.privacy',version='1.0'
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
 ]
]
 function read(store){
   try{return window[store].getItem(key)===version}catch{return false}
 }
 const accepted=read('localStorage')||read('sessionStorage')
 const root=document.documentElement
 if(!accepted)root.classList.add('privacyPending')
 function show(first){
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
   add(header,'h2','隐私政策','privacyTitle')
   const meta=add(header,'div')
   meta.textContent='WatchDesk · '+i18n.t('隐私政策版本')+' '+version+' · 2026-12-27'
   const body=add(dialog,'article',null,'privacyText')
   body.tabIndex=0
   add(body,'strong','阅读政策后再选择是否进入。公网部署可能共享行情缓存。自定义 AI 服务的密钥和内容会经当前站点转发。')
   const host=add(body,'p')
   host.textContent=i18n.t('当前站点')+' · '+location.host
   for(const [i,[title,paragraph]] of sections.entries()){
     const heading=add(body,'h3')
     heading.textContent=(i+1)+'. '+i18n.t(title)
     add(body,'p',paragraph)
   }
   const status=add(dialog,'div',null,'privacyStatus')
   status.setAttribute('role','status')
   const actions=add(dialog,'div',null,'privacyActions')
   const secondary=add(actions,'button',first?'暂不进入':'清除确认记录','privacySecondary')
   const primary=add(actions,'button',first?'我已阅读并继续':'关闭隐私政策','privacyPrimary')
   function pause(){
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
     const open=document.getElementById('privacyOpen')
     if(open)open.onclick=()=>show(false)
   }
 })
})()
