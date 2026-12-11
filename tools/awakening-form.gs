/**
 * 一日覺醒課・線上報名後端（Google Apps Script ＋ Google 試算表）
 *
 * 功能：
 *  - 接收網站報名表，存進「報名名單」工作表（資料只在老師的 Google 帳號裡，不會出現在網頁上）
 *  - 伺服器端再次檢查必填欄位、手機與電子郵件格式
 *  - 擋掉機器人（隱藏欄位）、同一支手機一分鐘內重複送出、同一梯次重複報名
 *  - 依「梯次名額」工作表控管名額：額滿自動改為「候補」
 *  - 寄出報名確認信給學員，並通知老師
 *  - 匯出名單：在試算表選「檔案 → 下載 → Microsoft Excel 或 CSV」
 *
 * 設定步驟請看同一個資料夾的「報名表設定說明.md」。
 */

const CONFIG = {
  REG_SHEET: '報名名單',
  SESSION_SHEET: '梯次名額',
  ADMIN_EMAIL: 'maureen686278@gmail.com',   // 有新報名時通知這個信箱
  SEND_CONFIRMATION: true,                  // 是否寄確認信給學員
  BRAND: '㻴琳 Maureen｜聲音美學・心靈成長',
  COURSE: '一日覺醒課',
  CONTACT: '聯絡電話 0933-925-931｜LINE 諮詢 https://lin.ee/N9G8Po4',
  STATS_SHEET: '報名統計',
};

const REG_HEADERS = ['送出時間', '狀態', '梯次', '姓名', '手機', '電子郵件', 'LINE ID', '人數', '希望獲得', '備註', '個資同意', '來源頁面', '課程'];
const SESSION_HEADERS = ['梯次（要和網站上的梯次文字完全相同）', '名額（人）', '開放報名（是／否）'];

/** 第一次使用：在 Apps Script 編輯器選這個函式按「執行」，會自動建立三張工作表（報名名單、梯次名額、報名統計） */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let reg = ss.getSheetByName(CONFIG.REG_SHEET) || ss.insertSheet(CONFIG.REG_SHEET);
  if (reg.getLastRow() === 0) { reg.appendRow(REG_HEADERS); reg.setFrozenRows(1); }
  let ses = ss.getSheetByName(CONFIG.SESSION_SHEET) || ss.insertSheet(CONFIG.SESSION_SHEET);
  if (ses.getLastRow() === 0) {
    ses.appendRow(SESSION_HEADERS);
    ses.appendRow(['（範例）2026/1/10（六） 10:00-18:00｜台北', 12, '是']);
    ses.setFrozenRows(1);
  }
  if (!ss.getSheetByName(CONFIG.STATS_SHEET)) buildStats_(ss);
}

/**
 * 「報名統計」工作表：全部用公式自動計算，有人報名就會即時更新，不需要手動整理。
 * 想重新產生（例如不小心改壞了）：刪掉這張工作表，再執行一次 setup。
 */
