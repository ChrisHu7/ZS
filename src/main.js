const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const desktopMedia = window.matchMedia('(min-width: 1024px)');
const saveData = navigator.connection?.saveData === true;

function onMediaChange(query, callback) {
  if (query.addEventListener) query.addEventListener('change', callback);
  else query.addListener(callback);
}

function initLoader() {
  const loader = document.querySelector('#site-loader');
  if (!loader) {
    document.body.classList.add('is-loaded');
    return;
  }

  const startedAt = performance.now();
  let finished = false;
  const finish = () => {
    if (finished) return;
    finished = true;
    document.body.classList.add('is-loaded');
    loader.classList.add('is-leaving');
    loader.addEventListener('transitionend', () => loader.remove(), { once: true });
    window.setTimeout(() => loader.remove(), 450);
  };
  const ready = () => {
    const delay = reducedMotion.matches ? 0 : Math.max(0, 250 - (performance.now() - startedAt));
    window.setTimeout(finish, delay);
  };

  if (document.readyState === 'complete') ready();
  else window.addEventListener('load', ready, { once: true });
  window.setTimeout(finish, 2500);
}

function initNavigation() {
  const header = document.querySelector('#site-header');
  const navigation = document.querySelector('#main-navigation');
  const menuButton = document.querySelector('#menu-toggle');
  const backdrop = document.querySelector('#menu-backdrop');
  const dropdowns = [...header.querySelectorAll('[data-dropdown]')].map(item => ({
    item,
    trigger: item.querySelector('[data-trigger]'),
    panel: item.querySelector('[data-panel]'),
    media: item.querySelector('[data-menu-video]'),
  }));
  let active = null;
  let hoverTimer;
  let closeTimer;

  const clearTimers = () => {
    clearTimeout(hoverTimer);
    clearTimeout(closeTimer);
  };

  const update = () => {
    const desktop = desktopMedia.matches;
    const mobileOpen = navigation.dataset.mobile === 'true';
    const activePanel = dropdowns.find(({ item }) => item === active)?.panel;
    header.dataset.open = String(mobileOpen || active !== null);
    backdrop.dataset.open = String(mobileOpen || active !== null);
    navigation.inert = !desktop && !mobileOpen;
    menuButton.setAttribute('aria-expanded', String(mobileOpen));
    menuButton.setAttribute('aria-label', mobileOpen ? '关闭导航' : '打开导航');
    document.body.dataset.menuOpen = String(mobileOpen && !desktop);
    header.style.setProperty('--panel-height', `${desktop && activePanel ? activePanel.firstElementChild.scrollHeight : 0}px`);

    dropdowns.forEach(({ item, trigger, panel, media }) => {
      const expanded = item === active;
      item.dataset.open = String(expanded);
      trigger.setAttribute('aria-expanded', String(expanded));
      panel.dataset.open = String(expanded);
      panel.inert = !expanded;
      if (expanded && desktop && !reducedMotion.matches && !saveData) media?.play().catch(() => {});
      else media?.pause();
    });
  };

  const close = () => {
    clearTimers();
    active = null;
    navigation.dataset.mobile = 'false';
    update();
  };

  dropdowns.forEach(({ item, trigger, panel }, index) => {
    panel.id = `submenu-${index}`;
    trigger.setAttribute('aria-controls', panel.id);
    trigger.addEventListener('pointerenter', event => {
      if (!desktopMedia.matches || event.pointerType !== 'mouse') return;
      clearTimers();
      hoverTimer = setTimeout(() => {
        active = item;
        update();
      }, 80);
    });
    trigger.addEventListener('pointerleave', () => clearTimeout(hoverTimer));
    trigger.addEventListener('click', () => {
      clearTimers();
      active = active === item ? null : item;
      update();
    });
  });

  menuButton.addEventListener('click', () => {
    if (navigation.dataset.mobile === 'true') close();
    else {
      navigation.dataset.mobile = 'true';
      update();
    }
  });
  header.addEventListener('pointerenter', () => clearTimeout(closeTimer));
  header.addEventListener('pointerleave', () => {
    clearTimeout(hoverTimer);
    if (desktopMedia.matches && !header.contains(document.activeElement)) closeTimer = setTimeout(close, 200);
  });
  header.addEventListener('focusout', event => {
    if (event.relatedTarget && !header.contains(event.relatedTarget)) close();
  });
  header.addEventListener('click', event => {
    if (event.target.closest('a')) close();
  });
  backdrop.addEventListener('click', close);

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && header.dataset.open === 'true') {
      const trigger = desktopMedia.matches ? active?.querySelector('[data-trigger]') : menuButton;
      close();
      trigger?.focus();
      return;
    }
    if (event.key !== 'Tab' || desktopMedia.matches || navigation.dataset.mobile !== 'true') return;
    const focusable = [...header.querySelectorAll('a, button')].filter(element =>
      element.getClientRects().length && !element.closest('[inert]') && getComputedStyle(element).visibility !== 'hidden');
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  });

  onMediaChange(desktopMedia, close);
  update();
}

