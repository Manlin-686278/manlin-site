/* 一日覺醒課・課程頁：淡入效果與線上報名表單
   報名資料會送到後台「一日覺醒課」→「報名表送出網址」設定的 Google 試算表（Apps Script）。
   尚未設定時，會改為開啟電子郵件，把填好的內容帶入信件，訪客按下寄出即可。 */
(function () {
  'use strict';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 淡入 ----------
  var fades = document.querySelectorAll('.aw-fade');
  if (!('IntersectionObserver' in window) || reduce) {
    fades.forEach(function (el) { el.classList.add('is-in'); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    fades.forEach(function (el) { io.observe(el); });
  }

  // ---------- 報名表單 ----------
  var form = document.getElementById('aw-form');
  if (!form) return;
  var done = document.getElementById('aw-done');
  var status = form.querySelector('.aw-form__status');
  var btn = form.querySelector('button[type="submit"]');
  var btnLabel = btn.textContent;
  var loadedAt = Date.now();
  var sending = false;

  var rules = {
    name: function (v) { return v.length >= 2 ? '' : '請填寫您的姓名'; },
    phone: function (v) {
      var d = v.replace(/[\s\-()]/g, '');
      if (!d) return '請填寫手機號碼';
      return /^(09\d{8}|\+?886-?9\d{8}|\+?\d{8,15})$/.test(d) ? '' : '手機號碼格式不正確，例如 0912-345-678';
    },
    email: function (v) {
      if (!v) return '請填寫電子郵件';
      return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : '電子郵件格式不正確';
    },
    session: function (v) { return v ? '' : '請選擇課程梯次'; },
    consent: function (v, el) { return el.checked ? '' : '請勾選同意個人資料蒐集與使用'; }
  };

  function showError(name, msg) {
    var el = form.elements[name];
    var box = document.getElementById('e-' + name);
    var field = el && el.closest ? el.closest('.aw-field') : null;
    if (box) box.textContent = msg;
    if (field) field.classList.toggle('has-error', !!msg);
    if (el && el.setAttribute) el.setAttribute('aria-invalid', msg ? 'true' : 'false');
    if (el && box) el.setAttribute('aria-describedby', box.id);
  }

  function validate() {
    var firstBad = null;
    Object.keys(rules).forEach(function (name) {
      var el = form.elements[name];
      if (!el) return;
      var msg = rules[name]((el.value || '').trim(), el);
      showError(name, msg);
      if (msg && !firstBad) firstBad = el;
    });
    if (firstBad) firstBad.focus();
    return !firstBad;
  }

  Object.keys(rules).forEach(function (name) {
    var el = form.elements[name];
    if (!el) return;
    el.addEventListener(el.type === 'checkbox' || el.tagName === 'SELECT' ? 'change' : 'blur', function () {
      showError(name, rules[name]((el.value || '').trim(), el));
    });
  });

  function collect() {
    var data = {};
    ['name', 'phone', 'email', 'line_id', 'session', 'people', 'goal', 'note'].forEach(function (k) {
      var el = form.elements[k];
      data[k] = el ? (el.value || '').trim() : '';
    });
    var opt = form.elements.session.selectedOptions && form.elements.session.selectedOptions[0];
    data.session_full = opt && opt.getAttribute('data-full') === '1' ? '1' : '';
    data.consent = form.elements.consent.checked ? '同意' : '';
    data.course = form.getAttribute('data-course') || '一日覺醒課';
    // 主題課程（七脈輪、星盤…）：希望時段併入備註，方便在試算表一起看
    if (form.getAttribute('data-kind') === 'topic') {
      data.kind = 'topic';
      var pref = form.elements.pref ? (form.elements.pref.value || '').trim() : '';
      if (pref) data.note = '希望時段：' + pref + (data.note ? '｜' + data.note : '');
    }
    data.page = location.href.split('#')[0];
    return data;
  }

  function finish(extra) {
    form.hidden = true;
    done.hidden = false;
    done.querySelector('.aw-done__title').textContent = form.getAttribute('data-success-title');
    done.querySelector('.aw-done__text').textContent = form.getAttribute('data-success-text');
    done.querySelector('.aw-done__extra').textContent = extra || '';
    done.focus();
    done.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
  }

  function setStatus(msg, isError) {
    status.textContent = msg;
    status.classList.toggle('is-error', !!isError);
  }

  function mailFallback(data) {
    var to = form.getAttribute('data-mailto');
    var lines = [
      '課程：' + data.course,
      data.kind === 'topic' ? null : '梯次：' + data.session,
      '姓名：' + data.name,
      '手機：' + data.phone,
      '電子郵件：' + data.email,
      'LINE ID：' + (data.line_id || '—'),
      '報名人數：' + data.people + ' 位',
      '希望獲得：' + (data.goal || '—'),
      '備註：' + (data.note || '—'),
      '個人資料蒐集與使用：同意'
    ];
    var href = 'mailto:' + to + '?subject=' + encodeURIComponent('【報名】' + data.course + '｜' + data.name) +
      '&body=' + encodeURIComponent(lines.filter(function (x) { return x !== null; }).join('\n'));
    window.location.href = href;
    finish('已為您開啟電子郵件，請確認內容後按下「傳送」，即完成預約。若沒有自動開啟，也歡迎直接透過 LINE 或電話與我們聯繫。');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (sending) return;
    setStatus('');
    if (!validate()) { setStatus('請確認標示紅字的欄位。', true); return; }

    // 防機器人：隱藏欄位有值、或開啟頁面不到 3 秒就送出，都不處理
    if (form.elements.website.value || Date.now() - loadedAt < 3000) {
      setStatus('送出太快了，請稍候幾秒再試一次。', true);
      return;
    }

    var data = collect();

    // 防止重複送出：同一支手機、同一梯次，10 分鐘內只送一次
    var key = 'aw-sent:' + data.phone.replace(/\D/g, '') + ':' + data.session;
    try {
      var last = parseInt(localStorage.getItem(key) || '0', 10);
      if (Date.now() - last < 10 * 60 * 1000) {
        finish('您剛剛已經送出過這個梯次的預約，我們已收到，無需重複填寫。');
        return;
      }
    } catch (err) { /* 瀏覽器不允許儲存時略過 */ }

    var endpoint = form.getAttribute('data-endpoint');
    if (!endpoint) { mailFallback(data); return; }

    sending = true;
    btn.disabled = true;
    btn.textContent = '送出中…';
    setStatus('正在為您保留位置，請稍候。');

    var body = new URLSearchParams();
    Object.keys(data).forEach(function (k) { body.append(k, data[k]); });

    fetch(endpoint, { method: 'POST', body: body })
      .then(function (res) { return res.json(); })
      .then(function (json) {
        if (!json || !json.ok) throw new Error((json && json.message) || '送出失敗');
        try { localStorage.setItem(key, String(Date.now())); } catch (err) { /* 略過 */ }
        var extra = json.status === 'waitlist' ? form.getAttribute('data-waitlist-text')
          : json.status === 'duplicate' ? '您先前已預約過這個梯次，我們已收到，無需重複填寫。'
          : '確認信已寄到您的電子郵件（若沒看到，請查看垃圾郵件匣）。';
        finish(extra);
      })
      .catch(function (err) {
        sending = false;
        btn.disabled = false;
        btn.textContent = btnLabel;
        setStatus((err && err.message && err.message !== 'Failed to fetch' ? err.message + '。' : '目前無法連線送出。') + '請稍後再試，或直接透過 LINE、電話與我們聯繫。', true);
      });
  });
})();
