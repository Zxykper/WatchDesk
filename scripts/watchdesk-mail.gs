// WatchDesk · Paste into a private standalone Apps Script project.
// Run setup once as the sending account. Never log or return the secret.
function setup() {
  const props = PropertiesService.getScriptProperties()
  if (!props.getProperty('WATCHDESK_GAS_SECRET')) {
    props.setProperty('WATCHDESK_GAS_SECRET', Utilities.getUuid() + Utilities.getUuid())
  }
  MailApp.getRemainingDailyQuota()
}

function doPost(event) {
  const result = status => ContentService.createTextOutput(JSON.stringify({status}))
    .setMimeType(ContentService.MimeType.JSON)
  try {
    const raw = event.postData.contents
    if (raw.length > 1600) return result('invalid')
    const {payload, signature} = JSON.parse(raw)
    if (typeof payload !== 'string' || typeof signature !== 'string' || signature.length !== 64) return result('invalid')
    const props = PropertiesService.getScriptProperties()
    const secret = props.getProperty('WATCHDESK_GAS_SECRET')
    if (!secret || secret.length < 32) return result('invalid')
    const expected = Utilities.computeHmacSha256Signature(payload, secret, Utilities.Charset.UTF_8)
      .map(n => ('0' + (n & 255).toString(16)).slice(-2)).join('')
    let diff = 0
    for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ signature.charCodeAt(i)
    if (diff !== 0) return result('invalid')

    const {timestamp, nonce, email, purpose, code, english} = JSON.parse(payload)
    if (!Number.isSafeInteger(timestamp) || typeof nonce !== 'string' || !/^[a-f0-9]{32}$/.test(nonce) ||
        typeof email !== 'string' || email.length > 254 || !/^[a-z0-9_+.-]{1,64}@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(email) ||
        typeof code !== 'string' || !/^\d{6}$/.test(code) || !['register','otp','reset'].includes(purpose)) return result('invalid')

    // Reserve before sending. Failed deliveries count toward the rolling budget.
    const lock = LockService.getScriptLock()
    if (!lock.tryLock(4000)) return result('busy')
    try {
      const now = Date.now()
      if (Math.abs(now - timestamp) > 90000) return result('invalid')
      const history = JSON.parse(props.getProperty('reservations') || '[]').filter(row => row[0] > now - 86400000)
      if (history.some(row => row[1] === nonce)) return result('invalid')
      if (history.length >= 90 || MailApp.getRemainingDailyQuota() < 1) return result('quota')
      history.push([now, nonce])
      props.setProperty('reservations', JSON.stringify(history))
    } finally {
      lock.releaseLock()
    }

    const mail = verificationMail(code, purpose, english)
    MailApp.sendEmail({to:email, name:'WatchDesk', subject:mail.subject, body:mail.body, htmlBody:mail.htmlBody})
    return result('sent')
  } catch (_) {
    return result('failed')
  }
}

// Shared by Apps Script and the optional Node Resend transport.
function verificationMail(code, purpose, english) {
  if (!/^[0-9]{6}$/.test(code) || !['register','otp','reset'].includes(purpose)) throw Error('Invalid mail')
  const title = english ? {register:'Registration code', otp:'Sign-in code', reset:'Reset password code'} :
    {register:'注册验证码', otp:'登录验证码', reset:'重置密码验证码'}
  const subject = 'WatchDesk · ' + title[purpose]
  const intro = english ? 'Enter this code in WatchDesk within 5 minutes.' : '请在 5 分钟内回到观澜 WatchDesk 输入以下验证码。'
  const note = english ? 'Use only the latest code. Never share it. If you did not request this, ignore this email.' :
    '仅最新验证码有效，请勿转发或告诉他人。如非本人操作，请忽略此邮件。'
  const body = [subject, intro, code, note].join('\n\n')
  const htmlBody = '<div lang="' + (english ? 'en' : 'zh-CN') + '" style="max-width:460px;margin:auto;padding:20px;color:#192e3b;background:#fff;font:16px/1.6 Arial,sans-serif">' +
    '<strong style="color:#096759">WatchDesk</strong><h2 style="margin:16px 0 4px;font-size:21px">' + title[purpose] + '</h2>' +
    '<p style="margin:0 0 16px">' + intro + '</p>' +
    '<div dir="ltr" style="padding:14px 4px;text-align:center;border:1px solid #c2dfd8;border-radius:8px;background:#eff9f6;color:#104d44;font:bold 30px monospace;letter-spacing:4px">' +
    code + '</div><p style="font-size:14px;color:#485d68">' + note + '</p></div>'
  return {subject, body, htmlBody}
}
if (typeof module !== 'undefined') module.exports = {verificationMail}