function initHeroVideo() {
  const video = document.querySelector('#hero-video');
  const button = document.querySelector('#video-toggle');
  const icon = document.querySelector('#video-icon');
  if (!video || !button || !icon) return;
  let userPaused = reducedMotion.matches || saveData;
  let motionAllowed = !reducedMotion.matches;
  let visible = true;

  const updateControl = () => {
    button.setAttribute('aria-label', video.paused ? '播放背景视频' : '暂停背景视频');
    button.setAttribute('aria-pressed', String(!video.paused));
    icon.textContent = video.paused ? '▶' : 'Ⅱ';
  };
  const play = () => {
    if (!motionAllowed || !visible || document.hidden) return;
    video.classList.remove('motion-reduce:hidden');
    video.play().catch(updateControl);
  };
  const syncPlayback = () => {
    if (userPaused || !motionAllowed || !visible || document.hidden) video.pause();
    else play();
  };

  video.addEventListener('play', updateControl);
  video.addEventListener('pause', updateControl);
  button.addEventListener('click', () => {
    userPaused = !video.paused;
    if (userPaused) video.pause();
    else {
      motionAllowed = true;
      play();
    }
  });
  document.addEventListener('visibilitychange', syncPlayback);
  onMediaChange(reducedMotion, event => {
    motionAllowed = !event.matches;
    if (event.matches) userPaused = true;
    syncPlayback();
  });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncPlayback();
    }, { threshold: 0.05 }).observe(video);
  }
  updateControl();
  syncPlayback();
}

function initExplodedPhoneIcon() {
  const icon = document.querySelector('#grid-industry > a:nth-of-type(1) > svg[data-exploded-phone-icon]');
  if (!icon) return;

  let visible = !('IntersectionObserver' in window);
  const syncMotion = () => {
    icon.dataset.motion = visible && !document.hidden && !reducedMotion.matches ? 'running' : 'paused';
  };

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncMotion();
    }, { threshold: 0.1 }).observe(icon);
  }
  document.addEventListener('visibilitychange', syncMotion);
  onMediaChange(reducedMotion, syncMotion);
  syncMotion();
}

function initLayeredProductIcon() {
  const icon = document.querySelector('#grid-industry > a:nth-of-type(4) > svg[data-layered-icon]');
  if (!icon) return;

  let visible = !('IntersectionObserver' in window);
  const syncMotion = () => {
    icon.dataset.motion = visible && !document.hidden && !reducedMotion.matches ? 'running' : 'paused';
  };

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      syncMotion();
    }, { threshold: 0.1 }).observe(icon);
  }
  document.addEventListener('visibilitychange', syncMotion);
  onMediaChange(reducedMotion, syncMotion);
  syncMotion();
}

function initProductTabs() {
  const tabs = [...document.querySelectorAll('#products [role="tab"]')];
  const activate = selected => {
    tabs.forEach(tab => {
      const isSelected = tab === selected;
      tab.setAttribute('aria-selected', String(isSelected));
      tab.tabIndex = isSelected ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !isSelected;
    });
  };

  document.querySelectorAll('#products [role="tabpanel"]').forEach(panel => {
    const cards = [...panel.querySelectorAll('[data-product-card]')];
    const button = panel.querySelector('[data-products-more]');
    const extraCards = cards.slice(8);
    extraCards.forEach(card => { card.hidden = true; });
    const moreContainer = panel.querySelector('[data-more-container]');
    moreContainer.hidden = extraCards.length === 0 && !moreContainer.hasAttribute('data-more-always');
    if (extraCards.length === 0) return;
    button.addEventListener('click', () => {
      const expanded = button.getAttribute('aria-expanded') !== 'true';
      extraCards.forEach(card => { card.hidden = !expanded; });
      button.setAttribute('aria-expanded', String(expanded));
      button.querySelector('[data-more-label]').textContent = expanded ? '收起' : '查看更多';
      button.querySelector('[data-more-icon]').textContent = expanded ? '−' : '＋';
    });
  });

  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => activate(tab));
    tab.addEventListener('keydown', event => {
      let next;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else return;
      event.preventDefault();
      activate(tabs[next]);
      tabs[next].focus();
    });
  });
}

