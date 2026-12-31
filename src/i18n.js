// Display-layer localization. Chinese stays the source language: strings such as 金叉 are also
// compared and stored by the app, so only what reaches the screen, a dialog or an export is translated.
//
//   1. Small helpers      numbers and punctuation
//   2. translator()       takes a dictionary, returns a function: Chinese in, English out
//   3. Page watcher       finds Chinese text on the page and replaces it
//   4. window.i18n        what the other files use

;(function () {

// ---------- 1. Small helpers ----------

const storageKey = 'watchdesk.lang'

// Attributes that hold visible text, translated as well as the text itself.
const translatedAttributes = ['title', 'placeholder', 'aria-label', 'aria-valuetext', 'aria-description', 'label', 'alt']

// Text inside these elements is never translated.
const skippedElements = 'script,style,textarea,pre,code,[translate="no"],[contenteditable]'

const chinese = /[\u3400-\u9fff]/
const chineseOrPunctuation = /[\u3400-\u9fff（）：，。、；！？「」]/

// A formula such as 信号:C>1; or 均线:=MA(C,5); names its output in Chinese. It is never translated.
const formula = /^[^\s:：]+:=?\S.*;$/s

const englishMarks = {
  '（': ' (',
  '）': ')',
  '：': ': ',
  '，': ', ',
  '。': '. ',
  '、': ', ',
  '；': '; ',
  '！': '! ',
  '？': '? ',
  '「': '"',
  '」': '"'
}

// Joins repeated spaces and removes them at both ends.
function tidySpaces(text) {
  return text.replace(/\s+/g, ' ').trim()
}

// 1.2亿 -> 120M, 3万股 -> 30K sh. Returns null when the text is not such a number.
function amount(text) {
  const match = text.match(/^([+\-−]?)([\d,]+(?:\.\d+)?)\s*(万亿|亿|万)\s*(元|股|手)?$/)
  if (!match) return null

  const sign = match[1]
  const digits = match[2].replaceAll(',', '')
  const chineseScale = { 万亿: 1e12, 亿: 1e8, 万: 1e4 }[match[3]]
  const unit = { 元: ' CNY', 股: ' sh', 手: ' lots' }[match[4]] || ''

  let value = Number(digits) * chineseScale
  let letter = ''
  const englishScales = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']]
  for (const [size, name] of englishScales) {
    if (value >= size) {
      value = value / size
      letter = name
      break
    }
  }

  const rounded = Number(value.toFixed(2))
  return sign + rounded + letter + unit
}

// Replaces Chinese punctuation, then removes the extra spaces this leaves.
function englishPunctuation(text) {
  return text
    .replace(/[（）：，。、；！？「」]/g, mark => englishMarks[mark])
    .replace(/ {2,}/g, ' ')
    .replace(/ ([),.;])/g, '$1')
    .replace(/\( /g, '(')
    .trim()
}

// ---------- 2. The translator ----------

// Dictionary entries come in two kinds:
//   '预警': 'Alerts'             a whole text
//   '删除 {0}': 'Delete {0}'     a template with gaps
// {0} translates the inserted text as well. {0!} keeps it as is, for names entered by the user.
function translator(dictionary) {
  const wholeTexts = new Map()
  const templates = []
  const cache = new Map()

  // The dictionary is sorted into the two kinds once, when the translator is created.
  for (const [rawSource, rawTarget] of Object.entries(dictionary)) {
    const source = trimDots(rawSource)
    const target = trimDots(rawTarget)
    const hasGap = /\{\d+\}/.test(source)

    if (hasGap) {
      templates.push(createTemplate(source, target))
    } else if (!wholeTexts.has(source)) {
      wholeTexts.set(source, target)
    }
  }

  // The most specific template is tried first.
  templates.sort((a, b) => b.fixedLength - a.fixedLength)

  function trimDots(text) {
    return text.replace(/^[·\s]+|[·\s]+$/g, '')
  }

  // '删除 {0}' becomes the pattern /^删除 (.*?)$/, which captures what stands in the gap.
  function createTemplate(source, target) {
    const gaps = []

    // Splitting with a captured group keeps the gaps: ['删除 ', '{0}', ''].
    // Fixed text has an even position and a gap an odd one.
    const pieces = source.split(/((?:\{\d+\})+)/)
    const patternPieces = pieces.map((piece, position) => {
      const isGap = position % 2 === 1
      if (isGap) {
        gaps.push(piece.match(/\d+/g))
        return '(.*?)'
      }
      // Characters such as ( and + have a meaning in patterns, so they are escaped.
      return piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    })

    const fixedPieces = pieces.filter((piece, position) => position % 2 === 0)
    const fixedText = fixedPieces.join('')
    const longestPiece = fixedPieces.reduce((a, b) => b.length > a.length ? b : a, '')
    const chineseCount = fixedText.replace(/[^\u3400-\u9fff]/g, '').length

    return {
      pattern: new RegExp('^' + patternPieces.join('') + '$'),
      gaps,
      target,
      // A text without this piece cannot match, which is quicker to check than the pattern.
      longestPiece: longestPiece.trim(),
      fixedLength: fixedText.length,
      // One or two fixed characters are weak evidence, so names must not match by accident.
      isWeak: chineseCount < 3
    }
  }

  // Puts the captured text into the English template. Returns null when the template does not fit.
  function fill(template, match, depth) {
    const values = new Map()

    for (let i = 0; i < template.gaps.length; i++) {
      const ids = template.gaps[i]
      const captured = match[i + 1] // match[0] is the whole text

      // Short templates such as 模拟{0} stay within one part of a segmented text.
      if (template.isWeak && /\s·\s/.test(captured)) return null

      const keepAsIs = ids.length === 1 && template.target.includes('{' + ids[0] + '!}')
      if (keepAsIs) {
        // A leading separator means another sentence part, not a name.
        if (/^\s*·/.test(captured)) return null
        values.set(ids[0], captured)
        continue
      }

      const translated = convert(captured, depth + 1)
      if (template.isWeak && chinese.test(translated)) return null

      // Adjacent gaps such as {0}{1} are captured together. The first one gets the text.
      ids.forEach((id, position) => {
        values.set(id, position === 0 ? translated : '')
      })
    }

    return template.target.replace(/\{(\d+)!?\}/g, (gap, id) => values.get(id) ?? '')
  }

  // Splits a text, translates each part and joins them again. Returns null when that does not help.
  // mustBeComplete: every part has to be translated. Otherwise one changed part is enough.
  function translateParts(text, separator, joiner, mustBeComplete, depth) {
    const parts = text.split(separator)
    if (parts.length < 2) return null

    const translated = parts.map(part => convert(part, depth + 1))

    if (mustBeComplete) {
      const hasChinese = translated.some(part => chinese.test(part))
      if (hasChinese) return null
    } else {
      const nothingChanged = translated.every((part, i) => part === parts[i])
      if (nothingChanged) return null
    }
    return translated.join(joiner)
  }

  // Where a text may be split, in the order they are tried: [separator, joiner, mustBeComplete]
  const separators = [
    [/ 且 /, ' and ', true],
    [/ 或 /, ' or ', true],
    [/\s*·\s*/, ' · ', false],
    [/\s+\/\s+/, ' / ', false],
    [/(?<=。)/, ' ', true],
    [/\s*[：:]\s*/, ': ', true],
    [/，/, ', ', true],
    [/、/, ', ', false],
    [/ /, ' ', true]
  ]

  // Tries each way of translating in turn. The first one that works is used.
  // depth counts how often the translator has called itself, so that it always ends.
  function lookUp(text, depth) {
    // 1. The whole text is in the dictionary.
    if (wholeTexts.has(text)) return wholeTexts.get(text)

    // 2. A number such as 1.2亿.
    const number = amount(text)
    if (number !== null) return number

    // 3. A template with gaps.
    for (const template of templates) {
      if (!text.includes(template.longestPiece)) continue
      const match = text.match(template.pattern)
      if (!match) continue
      const filled = fill(template, match, depth)
      if (filled !== null) return filled
    }

    if (depth > 7) return text

    // 4. A condition in brackets: （月线 … 且 周线 …）
    if (/^（[^（）]*）$/.test(text)) {
      const inside = text.slice(1, -1)
      return '(' + convert(inside, depth + 1) + ')'
    }

    // 5. Part by part.
    for (const [separator, joiner, mustBeComplete] of separators) {
      const joined = translateParts(text, separator, joiner, mustBeComplete, depth)
      if (joined !== null) return joined
    }

    // 6. Unknown text stays as it is.
    return text
  }

  // Looks up a text without its outer dots and spaces, and puts those back afterwards.
  function convert(raw, depth = 0) {
    if (!chineseOrPunctuation.test(raw)) return raw

    const [, start, body, end] = raw.match(/^([·\s]*)([\s\S]*?)([·\s]*)$/)
    const text = tidySpaces(body)
    if (!text || formula.test(text)) return raw

    const translated = lookUp(text, depth)
    const hasChinese = chinese.test(translated)

    if (hasChinese && body.includes('\n')) {
      const lines = body.split('\n').map(line => convert(line, depth + 1))
      return start + lines.join('\n') + end
    }
    if (hasChinese && translated === text) return raw
    if (hasChinese) return start + translated + end
    return start + englishPunctuation(translated) + end
  }

  // This function is what translator() returns.
  return function translate(raw) {
    if (typeof raw !== 'string' || !chineseOrPunctuation.test(raw)) return raw

    // The data source shares its name with a listed stock (300059.SZ), which keeps its Chinese name.
    if (raw.trim() === '东方财富' || raw.includes('300059')) return raw

    if (cache.has(raw)) return cache.get(raw)

    const translated = convert(raw)
    if (cache.size > 5000) cache.clear()
    cache.set(raw, translated)
    return translated
  }
}

// The tests load this file without a page. They only need the translator.
if (typeof document === 'undefined') {
  module.exports = { translator, amount }
  return
}

// ---------- 3. The page watcher ----------

let lang = 'zh'
try {
  if (window.localStorage.getItem(storageKey) === 'en') lang = 'en'
} catch {
  // Storage is blocked: stay in Chinese.
}
const english = lang === 'en'

// Returns the text unchanged until start() puts the real translator here.
let translate = text => text

// The Chinese original and the English text of everything translated so far.
// A WeakMap forgets an element by itself once it has left the page.
const textRecords = new WeakMap()
const attributeRecords = new WeakMap()

function translateText(node) {
  const text = node.data
  const parent = node.parentElement

  const isOwnResult = textRecords.get(node)?.out === text
  if (isOwnResult) return
  if (!chineseOrPunctuation.test(text)) return
  if (parent?.closest(skippedElements)) return

  // Without a value attribute, the text of an option is also its value.
  if (parent?.tagName === 'OPTION' && !parent.hasAttribute('value')) {
    parent.setAttribute('value', parent.value)
  }

  const out = translate(text)
  textRecords.set(node, { source: text, out })
  if (out !== text) node.data = out
}

function translateAttribute(element, name) {
  const text = element.getAttribute(name)
  if (!text || !chineseOrPunctuation.test(text)) return
  if (element.closest('[translate="no"]')) return

  let records = attributeRecords.get(element)
  const isOwnResult = records?.[name]?.out === text
  if (isOwnResult) return
  if (!records) {
    records = {}
    attributeRecords.set(element, records)
  }

  const out = translate(text)
  records[name] = { source: text, out }
  if (out !== text) element.setAttribute(name, out)
}

// Translates an element and everything inside it.
function translateTree(root) {
  const isText = root.nodeType === Node.TEXT_NODE
  const isElement = root.nodeType === Node.ELEMENT_NODE
  const isDocument = root.nodeType === Node.DOCUMENT_NODE

  if (isText) {
    translateText(root)
    return
  }
  if (!isElement && !isDocument) return

  const page = root.ownerDocument || root
  const walker = page.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT)

  for (let node = root; node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE) {
      translateText(node)
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      for (const name of translatedAttributes) {
        if (node.hasAttribute(name)) translateAttribute(node, name)
      }
    }
  }
}

