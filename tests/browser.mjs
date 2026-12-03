import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const runtime = process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES;
const { chromium } = require(runtime ? runtime + '/playwright' : 'playwright');
const fixtureUrl = process.env.VAULT_FIXTURE_URL || 'http://127.0.0.1:4174/';
const liveUrl = process.env.VAULT_LIVE_URL || 'http://127.0.0.1:4173/';
const browser = await chromium.launch({ executablePath:process.env.CHROMIUM_PATH || '/usr/bin/chromium',
  args:['--no-sandbox'] });
const problems = [];
const observe = (page) => {
  page.on('pageerror',(error) => problems.push(error.message));
  page.on('console',(message) => {
    if (message.type() === 'error') problems.push(message.text());
  });
};
const named = (page,role,name) => page.getByRole(role,{ name,exact:true });
const heading = (page,name) => named(page,'heading',name).waitFor();
const click = (page,role,name) => named(page,role,name).click();
const route = (page,hash,base = fixtureUrl) => page.goto(new URL('#/' + hash,base).href);
const controlled = (page) => page.waitForFunction(() => navigator.serviceWorker?.controller);
const hashIs = (page,hash) => page.waitForFunction((val) => location.hash === '#/' + val,hash);
const textIncludes = (page,selector,text) => page.waitForFunction(
  ({ selector,text }) => document.querySelector(selector)?.textContent.includes(text),{ selector,text });
const width = (page) => page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
const checkWidth = async (page,description) => {
  const [client,scroll] = await width(page);
  assert.ok(scroll <= client + 1,`${description}: page width ${scroll}, viewport ${client}`);
};
const answered = async (page,rating) => {
  await click(page,'button','解答を表示');
  await heading(page,'解答');
  await click(page,'button',rating);
};

