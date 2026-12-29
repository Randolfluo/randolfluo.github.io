/* ==========================================================================
   首页动效层（home-motion.js）
   只负责给「学习经历」区块加揭示标记：观察静态 .home-section，揭示后
   unobserve，不触碰轮播内部 DOM（[data-carousel-track]、.home-project、
   克隆卡都由 paper-home.js 管理）。
   默认可见：隐藏态只在 html.motion-ready 下生效；无 IntersectionObserver、
   发生异常或用户要求减少动态效果时直接返回，内容保持可见。
   ========================================================================== */
(() => {
  const root = document.documentElement;
  const main = document.querySelector('.home-main');
  if (!main) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (reducedMotion.matches || !('IntersectionObserver' in window)) return;

  const sections = Array.from(main.querySelectorAll('.home-section:not([data-carousel-section])'));
  if (!sections.length) return;

  const pending = new Set(sections);
  let observer = null;

  const reveal = (target) => {
    if (!pending.delete(target)) return;
    target.classList.add('is-in');
    if (observer) observer.unobserve(target);
  };

  const revealAll = () => {
    sections.forEach((target) => {
      pending.delete(target);
      target.classList.add('is-in');
    });
    if (observer) observer.disconnect();
  };

  const onFocusIn = (event) => {
    const target = event.target instanceof Element
      ? event.target.closest('.home-section')
      : null;
    if (target && main.contains(target)) reveal(target);
  };

  const inViewport = (target) => {
    const rect = target.getBoundingClientRect();
    return rect.bottom > 0 && rect.top < window.innerHeight;
  };

  try {
    // 首批已在视口的区块先给最终态，避免「先隐藏再闪现」。
    sections.filter(inViewport).forEach(reveal);

    observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.15) reveal(entry.target);
      });
    }, { threshold: 0.15 });
    pending.forEach((target) => observer.observe(target));

    // 隐藏态从这一帧起才生效；上面已揭示的区块不受影响。
    root.classList.add('motion-ready');
    main.addEventListener('focusin', onFocusIn);

    reducedMotion.addEventListener('change', () => {
      if (!reducedMotion.matches) return;
      revealAll();
      main.removeEventListener('focusin', onFocusIn);
      root.classList.remove('motion-ready');
    });
  } catch (error) {
    // 任何异常都不能把内容留在隐藏态。
    revealAll();
    root.classList.remove('motion-ready');
    main.removeEventListener('focusin', onFocusIn);
  }
})();
