// 網站互動：手機選單、頁首捲動效果、目前區塊標示、複製報名訊息、照片放大、右下角按鈕、捲動淡入。
(function () {
  var doc = document.documentElement;
  doc.classList.add('js');
  var io = 'IntersectionObserver' in window;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 手機選單
  var btn = document.querySelector('.menu');
  var nav = document.getElementById('nav');
  if (btn && nav) {
    var setOpen = function (open) {
      nav.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? '關閉選單' : '開啟選單');
    };
    btn.addEventListener('click', function () { setOpen(!nav.classList.contains('is-open')); });
    nav.addEventListener('click', function (e) { if (e.target.tagName === 'A') setOpen(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setOpen(false); });
  }

  // 點品牌名稱或左下角箭頭：平滑回到最上方
  document.querySelectorAll('a[href="#top"]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
      if (history.replaceState) history.replaceState(null, '', location.pathname + location.search);
      if (nav && nav.classList.contains('is-open') && btn) btn.click();
    });
  });

  // 頁首：捲動後變細、閱讀進度條；回到頁首按鈕
  var bar = document.querySelector('.topbar');
  var progress = document.querySelector('.progress');
  var toTop = document.querySelector('.to-top');
  var ticking = false;
  function onScroll() {
    var y = window.scrollY || doc.scrollTop;
    var max = doc.scrollHeight - window.innerHeight;
    if (bar) bar.classList.toggle('is-scrolled', y > 24);
    if (progress) progress.style.transform = 'scaleX(' + (max > 0 ? Math.min(y / max, 1) : 0) + ')';
    if (toTop) toTop.classList.toggle('is-shown', y > window.innerHeight * 1.2);
    ticking = false;
  }
  window.addEventListener('scroll', function () {
    if (!ticking) { window.requestAnimationFrame(onScroll); ticking = true; }
  }, { passive: true });
  onScroll();

  // 從其他頁點進「#報名表」這類連結時，確實捲到該區塊（長頁面的圖片、字型載入後位置會變，瀏覽器有時停在最上方）
  if (location.hash.length > 1) {
    var userMoved = false;
    var markMoved = function () { userMoved = true; };
    ['wheel', 'touchstart', 'keydown'].forEach(function (ev) { window.addEventListener(ev, markMoved, { once: true, passive: true }); });
    var goHash = function () {
      if (userMoved) return;
      var id = decodeURIComponent(location.hash.slice(1));
      var t = document.getElementById(id);
      if (!t) return;
      var prev = doc.style.scrollBehavior;
      doc.style.scrollBehavior = 'auto';
      t.scrollIntoView({ block: 'start' });
      doc.style.scrollBehavior = prev;
    };
    goHash();
    window.addEventListener('load', function () { goHash(); setTimeout(goHash, 400); });
    // 上方照片陸續載入會把目標往下推：頁面高度變動時持續對齊，最多 6 秒或使用者自己滑動為止
    if ('ResizeObserver' in window) {
      var ro = new ResizeObserver(function () { goHash(); });
      ro.observe(document.body);
      setTimeout(function () { ro.disconnect(); }, 6000);
    }
  }

  // 導覽列：標示目前看到的區塊
  if (io && nav) {
    var links = {};
    nav.querySelectorAll('a[href^="#"]').forEach(function (a) { links[a.getAttribute('href').slice(1)] = a; });
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        var a = links[en.target.id];
        if (!a) return;
        if (en.isIntersecting) {
          Object.keys(links).forEach(function (k) { links[k].classList.remove('is-active'); });
          a.classList.add('is-active');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(links).forEach(function (id) { var el = document.getElementById(id); if (el) spy.observe(el); });
  }

  // 複製報名訊息
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    var label = b.textContent;
    b.addEventListener('click', function () {
      var text = b.getAttribute('data-copy');
      var done = function () {
        b.textContent = b.getAttribute('data-copied') || '已複製';
        setTimeout(function () { b.textContent = label; }, 2400);
      };
      var fallback = function () {
        var t = document.createElement('textarea');
        t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); done(); } catch (e) {}
        document.body.removeChild(t);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else { fallback(); }
    });
  });

  // 活動照片：點一下放大
  var box = document.querySelector('.lightbox');
  if (box && typeof box.showModal === 'function') {
    var boxImg = box.querySelector('img');
    var boxCap = box.querySelector('.lightbox__caption');
    document.querySelectorAll('.gallery__item, .zoomable').forEach(function (item) {
      item.addEventListener('click', function () {
        var img = item.querySelector('img');
        boxImg.src = item.getAttribute('data-full');
        boxImg.alt = img ? img.alt : '';
        boxCap.textContent = item.getAttribute('data-caption') || '';
        box.showModal();
      });
    });
    box.addEventListener('click', function (e) { if (e.target === box) box.close(); });
  }

  // 右下角報名按鈕：在首屏、課程、報名區與頁尾時隱藏，避免重複
  var cta = document.querySelector('.float-cta');
  if (cta && io) {
    var visible = new Set();
    var ctaObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) { visible.add(en.target); } else { visible.delete(en.target); } });
      cta.classList.toggle('is-hidden', visible.size > 0);
    }, { threshold: 0.1 });
    ['.hero', '.aw-hero', '.page-head', '#course', '#info', '#register', '.consult', '.aw-closing', '.footer'].forEach(function (q) {
      var el = document.querySelector(q); if (el) ctaObs.observe(el);
    });
  } else if (cta) { cta.classList.remove('is-hidden'); }

  if (!reduce) {
    // 金色光點：隨機位置、大小、速度
    document.querySelectorAll('[data-motes]').forEach(function (box) {
      var n = parseInt(box.getAttribute('data-motes'), 10) || 12;
      if (window.innerWidth < 600) n = Math.ceil(n * 0.6);
      for (var i = 0; i < n; i++) {
        var m = document.createElement('i');
        var s = 4 + Math.random() * 10;
        m.style.setProperty('--x', (Math.random() * 100).toFixed(1) + '%');
        m.style.setProperty('--s', s.toFixed(1) + 'px');
        m.style.setProperty('--t', (12 + Math.random() * 14).toFixed(1) + 's');
        m.style.setProperty('--d', (-Math.random() * 20).toFixed(1) + 's');
        m.style.setProperty('--dx', ((Math.random() - 0.5) * 120).toFixed(0) + 'px');
        box.appendChild(m);
      }
    });

    // 卡片立體傾斜（只在有滑鼠的裝置）
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      document.querySelectorAll('.tilt').forEach(function (el) {
        var glare = document.createElement('span');
        glare.className = 'glare';
        el.appendChild(glare);
        var max = el.classList.contains('freq') ? 7 : 9;
        el.addEventListener('pointermove', function (e) {
          var r = el.getBoundingClientRect();
          var px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
          el.classList.add('is-tilting');
          el.style.transform = 'perspective(900px) rotateX(' + ((0.5 - py) * max).toFixed(2) + 'deg) rotateY(' +
            ((px - 0.5) * max).toFixed(2) + 'deg) translateY(-6px)';
          el.style.setProperty('--gx', (px * 100).toFixed(1) + '%');
          el.style.setProperty('--gy', (py * 100).toFixed(1) + '%');
        });
        el.addEventListener('pointerleave', function () {
          el.classList.remove('is-tilting');
          el.style.transform = '';
        });
      });
    }

    // 首屏照片後方漣漪：捲動時微微視差
    var ripple = document.querySelector('.ripple');
    if (ripple) {
      window.addEventListener('scroll', function () {
        var y = window.scrollY;
        if (y < window.innerHeight) ripple.style.translate = '0 ' + (y * 0.18).toFixed(1) + 'px';
      }, { passive: true });
    }
  }

  // 捲動淡入
  var items = document.querySelectorAll('.reveal');
  if (!io || reduce) { items.forEach(function (el) { el.classList.add('is-in'); }); return; }
  var obs = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('is-in'); obs.unobserve(en.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  items.forEach(function (el) { obs.observe(el); });
})();
