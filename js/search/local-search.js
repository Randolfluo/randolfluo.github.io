/**
 * Refer to hexo-generator-searchdb
 * https://github.com/next-theme/hexo-generator-searchdb/blob/main/dist/search.js
 * Modified by hexo-theme-butterfly
 */

class LocalSearch {
  constructor ({
    path = '',
    unescape = false,
    top_n_per_article = 1
  }) {
    this.path = path
    this.unescape = unescape
    this.top_n_per_article = top_n_per_article
    this.isfetched = false
    this.datas = null
  }

  getIndexByWord (words, text, caseSensitive = false) {
    const index = []
    const included = new Set()

    if (!caseSensitive) {
      text = text.toLowerCase()
    }
    words.forEach(word => {
      if (this.unescape) {
        const div = document.createElement('div')
        div.innerText = word
        word = div.innerHTML
      }
      const wordLen = word.length
      if (wordLen === 0) return
      let startPosition = 0
      let position = -1
      if (!caseSensitive) {
        word = word.toLowerCase()
      }
      while ((position = text.indexOf(word, startPosition)) > -1) {
        index.push({ position, word })
        included.add(word)
        startPosition = position + wordLen
      }
    })
    // Sort index by position of keyword
    index.sort((left, right) => {
      if (left.position !== right.position) {
        return left.position - right.position
      }
      return right.word.length - left.word.length
    })
    return [index, included]
  }

  // Merge hits into slices
  mergeIntoSlice (start, end, index) {
    let item = index[0]
    let { position, word } = item
    const hits = []
    const count = new Set()
    while (position + word.length <= end && index.length !== 0) {
      count.add(word)
      hits.push({
        position,
        length: word.length
      })
      const wordEnd = position + word.length

      // Move to next position of hit
      index.shift()
      while (index.length !== 0) {
        item = index[0]
        position = item.position
        word = item.word
        if (wordEnd > position) {
          index.shift()
        } else {
          break
        }
      }
    }
    return {
      hits,
      start,
      end,
      count: count.size
    }
  }

