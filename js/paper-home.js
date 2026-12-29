(() => {
    const carousel = document.querySelector('[data-project-carousel]');
    if (!carousel) return;

    const viewport = carousel.querySelector('.home-project-viewport');
    const section = carousel.closest('[data-carousel-section]');
    const track = carousel.querySelector('[data-carousel-track]');
    const cards = Array.from(track.children);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

    const SPEED = 50; // 匀速滚动的速度，px / 秒

    let step = 0;
    let cycle = 0;
    let base = 0;
    let offset = 0;
    let playing = false;
    let raf = 0;
    let last = 0;
    let hovered = false;
    let touching = false;
    let suppressClickUntil = 0;

    const createClone = card => {
        const clone = card.cloneNode(true);
        clone.dataset.carouselClone = 'true';
        clone.setAttribute('aria-hidden', 'true');
        clone.querySelectorAll('a, button, [tabindex]').forEach(element => {
            element.setAttribute('tabindex', '-1');
        });
        return clone;
    };

    const measure = () => {
        const gap = parseFloat(window.getComputedStyle(track).columnGap) || 0;
        step = cards[1] ? cards[1].offsetLeft - cards[0].offsetLeft : cards[0].offsetWidth + gap;
        cycle = cards.length * step;
        base = cycle;
    };

    const applyOffset = () => {
        track.style.transform = `translate3d(${-offset}px, 0, 0)`;
    };

    const canPlay = () => !reducedMotion.matches && !hovered && !touching && !document.hidden;

    const frame = now => {
        raf = 0;
        if (!last) last = now;
        const delta = Math.min(64, now - last);
        last = now;

        if (playing) {
            offset += SPEED * delta / 1000;
            if (offset >= base + cycle) offset -= cycle;
            if (offset < base) offset += cycle;
            applyOffset();
        }

        if (playing) raf = window.requestAnimationFrame(frame);
    };

    const startLoop = () => {
        if (raf) return;
        last = 0;
        raf = window.requestAnimationFrame(frame);
    };

    const stopLoop = () => {
        if (raf) {
            window.cancelAnimationFrame(raf);
            raf = 0;
        }
    };

    const syncPlayback = () => {
        playing = canPlay();
        if (playing) {
            startLoop();
        } else {
            stopLoop();
        }
    };

    const rebuild = () => {
        track.querySelectorAll('[data-carousel-clone]').forEach(clone => clone.remove());
        track.prepend(...cards.map(createClone));
        track.append(...cards.map(createClone));
        measure();
        offset = base;
        track.style.transition = 'none';
        applyOffset();
        track.getBoundingClientRect();
        track.style.transition = '';
        syncPlayback();
    };

    section.addEventListener('pointerenter', event => {
        if (event.pointerType === 'touch') return;
        hovered = true;
        syncPlayback();
    });
    section.addEventListener('pointerleave', event => {
        if (event.pointerType === 'touch') return;
        hovered = false;
        syncPlayback();
    });

    document.addEventListener('visibilitychange', syncPlayback);
    reducedMotion.addEventListener('change', syncPlayback);

    viewport.addEventListener('touchstart', () => {
        touching = true;
        suppressClickUntil = 0;
        stopLoop();
    }, { passive: true });

    viewport.addEventListener('touchmove', event => {
        if (event.touches[0]) {
            suppressClickUntil = Date.now() + 800;
        }
    }, { passive: true });

    viewport.addEventListener('touchend', event => {
        touching = event.touches.length > 0;
        if (!touching) {
            suppressClickUntil = Date.now() + 800;
            syncPlayback();
        }
    }, { passive: true });
    viewport.addEventListener('touchcancel', () => {
        touching = false;
        syncPlayback();
    }, { passive: true });

    viewport.addEventListener('click', event => {
        if (Date.now() < suppressClickUntil && event.detail !== 0) {
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }, true);

    let resizeFrame = 0;
    window.addEventListener('resize', () => {
        window.cancelAnimationFrame(resizeFrame);
        resizeFrame = window.requestAnimationFrame(rebuild);
    });

    rebuild();
})();