// Translates a window now, and again whenever something on it changes.
function observe(win) {
  if (!english) return
  const page = win.document
  page.documentElement.lang = 'en'

  // The browser's own message boxes are not part of the page, so their text is translated first.
  for (const name of ['alert', 'confirm', 'prompt']) {
    const original = win[name].bind(win)
    win[name] = (message, ...rest) => original(translate(message), ...rest)
  }

  translateTree(page)

  const observer = new win.MutationObserver(changes => {
    for (const change of changes) {
      // Rapid selections may replace several generations of markup in one turn.
      if (!change.target.isConnected) continue
      if (change.type === 'characterData') {
        translateText(change.target)
      } else if (change.type === 'attributes') {
        translateAttribute(change.target, change.attributeName)
      } else {
        for (const node of change.addedNodes) if (node.parentNode === change.target) translateTree(node)
      }
    }
  })
  observer.observe(page, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: translatedAttributes
  })
}

// ---------- 4. What the other files use ----------

window.i18n = {
  lang,
  locale: english ? 'en-US' : 'zh-CN',
  observe,

  // Translates one text. Needed for canvas drawings and exports, which the watcher cannot see.
  t(text) {
    return translate(text)
  },

  // Translates a text line by line.
  lines(text) {
    return text.split('\n').map(line => translate(line)).join('\n')
  },

  // The original Chinese text of an element, for code that reads labels back.
  source(element) {
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
    let result = ''
    while (walker.nextNode()) {
      const node = walker.currentNode
      const record = textRecords.get(node)
      const isTranslated = record?.out === node.data
      result += isTranslated ? record.source : node.data
    }
    return result
  },

  // Marks an element that shows text written by the user, such as a group name or a note.
  own(element) {
    element.setAttribute('translate', 'no')
    return element
  },

  // Called by i18n-en.js with the dictionary.
  start(dictionary) {
    translate = translator(dictionary)
    observe(window)
  },

  // Saves the language and reloads the page. Returns false when it cannot be saved.
  set(next) {
    const chosen = next === 'en' ? 'en' : 'zh'
    try {
      window.localStorage.setItem(storageKey, chosen)
    } catch {
      return false
    }
    // Tells the desktop app, so that its tray menu changes too.
    window.chrome?.webview?.postMessage('watchdesk-lang:' + chosen)
    location.reload()
    return true
  }
}

// The dictionary is only fetched for English. A parser-inserted script keeps the later modules in order.
if (english) document.write('<script src="i18n-en.js"><\/script>')

})()
