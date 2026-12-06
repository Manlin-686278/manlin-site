// 手機選單、複製報名訊息、右下角報名按鈕、捲動淡入。
(function () {
  document.documentElement.classList.add('js');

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

  // 複製報名訊息
  document.querySelectorAll('[data-copy]').forEach(function (b) {
    var label = b.textContent;
    b.addEventListener('click', function () {
      var text = b.getAttribute('data-copy');
      var done = function () {
        b.textContent = b.getAttribute('data-copied') || '已複製';
        setTimeout(function () { b.textContent = label; }, 2400);
      };
      if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(text).then(done, fallback);
      } else { fallback(); }
      function fallback() {
        var t = document.createElement('textarea');
        t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
        document.body.appendChild(t); t.select();
        try { document.execCommand('copy'); done(); } catch (e) {}
        document.body.removeChild(t);
      }
    });
  });

  var io = 'IntersectionObserver' in window;

  // 右下角報名按鈕：在首屏、課程區、報名區、頁尾時先藏起來，避免重複
  var cta = document.querySelector('.float-cta');
  if (cta && io) {
    var visible = new Set();
    var watch = ['.hero', '#course', '#register', '.footer'].map(function (q) { return document.querySelector(q); }).filter(Boolean);
    var ctaObs = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { en.isIntersecting ? visible.add(en.target) : visible.delete(en.target); });
      cta.classList.toggle('is-hidden', visible.size > 0);
    }, { threshold: 0.15 });
    watch.forEach(function (el) { ctaObs.observe(el); });
  }

  // 捲動淡入
  var items = document.querySelectorAll('.reveal');
  if (!io) { items.forEach(function (el) { el.classList.add('is-in'); }); return; }
  var obs = new IntersectionObserver(function (entries) {
    entries.forEach(function (en) {
      if (en.isIntersecting) { en.target.classList.add('is-in'); obs.unobserve(en.target); }
    });
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  items.forEach(function (el) { obs.observe(el); });
})();