function initSolutions() {
  const track = document.querySelector('#solutions-track');
  const previous = document.querySelector('#solutions-prev');
  const next = document.querySelector('#solutions-next');
  const status = document.querySelector('#solutions-status');
  if (!track || !previous || !next || !status) return;
  const cards = [...track.querySelectorAll('[data-solution-card]')];
  let ticking = false;
  const step = () => cards[0].getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || '0');
  const update = () => {
    ticking = false;
    const max = track.scrollWidth - track.clientWidth;
    previous.disabled = track.scrollLeft <= 2;
    next.disabled = track.scrollLeft >= max - 2;
    const first = Math.min(cards.length, Math.round(track.scrollLeft / step()) + 1);
    status.textContent = `${String(first).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')}`;
  };
  const requestUpdate = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };
  const move = direction => {
    track.scrollBy({ left: direction * step(), behavior: reducedMotion.matches ? 'auto' : 'smooth' });
  };

  previous.addEventListener('click', () => move(-1));
  next.addEventListener('click', () => move(1));
  track.addEventListener('scroll', requestUpdate, { passive: true });
  track.addEventListener('keydown', event => {
    if (event.target !== track || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    move(event.key === 'ArrowRight' ? 1 : -1);
  });
  if ('ResizeObserver' in window) new ResizeObserver(update).observe(track);
  else window.addEventListener('resize', update, { passive: true });
  update();
}

function initProductFinder() {
  const root = document.querySelector('#finder');
  if (!root) return;

  const products = Array.isArray(window.FINDER_PRODUCTS) ? window.FINDER_PRODUCTS : [];
  const query = root.querySelector('#finder-query');
  const results = root.querySelector('#finder-results');
  const count = root.querySelector('#finder-count');
  const empty = root.querySelector('#finder-empty');
  const reset = root.querySelector('#finder-reset');
  const boxes = [...root.querySelectorAll('input[data-filter]')];

  const escapeHtml = value => value.replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[char]);

  const selected = key => boxes.filter(box => box.dataset.filter === key && box.checked).map(box => box.value);

  const tagHtml = items => items
    .map(item => `<span class="rounded-sm border border-gray-900/10 px-2 py-0.5 text-xs text-gray-500">${escapeHtml(item)}</span>`)
    .join('');

  const specIcon = {
    form: '<path d="M12 3c3 4.2 6 7 6 10a6 6 0 1 1-12 0c0-3 3-5.8 6-10Z" />',
    pack: '<path d="m12 3 9 5v8l-9 5-9-5V8l9-5Z" /><path d="m3 8 9 5 9-5" /><path d="M12 13v8" />',
    base: '<circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="9" r="2.5" /><circle cx="11" cy="17" r="2.5" /><path d="m9.2 8.3 5.3-.6M8.4 9.4l1.6 5.1M15.6 11.3l-3.1 4" />',
  };
  const specHtml = (icon, value) => `
    <span class="inline-flex items-center gap-2 text-xs text-gray-500">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="size-4 shrink-0 text-gray-400">${specIcon[icon]}</svg>
      ${escapeHtml(value)}
    </span>`;

  const cardHtml = product => `
    <article class="flex flex-col gap-4 rounded-md border border-gray-300 bg-white p-5 transition-[box-shadow,border-color] duration-300 hover:border-blue-700 hover:shadow-lg motion-reduce:transition-none sm:flex-row sm:items-center sm:gap-6 sm:p-6">
      <div class="min-w-0 flex-1">
        <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h3 class="text-base font-semibold text-gray-950">${escapeHtml(product.name)}</h3>
          <span class="rounded-sm bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700">${escapeHtml(product.type)}</span>
        </div>
        <p class="mt-2 text-sm leading-6 text-gray-600">${escapeHtml(product.desc)}</p>
        <div class="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-3">
          ${specHtml('form', product.form)}
          ${specHtml('pack', product.pack)}
          ${specHtml('base', product.base)}
        </div>
        <div class="mt-3 flex flex-wrap gap-2">${tagHtml(product.industries)}</div>
      </div>
      <div class="flex shrink-0 flex-wrap gap-2 self-start sm:flex-col sm:items-stretch sm:self-center">
        <a
          href="#"
          class="inline-flex items-center justify-center gap-2 rounded-md border border-gray-900/16 px-4 py-2 text-sm font-medium text-gray-800 transition-colors duration-300 hover:border-blue-700 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gray-500 motion-reduce:transition-none"
        >
          查看详情
          <span aria-hidden="true">↗</span>
        </a>
        <a
          href="#"
          class="inline-flex items-center justify-center gap-2 rounded-md border border-gray-900/16 px-4 py-2 text-sm font-medium text-gray-600 transition-colors duration-300 hover:border-blue-700 hover:text-blue-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gray-500 motion-reduce:transition-none"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" class="size-4 shrink-0">
            <path d="M12 3v12" />
            <path d="m7 10 5 5 5-5" />
            <path d="M4 19h16" />
          </svg>
          下载 PDF
        </a>
        <a
          href="#footer"
          class="inline-flex items-center justify-center gap-2 rounded-md border border-blue-700 px-4 py-2 text-sm font-medium text-blue-700 transition-colors duration-300 hover:bg-blue-700 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 motion-reduce:transition-none"
        >
          申请样品
        </a>
      </div>
    </article>`;

  const render = () => {
    const keyword = query.value.trim().toLowerCase();
    const industries = selected('industry');
    const types = selected('type');
    const list = products.filter(product => {
      const haystack = `${product.name} ${product.type} ${product.desc} ${product.industries.join(' ')}`.toLowerCase();
      const matchesKeyword = !keyword || haystack.includes(keyword);
      const matchesIndustry = industries.length === 0 || industries.some(item => product.industries.includes(item));
      const matchesType = types.length === 0 || types.includes(product.type);
      return matchesKeyword && matchesIndustry && matchesType;
    });
    count.textContent = `共 ${list.length} 个产品`;
    empty.hidden = list.length !== 0;
    reset.disabled = !keyword && industries.length === 0 && types.length === 0;
    results.innerHTML = list.map(cardHtml).join('');
  };

  query.addEventListener('input', render);
  boxes.forEach(box => box.addEventListener('input', render));
  reset.addEventListener('click', () => {
    query.value = '';
    boxes.forEach(box => { box.checked = false; });
    render();
    query.focus();
  });
  render();
}

