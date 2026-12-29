'use strict'

document.addEventListener('DOMContentLoaded', () => {
  const themeToggle = document.getElementById('paper-theme-toggle')
  const syncTheme = () => {
    if (!themeToggle) return
    const dark = document.documentElement.dataset.theme === 'dark'
    themeToggle.setAttribute('aria-label', dark ? '切换为浅色模式' : '切换为深色模式')
    themeToggle.querySelector('i').className = dark ? 'fas fa-sun' : 'fas fa-moon'
  }
  themeToggle?.addEventListener('click', () => document.getElementById('darkmode')?.click())
  new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
  syncTheme()

  document.querySelector('[data-paper-search]')?.addEventListener('submit', event => {
    event.preventDefault()
    const query = event.currentTarget.querySelector('input').value.trim()
    window.paperSearch?.open(query, event.currentTarget.querySelector('input'))
  })

  const drawer = document.getElementById('sidebar-menus')
  const menuToggle = document.getElementById('toggle-menu')
  const closeMenu = () => document.getElementById('menu-mask')?.click()
  document.getElementById('paper-menu-close')?.addEventListener('click', closeMenu)
  if (drawer) {
    const syncDrawer = () => {
      const open = drawer.classList.contains('open')
      drawer.setAttribute('aria-hidden', String(!open))
      drawer.inert = !open
      document.getElementById('body-wrap').inert = open
      menuToggle?.setAttribute('aria-expanded', String(open))
      if (open) document.getElementById('paper-menu-close').focus()
      else if (drawer.contains(document.activeElement)) menuToggle?.focus()
    }
    new MutationObserver(syncDrawer).observe(drawer, { attributes: true, attributeFilter: ['class'] })
    syncDrawer()
    drawer.addEventListener('keydown', event => {
      if (event.key === 'Escape') { event.preventDefault(); closeMenu() }
      if (event.key === 'Tab') {
        const items = [...drawer.querySelectorAll('a, button, summary')].filter(item => item.getClientRects().length)
        const first = items[0], last = items[items.length - 1]
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus() }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
      }
    })
  }
  document.querySelectorAll('.paper-more').forEach(details => {
    details.addEventListener('keydown', event => {
      if (event.key === 'Escape') { details.open = false; details.querySelector('summary').focus() }
    })
    document.addEventListener('click', event => { if (!details.contains(event.target)) details.open = false })
  })
  // 文章正文图片懒加载；相册图由 InfiniteGrid 按需渲染，跳过以免破坏布局
  const lazyImages = () => {
    document.querySelectorAll('#article-container img:not([loading])').forEach(img => {
      if (img.closest('.gallery-container')) return
      img.setAttribute('loading', 'lazy')
    })
  }
  lazyImages()
  document.addEventListener('pjax:complete', lazyImages)

  const toc = document.getElementById('card-toc')
  const tocToggle = toc?.querySelector('.paper-toc-toggle')
  if (tocToggle) {
    const syncToc = () => {
      const expanded = window.innerWidth > 900 || toc.classList.contains('open')
      tocToggle.setAttribute('aria-expanded', String(expanded))
      tocToggle.querySelector('.paper-toc-indicator').textContent = expanded ? '−' : '+'
    }
    tocToggle.addEventListener('click', () => {
      if (window.innerWidth <= 900) toc.classList.toggle('open')
      syncToc()
    })
    new MutationObserver(syncToc).observe(toc, { attributes: true, attributeFilter: ['class'] })
    window.addEventListener('resize', syncToc)
    syncToc()
  }
})