function buildStats_(ss) {
  const st = ss.insertSheet(CONFIG.STATS_SHEET, 0);
  const R = "'" + CONFIG.REG_SHEET + "'!";
  const S = "'" + CONFIG.SESSION_SHEET + "'!";
  st.getRange('A1').setValue('一日覺醒課・報名統計（自動計算，請勿在此輸入資料）');
  st.getRange('A1').setFontSize(14).setFontWeight('bold');

  const summary = [
    ['總報名筆數', '=COUNTIF(' + R + 'D2:D,"?*")'],
    ['正取人數', '=SUMIFS(' + R + 'H2:H,' + R + 'B2:B,"正取")'],
    ['候補人數', '=SUMIFS(' + R + 'H2:H,' + R + 'B2:B,"候補")'],
    ['已取消筆數', '=COUNTIF(' + R + 'B2:B,"已取消")'],
    ['今天新報名（筆）', '=COUNTIFS(' + R + 'A2:A,">="&TODAY())'],
    ['最近 7 天新報名（筆）', '=COUNTIFS(' + R + 'A2:A,">="&(TODAY()-6))'],
  ];
  st.getRange(3, 1, summary.length, 2).setValues(summary.map(function (r) { return [r[0], '']; }));
  summary.forEach(function (r, i) { st.getRange(3 + i, 2).setFormula(r[1]); });
  st.getRange(3, 1, summary.length, 1).setFontWeight('bold');

  const top = 11;
  st.getRange(top - 1, 1).setValue('各梯次統計').setFontWeight('bold').setFontSize(12);
  st.getRange(top, 1, 1, 6).setValues([['梯次', '正取人數', '候補人數', '名額', '剩餘名額', '報名筆數']]).setFontWeight('bold');
  const a = 'A' + (top + 1) + ':A';
  st.getRange(top + 1, 1).setFormula('=IFERROR(SORT(UNIQUE(FILTER(' + R + 'C2:C,' + R + 'C2:C<>""))),"（尚無報名）")');
  st.getRange(top + 1, 2).setFormula('=ARRAYFORMULA(IF(' + a + '="","",IFERROR(SUMIFS(' + R + 'H2:H,' + R + 'C2:C,' + a + ',' + R + 'B2:B,"正取"),0)))');
  st.getRange(top + 1, 3).setFormula('=ARRAYFORMULA(IF(' + a + '="","",IFERROR(SUMIFS(' + R + 'H2:H,' + R + 'C2:C,' + a + ',' + R + 'B2:B,"候補"),0)))');
  st.getRange(top + 1, 4).setFormula('=ARRAYFORMULA(IF(' + a + '="","",IFERROR(VLOOKUP(' + a + ',' + S + 'A2:B,2,FALSE),"")))');
  st.getRange(top + 1, 5).setFormula('=ARRAYFORMULA(IF((' + a + '="")+(D' + (top + 1) + ':D=""),"",D' + (top + 1) + ':D-B' + (top + 1) + ':B))');
  st.getRange(top + 1, 6).setFormula('=ARRAYFORMULA(IF(' + a + '="","",COUNTIFS(' + R + 'C2:C,' + a + ',' + R + 'B2:B,"<>已取消")))');
  // 右側：報名者名單（最新在上），自動從「報名名單」帶入
  st.getRange('H2').setValue('報名者名單（最新在上）').setFontWeight('bold').setFontSize(12);
  st.getRange('H3').setFormula('=QUERY(' + R + 'A1:J,"select C,B,D,E,H,A,J where D is not null order by A desc ' +
    "label C '梯次',B '狀態',D '姓名',E '手機',H '人數',A '報名時間',J '備註'" + '",1)');
  st.getRange('H3:N3').setFontWeight('bold');
  st.setColumnWidth(8, 220);
  st.setColumnWidth(1, 300);
  st.setFrozenRows(1);
  return st;
}

function doGet() {
  return json_({ ok: true, service: 'awakening-form' });
}

function doPost(e) {
  const p = (e && e.parameter) || {};

  // 機器人：隱藏欄位被填寫時，假裝成功但不存檔
  if (p.website) return json_({ ok: true, status: 'confirmed' });

  const d = {
    name: clean_(p.name, 40),
    phone: clean_(p.phone, 20),
    email: clean_(p.email, 120),
    line_id: clean_(p.line_id, 40),
    session: clean_(p.session, 120),
    people: Math.min(Math.max(parseInt(p.people, 10) || 1, 1), 10),
    goal: clean_(p.goal, 500),
    note: clean_(p.note, 500),
    consent: p.consent === '同意',
    page: clean_(p.page, 200),
    course: clean_(p.course, 60) || CONFIG.COURSE,
    topic: p.kind === 'topic',   // 六個主題課程（七脈輪、星盤…）的報名
  };

  // 伺服器端驗證
  const digits = d.phone.replace(/[\s\-()+]/g, '');
  if (d.name.length < 2) return json_({ ok: false, message: '請填寫姓名' });
  if (!/^\d{8,15}$/.test(digits)) return json_({ ok: false, message: '手機號碼格式不正確' });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) return json_({ ok: false, message: '電子郵件格式不正確' });
  if (!d.session) return json_({ ok: false, message: '請選擇課程梯次' });
  if (!d.consent) return json_({ ok: false, message: '請勾選同意個人資料蒐集與使用' });

  // 同一支手機 60 秒內只能送一次
  const cache = CacheService.getScriptCache();
  const rateKey = 'rate:' + digits;
  if (cache.get(rateKey)) return json_({ ok: false, message: '送出太頻繁，請稍候一分鐘再試' });
  cache.put(rateKey, '1', 60);

  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    if (!ss.getSheetByName(CONFIG.REG_SHEET)) setup();
    const reg = ss.getSheetByName(CONFIG.REG_SHEET);
    if (reg.getRange(1, REG_HEADERS.length).getValue() === '') reg.getRange(1, REG_HEADERS.length).setValue('課程');   // 舊版試算表補上「課程」欄
    const rows = reg.getLastRow() > 1 ? reg.getRange(2, 1, reg.getLastRow() - 1, REG_HEADERS.length).getValues() : [];

    // 同一梯次、同一支手機已報名過 → 不重複存檔（主題課程可以重複預約，只擋 3 天內的重複送出）
    const since = Date.now() - 3 * 24 * 60 * 60 * 1000;
    const dup = rows.some(function (r) {
      return String(r[2]) === d.session && String(r[4]).replace(/\D/g, '') === digits.replace(/\D/g, '') && String(r[1]) !== '已取消' &&
        (!d.topic || (r[0] instanceof Date && r[0].getTime() > since));
    });
    if (dup) return json_({ ok: true, status: 'duplicate' });

    // 名額控管
    let status = '正取';
    const rule = findSession_(ss, d.session);
    if (rule) {
      const taken = rows.reduce(function (sum, r) {
        return String(r[2]) === d.session && String(r[1]) === '正取' ? sum + (parseInt(r[7], 10) || 1) : sum;
      }, 0);
      if (!rule.open || (rule.capacity > 0 && taken + d.people > rule.capacity)) status = '候補';
    }

    reg.appendRow([new Date(), status, d.session, safe_(d.name), "'" + d.phone, safe_(d.email), safe_(d.line_id),
      d.people, safe_(d.goal), safe_(d.note), '同意', d.page, d.course]);

    notify_(d, status);
    return json_({ ok: true, status: status === '候補' ? 'waitlist' : 'confirmed' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, message: '系統忙碌中' });
  } finally {
    try { lock.releaseLock(); } catch (e2) { /* 略過 */ }
  }
}