  // Highlight title and content
  highlightKeyword (val, slice) {
    const escape = text => text.replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]))
    let result = ''
    let index = slice.start
    for (const { position, length } of slice.hits) {
      result += escape(val.substring(index, position))
      index = position + length
      result += `<mark class="search-keyword">${escape(val.substr(position, length))}</mark>`
    }
    result += escape(val.substring(index, slice.end))
    return result
  }

  getResultItems (keywords) {
    const resultItems = []
    this.datas.forEach(({ title, content, url }) => {
      // The number of different keywords included in the article.
      const [indexOfTitle, keysOfTitle] = this.getIndexByWord(keywords, title)
      const [indexOfContent, keysOfContent] = this.getIndexByWord(keywords, content)
      const includedCount = new Set([...keysOfTitle, ...keysOfContent]).size

      // Show search results
      const hitCount = indexOfTitle.length + indexOfContent.length
      if (hitCount === 0) return

      const slicesOfTitle = []
      if (indexOfTitle.length !== 0) {
        slicesOfTitle.push(this.mergeIntoSlice(0, title.length, indexOfTitle))
      }

      let slicesOfContent = []
      while (indexOfContent.length !== 0) {
        const item = indexOfContent[0]
        const { position } = item
        // Cut out 120 characters. The maxlength of .search-input is 80.
        const start = Math.max(0, position - 20)
        const end = Math.min(content.length, position + 100)
        slicesOfContent.push(this.mergeIntoSlice(start, end, indexOfContent))
      }

      // Sort slices in content by included keywords' count and hits' count
      slicesOfContent.sort((left, right) => {
        if (left.count !== right.count) {
          return right.count - left.count
        } else if (left.hits.length !== right.hits.length) {
          return right.hits.length - left.hits.length
        }
        return left.start - right.start
      })

      // Select top N slices in content
      const upperBound = parseInt(this.top_n_per_article, 10)
      if (upperBound >= 0) {
        slicesOfContent = slicesOfContent.slice(0, upperBound)
      }

      let resultItem = ''

      url = new URL(url, location.origin)
      url.searchParams.append('highlight', keywords.join(' '))

      if (slicesOfTitle.length !== 0) {
        resultItem += `<li class="local-search-hit-item"><a href="${url.href}"><span class="search-result-title">${this.highlightKeyword(title, slicesOfTitle[0])}</span>`
      } else {
        const safeTitle = this.highlightKeyword(title, { start: 0, end: title.length, hits: [] })
        resultItem += `<li class="local-search-hit-item"><a href="${url.href}"><span class="search-result-title">${safeTitle}</span>`
      }

      slicesOfContent.forEach(slice => {
        resultItem += `<p class="search-result">${this.highlightKeyword(content, slice)}...</p>`
      })

      resultItem += '</a></li>'
      resultItems.push({
        item: resultItem,
        id: resultItems.length,
        hitCount,
        includedCount
      })
    })
    return resultItems
  }

  fetchData () {
    if (this.isfetched) return Promise.resolve(this.datas)
    if (this.fetchPromise) return this.fetchPromise
    const controller = new AbortController()
    const timer = window.setTimeout(() => controller.abort(), 12000)
    this.fetchPromise = fetch(this.path, { signal: controller.signal })
      .then(response => {
        if (!response.ok) throw new Error('Search index unavailable')
        return response.text()
      })
      .then(text => {
        let data
        if (this.path.endsWith('json')) {
          data = JSON.parse(text)
          if (!Array.isArray(data)) throw new Error('Invalid search index')
        } else {
          const xml = new DOMParser().parseFromString(text, 'text/xml')
          if (xml.querySelector('parsererror')) throw new Error('Invalid search index')
          data = [...xml.querySelectorAll('entry')].map(entry => ({
            title: entry.querySelector('title')?.textContent || '',
            content: entry.querySelector('content')?.textContent || '',
            url: entry.querySelector('url')?.textContent || ''
          }))
        }
        this.datas = data.filter(entry => entry.title && entry.url).map(entry => ({
          title: String(entry.title).trim(),
          content: new DOMParser().parseFromString(String(entry.content || ''), 'text/html').body.textContent.trim(),
          // The site's configured canonical domain may differ from the current preview host.
          url: new URL(entry.url, location.origin).pathname
        }))
        this.isfetched = true
        return this.datas
      })
      .finally(() => {
        window.clearTimeout(timer)
        this.fetchPromise = null
      })
    return this.fetchPromise
  }

  // Highlight by wrapping node in mark elements with the given class name
  highlightText (node, slice, className) {
    const val = node.nodeValue
    let index = slice.start
    const children = []
    for (const { position, length } of slice.hits) {
      const text = document.createTextNode(val.substring(index, position))
      index = position + length
      const mark = document.createElement('mark')
      mark.className = className
      mark.appendChild(document.createTextNode(val.substr(position, length)))
      children.push(text, mark)
    }
    node.nodeValue = val.substring(index, slice.end)
    children.forEach(element => {
      node.parentNode.insertBefore(element, node)
    })
  }

  // Highlight the search words provided in the url in the text
  highlightSearchWords (body) {
    const params = new URL(location.href).searchParams.get('highlight')
    const keywords = params ? params.split(' ') : []
    if (!keywords.length || !body) return
    const walk = document.createTreeWalker(body, NodeFilter.SHOW_TEXT, null)
    const allNodes = []
    while (walk.nextNode()) {
      if (!walk.currentNode.parentNode.matches('button, select, textarea, .mermaid')) allNodes.push(walk.currentNode)
    }
    allNodes.forEach(node => {
      const [indexOfNode] = this.getIndexByWord(keywords, node.nodeValue)
      if (!indexOfNode.length) return
      const slice = this.mergeIntoSlice(0, node.nodeValue.length, indexOfNode)
      this.highlightText(node, slice, 'search-keyword')
    })
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const config = GLOBAL_CONFIG.localSearch
  if (!config) return
  const localSearch = new LocalSearch(config)
  const input = document.querySelector('#local-search-input input')
  const stats = document.getElementById('local-search-stats-wrap')
  const results = document.getElementById('local-search-results')
  const loading = document.getElementById('loading-database')
  const status = document.getElementById('paper-search-status')
  const retry = document.getElementById('paper-search-retry')
  const mask = document.getElementById('search-mask')
  const dialog = document.querySelector('#local-search .search-dialog')
  const closeButton = dialog.querySelector('.search-close-button')
  let opened = false
  let returnFocus

  const renderResults = () => {
    if (!localSearch.isfetched) return
    const query = input.value.trim().toLowerCase()
    results.textContent = ''
    stats.textContent = ''
    if (!query) { status.textContent = '输入关键词，搜索全部文章。'; return }
    const keywords = query.split(/[-\s]+/).filter(Boolean)
    const items = localSearch.getResultItems(keywords)
    items.sort((a, b) => b.includedCount - a.includedCount || b.hitCount - a.hitCount || b.id - a.id)
    if (!items.length) {
      status.textContent = `没有找到与“${input.value.trim()}”相关的文章。`
      return
    }
    status.textContent = `找到 ${items.length} 篇文章`
    results.innerHTML = `<ol class="search-result-list">${items.map(item => item.item).join('')}</ol>`
    window.pjax?.refresh(results)
  }
  const loadIndex = async () => {
    loading.hidden = false
    retry.hidden = true
    status.textContent = '正在加载全部文章，请稍候…'
    try {
      await localSearch.fetchData()
      renderResults()
    } catch {
      status.textContent = '文章索引加载失败，请检查网络后重试。'
      retry.hidden = false
    } finally {
      loading.hidden = true
    }
  }
  const closeSearch = () => {
    if (!opened) return
    opened = false
    dialog.style.display = 'none'
    mask.style.display = 'none'
    document.getElementById('body-wrap').inert = false
    btf.overflowPaddingR.remove()
    if (returnFocus?.isConnected) returnFocus.focus()
  }
  const openSearch = (query = '', trigger = document.activeElement) => {
    if (!opened) {
      returnFocus = trigger
      opened = true
      btf.overflowPaddingR.add()
      document.getElementById('body-wrap').inert = true
      dialog.style.display = 'block'
      mask.style.display = 'block'
    }
    input.value = query
    dialog.style.setProperty('--search-height', `${window.innerHeight}px`)
    input.focus()
    if (localSearch.isfetched) renderResults()
    else loadIndex()
  }
  window.paperSearch = { open: openSearch, close: closeSearch }
  input.addEventListener('input', renderResults)
  retry.addEventListener('click', loadIndex)
  closeButton.addEventListener('click', closeSearch)
  mask.addEventListener('click', closeSearch)
  dialog.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); closeSearch() }
    if (event.key === 'Tab') {
      const items = [...dialog.querySelectorAll('button, input, a')].filter(item => !item.hidden && item.getClientRects().length)
      const first = items[0], last = items[items.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
    }
  })
  const bindSearch = () => {
    const button = document.querySelector('#search-button > .search')
    if (button) btf.addEventListenerPjax(button, 'click', event => openSearch('', event.currentTarget))
  }
  bindSearch()
  localSearch.highlightSearchWords(document.getElementById('article-container'))
  window.addEventListener('resize', () => dialog.style.setProperty('--search-height', `${window.innerHeight}px`))
  window.addEventListener('pjax:complete', () => { closeSearch(); bindSearch(); localSearch.highlightSearchWords(document.getElementById('article-container')) })
  if (config.preload) loadIndex()
})