try {
  const context = await browser.newContext({ viewport:{ width:1440,height:980 }, acceptDownloads:true });
  const page = await context.newPage();
  observe(page);
  await route(page,'home');
  await heading(page,'英単語帳');
  assert.match(await page.locator('main').innerText(),/3,016/);
  assert.equal(await page.locator('.total-stat strong').innerText(),'0 / 3,016 語');
  if (process.env.VAULT_SCREENSHOTS) await page.screenshot({ path:'/tmp/vault-home.png',fullPage:true });
  assert.equal(await named(page,'link','意味分類').getAttribute('aria-current'),'page');
  await click(page,'link','番号順');
  await page.getByRole('link',{ name:/^本編を読む/ }).click();
  await heading(page,'agree');
  await click(page,'link','一覧に戻る');
  await heading(page,'単語一覧');
  await textIncludes(page,'.result-count','100 件');
  await page.waitForFunction(() => document.activeElement.dataset.wordLink === 'main:1');
  assert.equal(await page.locator('.word-list .word-row').count(),100);
  await named(page,'combobox','範囲').selectOption('2201:2300');
  await page.waitForFunction(() => document.querySelector('[data-word-link="main:2201"]'));
  assert.equal(await page.locator('.word-list .word-row').count(),100);
  await route(page,'word/main/100');
  await page.locator('a[data-neighbor=next]').first().click();
  await hashIs(page,'word/main/101');
  await click(page,'link','一覧に戻る');
  await heading(page,'単語一覧');
  assert.equal(await named(page,'combobox','範囲').inputValue(),'101:200');
  await page.waitForFunction(() => document.activeElement.dataset.wordLink === 'main:101');
  await route(page,'home');
  await page.getByRole('link',{ name:/^基礎編を読む/ }).click();
  await heading(page,'the');
  await click(page,'link','一覧に戻る');
  await heading(page,'単語一覧');
  await textIncludes(page,'.result-count','50 件');
  await named(page,'combobox','範囲').selectOption('701:716');
  await textIncludes(page,'.result-count','16 件');
  assert.equal(await page.locator('.word-row').count(),16);
  await route(page,'word/basic/51');
  await page.waitForFunction(() => document.querySelector('[data-word="basic:51"]'));
  await click(page,'link','ホーム');
  await heading(page,'英単語帳');
  assert.equal(await page.getByRole('link',{ name:/^本編を読む/ }).getAttribute('href'),'#/word/main/101');
  assert.equal(await page.getByRole('link',{ name:/^基礎編を読む/ }).getAttribute('href'),'#/word/basic/51');
  await click(page,'link','単語帳');
  await heading(page,'単語一覧');
  assert.equal(await named(page,'combobox','範囲').inputValue(),'51:100');
  const edition = page.getByRole('navigation',{ name:'教材の切り替え' });
  await edition.getByRole('link',{ name:'本編',exact:true }).click();
  await page.waitForFunction(() => document.querySelector('select[name="range"]').value === '101:200');
  await click(page,'link','番号順');
  await heading(page,'単語帳');
  await page.locator('.volume').filter({ hasText:'本編' }).getByRole('link',{name:'範囲を選ぶ'}).click();
  await heading(page,'本編');
  await page.locator('.custom-range summary').click();
  await named(page,'spinbutton','開始番号').fill('1');
  await named(page,'spinbutton','終了番号').fill('6');
  await click(page,'button','単語一覧');
  await heading(page,'単語一覧');
  await textIncludes(page,'.result-count','6 件');
  await page.locator('select[name=order]').selectOption('alpha');
  await page.waitForFunction(() => location.hash.includes('order=alpha'));
  await named(page,'checkbox','日本語を隠す').check();
  await page.waitForFunction(() => location.hash.includes('hide=1'));
  await page.waitForFunction(() => document.querySelectorAll('.word-col small').length === 0);
  await page.locator('.word-row-link').filter({ hasText:'agree' }).first().click();
  await heading(page,'agree');
  await page.locator('.detail-side').waitFor();
  assert.equal(await page.locator('.example').count(),2);
  assert.equal(await page.locator('.sense').count(),4);
  assert.equal(await page.locator('.lesson-section').count(),7);
  assert.match(await page.locator('.entry-meta').innerText(),/動詞.*名詞/);
  await click(page,'button','☆ 保存');
  await named(page,'button','★ 保存済み').waitFor();
  await page.locator('select[name=word-level]').selectOption('unsure');
  await page.locator('select[name=jump-section]').selectOption('usage');
  await page.waitForFunction(() => document.activeElement.id === 'section-usage');
  await page.locator('.sense > summary').first().click();
  assert.equal(await page.locator('.sense').first().getAttribute('open'),null);
  await page.locator('.sense > summary').first().click();
  if (process.env.VAULT_SCREENSHOTS) {
    await page.evaluate(() => scrollTo(0,0));
    await page.screenshot({ path:'/tmp/vault-entry.png' });
  }
  await route(page,'word/main/2');
  await heading(page,'oppose');
  assert.equal(await page.locator('.example').count(),20);
  assert.equal(await page.locator('#section-origin').count(),0);
  await page.keyboard.press('ArrowRight');
  await heading(page,'advise');
  assert.equal(await page.locator('.example').count(),55);
  await route(page,'word/main/4');
  await heading(page,'tip');
  await heading(page,'教材制作中');
  await named(page,'spinbutton','単語番号').fill('2274');
  await click(page,'button','移動');
  await heading(page,'immense');

  await route(page,'search');
  await heading(page,'検索');
  await named(page,'searchbox','検索語').fill('同意する');
  await click(page,'button','検索');
  await textIncludes(page,'.word-row','agree');
  await textIncludes(page,'.word-row','完全一致');
  await named(page,'searchbox','検索語').fill('Test 55');
  await textIncludes(page,'.word-row','advise');
  await named(page,'searchbox','検索語').fill('0002');
  await textIncludes(page,'.word-list','基礎編');
  await textIncludes(page,'.word-list','本編');
  await page.locator('select[name=book]').selectOption('main');
  await page.waitForFunction(() => !document.querySelector('.word-list')?.textContent.includes('基礎編') && document.querySelector('.word-list')?.textContent.includes('oppose'));
  await route(page,'bookmarks');
  await heading(page,'ブックマーク');
  await textIncludes(page,'.word-row','agree');
  await route(page,'review?kind=weak');
  await heading(page,'復習・周回');
  await textIncludes(page,'.word-row','agree');
  await route(page,'review?kind=unlearned');
  await textIncludes(page,'.result-count','3,016');

  await route(page,'settings');
  await heading(page,'設定');
  await click(page,'button','ダーク');
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  await click(page,'button','ライト');
  const hex = named(page,'textbox','ハイライトのHEX');
  await hex.fill('#0846ad');
  assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--highlight')),'#0846ad');
  await hex.press('Tab');
  await named(page,'checkbox','強調箇所を隠す').check();
  await route(page,'word/main/1');
  await heading(page,'agree');
  await page.locator('.mask').first().waitFor();
  assert.equal(await page.locator('.mask').first().getAttribute('aria-pressed'),'false');
  await page.locator('.mask').first().click();
  assert.equal(await page.locator('.mask').first().getAttribute('aria-pressed'),'true');
  assert.equal(await page.locator('.mask').first().evaluate((el) => getComputedStyle(el).color),'rgb(8, 70, 173)');
  await page.reload();
  await heading(page,'agree');
  assert.equal(await page.locator('.mask').first().getAttribute('aria-pressed'),'false');
  assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--highlight')),'#0846ad');
  await page.locator('#section-summary').scrollIntoViewIfNeeded();
  const readingPosition = await page.evaluate(() => scrollY);
  assert.ok(readingPosition > 100);
  await page.waitForTimeout(325);
  await page.reload();
  await heading(page,'agree');
  await page.waitForFunction((y) => Math.abs(scrollY-y) < 12,readingPosition);

  await route(page,'study?book=main&from=1&to=3');
  await heading(page,'学習条件');
  await textIncludes(page,'#eligible','出題可能 3 語');
  await click(page,'button','学習を開始');
  await heading(page,'暗記・テスト');
  await answered(page,'覚えた');
  await click(page,'link','中断して保存');
  await heading(page,'学習を再開');
  await page.reload();
  await click(page,'link','再開する');
  await textIncludes(page,'.quiz-word','oppose');
  await answered(page,'曖昧');
  await textIncludes(page,'.quiz-word','advise');
  await answered(page,'覚えていない');
  await heading(page,'学習結果');
  await click(page,'button','次の周回 · 2語');
  await textIncludes(page,'.quiz-progress','2 周目');
  await textIncludes(page,'.quiz-word','oppose');
  await answered(page,'覚えた');
  await textIncludes(page,'.quiz-word','advise');
  await answered(page,'覚えた');
  await heading(page,'学習結果');
  assert.equal(await named(page,'button','次の周回 · 0語').isDisabled(),true);
  await click(page,'button','全単語を再出題');
  await textIncludes(page,'.quiz-progress','3 周目');
  await textIncludes(page,'.quiz-word','agree');

  await controlled(page);
  await context.setOffline(true);
  await page.reload();
  await heading(page,'暗記・テスト');
  await answered(page,'覚えた');
  await textIncludes(page,'.quiz-word','oppose');
  await answered(page,'覚えた');
  await textIncludes(page,'.quiz-word','advise');
  await answered(page,'覚えた');
  await heading(page,'学習結果');
  await click(page,'link','記録');
  await heading(page,'学習記録');
  assert.equal(await page.locator('.history li').count(),3);
  await route(page,'settings');
  await textIncludes(page,'#offline-state','オフラインで起動');
  const download = page.waitForEvent('download');
  await click(page,'button','JSONを書き出す');
  const backup = await (await download).path();
  const content = JSON.parse(await readFile(backup,'utf8'));
  assert.equal(content.data.history.length,3);
  assert.equal(content.data.prefs.colors.highlight,'#0846ad');
  assert.ok(content.data.progress['main:1'].bookmarked);
  page.once('dialog',(dialog) => dialog.dismiss());
  await click(page,'button','学習データと設定を初期化');
  assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--highlight')),'#0846ad');
  page.once('dialog',(dialog) => dialog.accept());
  await click(page,'button','学習データと設定を初期化');
  await page.waitForFunction(() => document.documentElement.style.getPropertyValue('--highlight') === '#c0102e');
  page.once('dialog',(dialog) => dialog.accept());
  await page.locator('#restore-file').setInputFiles({ name:'vault.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(content)) });
  await textIncludes(page,'#status','復元しました');
  assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--highlight')),'#0846ad');
  await click(page,'link','記録');
  await heading(page,'学習記録');
  assert.equal(await page.locator('.history li').count(),3);
  await context.setOffline(false);

  for (const [mode,label,prompt] of [
    ['ja','日本語 → 英語','同意する'],['core','コアイメージ','agree'],
    ['cloze','例文穴埋め','highlighted phrase'],['sheet','赤シート','agree'],
  ]) {
    await route(page,'study?book=main&from=1&to=1');
    await heading(page,'学習条件');
    await named(page,'radio',label).check();
    await click(page,'button','学習を開始');
    await heading(page,'暗記・テスト');
    await textIncludes(page,'.quiz-question',prompt);
    if (mode === 'cloze' || mode === 'sheet') assert.ok(await page.locator('.mask').count());
    await answered(page,mode === 'cloze' ? '曖昧' : '覚えた');
    if (mode === 'cloze') {
      await textIncludes(page,'.quiz-question h2','2 / 2');
      await answered(page,'覚えた');
    }
    await heading(page,'学習結果');
    if (mode === 'cloze') await textIncludes(page,'.word-row','曖昧');
  }

  const mobile = await browser.newContext({ viewport:{ width:390,height:844 }, isMobile:true,hasTouch:true,deviceScaleFactor:2 });
  const pocket = await mobile.newPage();
  observe(pocket);
  await route(pocket,'home');
  await heading(pocket,'英単語帳');
  await checkWidth(pocket,'mobile home');
  if (process.env.VAULT_SCREENSHOTS) await pocket.screenshot({ path:'/tmp/vault-mobile.png',fullPage:true });
  await route(pocket,'word/main/2');
  await heading(pocket,'oppose');
  const cdp = await mobile.newCDPSession(pocket);
  const swipe = async (from,to) => {
    const send = (type,point) => cdp.send('Input.dispatchTouchEvent',{ type,touchPoints:point ? [point] : [] });
    await send('touchStart',from);
    for (let i=1;i<=5;i++) await send('touchMove',{ x:from.x+(to.x-from.x)*i/5,y:from.y+(to.y-from.y)*i/5 });
    await send('touchEnd');
  };
  const core = await pocket.locator('#section-core').boundingBox();
  const y = core.y + core.height * .6;
  await swipe({ x:300,y },{ x:90,y:y + 4 });
  await heading(pocket,'advise');
  await swipe({ x:120,y:590 },{ x:110,y:395 });
  await hashIs(pocket,'word/main/3');
  await pocket.waitForFunction(() => scrollY > 0);
  const controls = pocket.getByRole('navigation',{ name:'単語の移動',exact:true });
  async function bottomIsReachable(p, selector) {
    const geometry = await p.locator(selector).evaluate((bar) => {
      const rect = bar.getBoundingClientRect();
      const target = bar.querySelector('a:last-child,button:last-child');
      const hit = target.getBoundingClientRect();
      return { cssPosition:getComputedStyle(bar).position, bottom:rect.bottom, viewport:innerHeight, height:hit.height,
        hit:document.elementFromPoint(hit.x+hit.width/2,hit.y+hit.height/2)?.closest('a,button') === target,
        width:innerWidth, pointer:matchMedia('(pointer: coarse)').matches, touch:navigator.maxTouchPoints };
    });
    assert.ok(geometry.cssPosition === 'fixed' && Math.abs(geometry.bottom-geometry.viewport) < 2 &&
      geometry.height >= 44 && geometry.hit,JSON.stringify(geometry));
  }
  await bottomIsReachable(pocket,'.reading-controls');
  assert.equal(await pocket.getByRole('navigation',{name:'メインメニュー',exact:true}).isVisible(),false);
  await pocket.locator('.entry-tools input').focus();
  await pocket.keyboard.press('Tab');
  assert.equal(await pocket.evaluate(() => document.activeElement.textContent.trim()),'移動');
  await controls.getByRole('link',{ name:'一覧に戻る',exact:true }).tap();
  await heading(pocket,'単語一覧');
  await pocket.waitForFunction(() => document.activeElement.dataset.wordLink === 'main:3');
  await route(pocket,'study?book=main&from=3&to=3&mode=sheet');
  await click(pocket,'button','学習を開始');
  await heading(pocket,'暗記・テスト');
  await bottomIsReachable(pocket,'.quiz-controls');
  await pocket.locator('.quiz-question').evaluate((question) => scrollTo(0,question.scrollHeight));
  await bottomIsReachable(pocket,'.quiz-controls');
  await click(pocket,'button','解答を表示');
  await heading(pocket,'解答');
  await bottomIsReachable(pocket,'.quiz-controls');
  await click(pocket,'button','覚えた');
  await heading(pocket,'学習結果');
  await mobile.close();

  const landscape = await browser.newContext({ viewport:{ width:844,height:390 }, isMobile:true,hasTouch:true });
  const widePhone = await landscape.newPage();
  observe(widePhone);
  await route(widePhone,'word/main/3');
  await heading(widePhone,'advise');
  await bottomIsReachable(widePhone,'.reading-controls');
  await checkWidth(widePhone,'mobile landscape');
  await landscape.close();

  for (const [w,h] of [[320,740],[390,844],[768,1024],[1024,768],[1440,980]]) {
    await page.setViewportSize({ width:w,height:h });
    for (const [path,name] of [['home','英単語帳'],['book/main','本編'],['words/main','単語一覧'],
      ['word/main/3','advise'],['study','学習条件'],['result','学習結果'],['review','復習・周回'],
      ['search','検索'],['records','学習記録'],['bookmarks','ブックマーク'],['settings','設定']]) {
      await route(page,path);
      await heading(page,name);
      await checkWidth(page,w + ' ' + path);
    }
  }

  const classified = await browser.newPage({viewport:{width:390,height:844}});
  observe(classified);
  await route(classified,'home');
  await heading(classified,'英単語帳');
  await click(classified,'link','番号順');
  await classified.locator('.volumes').waitFor();
  await textIncludes(classified,'.book-section','基礎編');
  await classified.evaluate(() => location.hash = '#/home');
  await classified.locator('.volumes').waitFor();
  await classified.reload();
  await classified.locator('.volumes').waitFor();
  await click(classified,'link','意味分類');
  const verbScope = classified.locator('.classification-list a[href="#/semantic/V"]');
  await verbScope.click();
  await heading(classified,'動詞');
  await checkWidth(classified,'意味分類・スマートフォン');
  await click(classified,'link','まとめて読む');
  await heading(classified,'be');
  const first = await classified.locator('.word-article').getAttribute('data-word');
  await classified.locator('.reading-controls a[data-neighbor=next]').click();
  await classified.waitForFunction(id=>document.querySelector('.word-article')?.dataset.word !== id,first);
  const continued = await classified.locator('.word-article').getAttribute('data-word');
  await click(classified,'link','Vault ホーム');
  await heading(classified,'前回の続き');
  await classified.reload();
  assert.match(await named(classified,'link','続きを読む').getAttribute('href'),/category=V/);
  await click(classified,'link','続きを読む');
  await classified.waitForFunction(id=>document.querySelector('.word-article')?.dataset.word === id,continued);
  await click(classified,'link','一覧に戻る');
  await classified.waitForFunction(id=>document.activeElement.dataset.wordLink === id,continued);
  await click(classified,'link','分類に戻る');
  await classified.locator('.classification-list a[href="#/semantic/V01"]').click();
  await heading(classified,'存在・時間');
  await click(classified,'link','まとめて読む');
  await heading(classified,'be');
  await route(classified,'semantic/V');
  await classified.locator('.classification-actions').getByRole('link',{name:'暗記・テスト',exact:true}).click();
  await heading(classified,'学習条件');
  assert.equal(await named(classified,'combobox','範囲').inputValue(),'V');
  assert.equal(await named(classified,'combobox','出題順').inputValue(),'semantic');
  await textIncludes(classified,'#eligible','出題可能 4 語');
  await click(classified,'button','学習を開始');
  await heading(classified,'暗記・テスト');
  await textIncludes(classified,'.quiz-scope','動詞');
  await answered(classified,'覚えた');
  await click(classified,'link','中断して保存');
  await classified.reload();
  await click(classified,'link','再開する');
  await textIncludes(classified,'.quiz-progress','2 / 4 語');
  await route(classified,'semantic/V');
  await textIncludes(classified,'.classification-count','習得 1 語');
  await classified.locator('.classification-actions').getByRole('link',{name:'復習',exact:true}).click();
  await heading(classified,'復習・周回');
  await textIncludes(classified,'.classification-count','習得 1 /');
  assert.equal(await named(classified,'combobox','範囲').inputValue(),'V');
  assert.match(await named(classified,'link','この条件で学習').getAttribute('href'),/category=V&level=notLearned/);
  await checkWidth(classified,'範囲を指定した復習');
  await controlled(classified);
  await classified.context().setOffline(true);
  await classified.reload();
  await heading(classified,'復習・周回');
  await textIncludes(classified,'.classification-count','習得 1 /');
  await classified.context().setOffline(false);
  await classified.close();

  const live = await browser.newPage({ viewport:{ width:1024,height:800 } });
  observe(live);
  await route(live,'home',liveUrl);
  await heading(live,'英単語帳');
  await controlled(live);
  assert.equal(await live.locator('.fixture-banner').count(),0);
  await route(live,'word/main/2274',liveUrl);
  await heading(live,'immense');
  await heading(live,'教材制作中');
  await route(live,'semantic',liveUrl);
  await heading(live,'意味分類');
  await route(live,'semantic/V01.1',liveUrl);
  await heading(live,'存在');
  await live.locator('[data-word-link="basic:2"]').click();
  await heading(live,'be');
  await heading(live,'教材制作中');
  await route(live,'study',liveUrl);
  await heading(live,'学習条件');
  assert.equal(await named(live,'button','学習を開始').isDisabled(),true);
  assert.deepEqual(problems,[]);
  console.log('Browser: navigation, 5 modes, round narrowing, resume, backup/restore, offline, 5 viewport sizes, swipe, and live catalog verified.');
} finally {
  await browser.close();
}