function findSession_(ss, name) {
  const sh = ss.getSheetByName(CONFIG.SESSION_SHEET);
  if (!sh || sh.getLastRow() < 2) return null;
  const vals = sh.getRange(2, 1, sh.getLastRow() - 1, 3).getValues();
  for (let i = 0; i < vals.length; i++) {
    if (String(vals[i][0]).trim() === name) {
      return { capacity: parseInt(vals[i][1], 10) || 0, open: String(vals[i][2]).trim() !== '否' };
    }
  }
  return null;
}

function notify_(d, status) {
  const waiting = status === '候補';
  if (CONFIG.SEND_CONFIRMATION) {
    const body = [
      d.name + ' 您好：',
      '',
      '感謝您為自己留下一段美好的時光。',
      waiting ? '您選擇的梯次目前已額滿，已為您登記候補，有名額時將優先通知您。'
              : '我們已收到您的預約，將盡快與您聯繫，確認繳費與上課細節。',
      '',
      '課程：' + d.course,
      d.topic ? null : '梯次：' + d.session,
      '人數：' + d.people + ' 位',
      '',
      (d.topic || d.course.indexOf('覺醒') === -1) ? '㻴琳聲音美學期待與您相遇。' : '㻴琳聲音美學期待與您相遇，共同展開一場屬於自己的覺醒之旅。',
      '',
      CONFIG.BRAND,
      CONFIG.CONTACT,
      '（此信由系統自動寄出；如有問題，直接回覆這封信即可）',
    ].filter(function (x) { return x !== null; }).join('\n');
    MailApp.sendEmail({ to: d.email, subject: '【' + d.course + '】' + (waiting ? '候補登記' : '預約確認') + '｜' + CONFIG.BRAND,
      body: body, name: '㻴琳聲音美學', replyTo: CONFIG.ADMIN_EMAIL });
  }
  if (CONFIG.ADMIN_EMAIL) {
    MailApp.sendEmail({ to: CONFIG.ADMIN_EMAIL, subject: '【新報名・' + status + '】' + (d.topic ? d.course : d.session) + '｜' + d.name,
      body: ['姓名：' + d.name, '手機：' + d.phone, 'Email：' + d.email, 'LINE ID：' + (d.line_id || '—'),
        '課程：' + d.course, '梯次：' + d.session, '人數：' + d.people, '希望獲得：' + (d.goal || '—'), '備註：' + (d.note || '—')].join('\n'),
      replyTo: d.email });
  }
}

function clean_(v, max) { return String(v || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, max); }
// 避免試算表把內容當成公式執行
function safe_(v) { return /^[=+\-@]/.test(v) ? "'" + v : v; }
function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