function initReveals() {
  const observer = 'IntersectionObserver' in window && !reducedMotion.matches
    ? new IntersectionObserver(entries => {
        entries.forEach(entry => {
          if (!entry.isIntersecting) return;
          const element = entry.target;
          element.classList.add('is-inview');
          observer.unobserve(element);
          window.setTimeout(() => {
            element.classList.remove('is-inview');
            element.removeAttribute('data-reveal');
            element.style.removeProperty('--reveal-delay');
          }, 1000);
        });
      }, { threshold: 0.08, rootMargin: '0px 0px -4% 0px' })
    : null;

  const watch = (element, delay = 0) => {
    if (!observer || reducedMotion.matches) {
      element.classList.add('is-inview');
      return;
    }
    if (delay) element.style.setProperty('--reveal-delay', `${delay}ms`);
    observer.observe(element);
  };

  document.querySelectorAll('[data-reveal]').forEach(element => watch(element));
  ['#grid-industry', '#grid-type', '#solutions-track', '.team-principles'].forEach(selector => {
    const group = document.querySelector(selector);
    if (!group) return;
    [...group.children].forEach((child, index) => {
      child.setAttribute('data-reveal', '');
      watch(child, Math.min(index * 55, 330));
    });
  });
}

function initScrollEffects() {
  const header = document.querySelector('#site-header');
  const hero = document.querySelector('#hero');
  const progress = document.querySelector('#scroll-progress');
  if (!header || !progress) return;
  const media = hero ? [...hero.querySelectorAll('.hero-media')] : [];
  let ticking = false;

  const update = () => {
    ticking = false;
    const y = window.scrollY;
    header.dataset.scrolled = String(y > 12);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.setProperty('--scroll-progress', String(max > 0 ? Math.min(y / max, 1) : 0));
    if (!reducedMotion.matches && desktopMedia.matches && hero && y < hero.offsetHeight) {
      media.forEach(element => { element.style.translate = `0 ${Math.min(y * 0.1, 80)}px`; });
    } else media.forEach(element => { element.style.removeProperty('translate'); });
  };
  const requestUpdate = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };

  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('pageshow', requestUpdate);
  onMediaChange(reducedMotion, requestUpdate);
  onMediaChange(desktopMedia, requestUpdate);
  update();
}

initLoader();
initNavigation();
initHeroVideo();
initExplodedPhoneIcon();
initLayeredProductIcon();
initProductTabs();
initSolutions();
initProductFinder();
initReveals();
initScrollEffects();

const backToTop = document.querySelector('#back-to-top');
if (backToTop) backToTop.addEventListener('click', event => {
  event.preventDefault();
  window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' });
});
