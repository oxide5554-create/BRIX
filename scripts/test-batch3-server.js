/* ✅ v0.9.0 протокольный тест сервера BRIX (нативный WebSocket Node 22+):
   1) case 'poison' — мухомор: сервер применяет яд и шлёт phit ВСЕМ;
   2) applyHit 'tree' — доверяет d=1 («упало») от клиента;
   3) applyHit — ограничивает y (1…8);
   4) initWorld — лечит устаревший world-objs.json (лог сервера).
   Запуск: node scripts/test-batch3-server.js */
const META = {
  trees: [{ w: 70 }, { w: 70 }, { w: 70 }],
  ores: { iron: [40, 40], sulfur: [20, 20], stone: [60, 60] }
};

function connect() {
  return new Promise((ok, no) => {
    const ws = new WebSocket('ws://127.0.0.1:8789/');
    const msgs = [];
    ws.onmessage = (e) => { try { msgs.push(JSON.parse(e.data)); } catch (er) {} };
    ws.onopen = () => ok({ ws, msgs });
    ws.onerror = (e) => no(new Error('WS error'));
    setTimeout(() => no(new Error('WS timeout')), 5000);
  });
}
const waitMsg = (msgs, pred, ms) => new Promise((res) => {
  const t0 = Date.now();
  (function poll() {
    const f = msgs.find(pred);
    if (f) return res(f);
    if (Date.now() - t0 > ms) return res(null);
    setTimeout(poll, 50);
  })();
});

(async () => {
  const results = [];
  const t = (name, pass, detail) => {
    results.push((pass ? 'PASS' : 'FAIL') + '  ' + name + (detail ? ' — ' + detail : ''));
  };

  const A = await connect();
  A.ws.send(JSON.stringify({ t: 'hello', n: 'ПротоТест', c: '#e2572b', lvl: 1, aid: '', meta: META }));
  const welcome = await waitMsg(A.msgs, (m) => m.t === 'welcome', 5000);
  t('welcome получен', !!welcome, welcome ? ('id=' + welcome.id + ', sv=' + welcome.sv) : 'нет ответа на hello');
  if (!welcome) { console.log(results.join('\n')); process.exit(2); }

  /* ✅ наблюдатель: обычные удары (d=0) шлются ВСЕМ КРОМЕ бьющего —
     правильность l проверяем на нём */
  const B = await connect();
  B.ws.send(JSON.stringify({ t: 'hello', n: 'Наблюдатель', c: '#3a7bd5', lvl: 1, aid: '', meta: META }));
  const wB = await waitMsg(B.msgs, (m) => m.t === 'welcome', 5000);
  t('наблюдатель подключился', !!wB);

  /* ---- ТЕСТ 1: мухомор (poison) ---- */
  A.ws.send(JSON.stringify({ t: 'poison', d: 15 }));
  const phit = await waitMsg(A.msgs, (m) => m.t === 'phit' && m.kind === 'poison', 5000);
  t('poison: сервер прислал phit kind=poison', !!phit, phit ? ('hp=' + phit.hp) : 'СЕРВЕР НЕ ОТВЕТИЛ');
  t('poison: hp=85 (100−15)', !!phit && phit.hp === 85, phit ? 'hp=' + phit.hp : '');
  t('poison: прислано И САМОМУ игроку', !!phit && phit.tid === welcome.id, phit ? 'tid=' + phit.tid : '');

  /* ---- ТЕСТ 2: доверие d=1 (дерево падает) ---- */
  A.ws.send(JSON.stringify({ t: 'hit', k: 'tree', i: 0, y: 4, l: 0, d: 1, fd: -1 }));
  const fell = await waitMsg(A.msgs, (m) => m.t === 'hit' && m.k === 'tree' && m.d === 1, 5000);
  t('дерево: сервер ДОВЕРЯЕТ d=1 → падение разослано', !!fell, fell ? ('l=' + fell.l + ', fd=' + fell.fd) : 'НЕТ ОТВЕТА');
  t('дерево: fd клиента (-1) сохранён', !!fell && fell.fd === -1, fell ? 'fd=' + fell.fd : '');
  A.ws.send(JSON.stringify({ t: 'hit', k: 'tree', i: 0, y: 4, l: 0, d: 0 }));
  const again = await waitMsg(A.msgs, (m) => m.t === 'hit' && m.k === 'tree' && m.i === 0 && !m.d, 2500);
  t('дерево: после fell повторный удар отклонён (g=1)', !again, again ? 'СЕРВЕР СНОВА ПРИНЯЛ УДАР' : 'отклонён');

  /* ---- ТЕСТ 3: потолок y (1…8) ---- */
  A.ws.send(JSON.stringify({ t: 'hit', k: 'ore', ty: 'stone', i: 0, y: 500, l: 52 }));
  const ore = await waitMsg(B.msgs, (m) => m.t === 'hit' && m.k === 'ore', 5000);
  t('руда: y=500 ограничен до 8 (60−8=52)', !!ore && ore.l === 52, ore ? 'l=' + ore.l : 'нет рассылки наблюдателю');

  /* ---- ТЕСТ 4: обычный удар + верхняя граница по клиенту ---- */
  A.ws.send(JSON.stringify({ t: 'hit', k: 'tree', i: 1, y: 4, l: 66 }));
  const norm = await waitMsg(B.msgs, (m) => m.t === 'hit' && m.k === 'tree' && m.i === 1 && m.d === 0, 5000);
  t('дерево: 70−4=66, d=0', !!norm && norm.l === 66, norm ? 'l=' + norm.l : 'нет рассылки наблюдателю');
  A.ws.send(JSON.stringify({ t: 'hit', k: 'tree', i: 2, y: 4, l: 0, d: 1 }));
  const trust = await waitMsg(A.msgs, (m) => m.t === 'hit' && m.k === 'tree' && m.i === 2 && m.d === 1, 5000);
  t('дерево: клиент l=0 → падение (лечит «3000 дерева»)', !!trust, trust ? 'l=' + trust.l : 'нет');

  A.ws.close(); B.ws.close();
  console.log(results.join('\n'));
  const fails = results.filter((r) => r.startsWith('FAIL')).length;
  console.log(fails ? ('\n✗ ПРОВАЛЕНО: ' + fails) : '\n✓ ВСЕ ТЕСТЫ ПРОЙДЕНЫ');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error('Ошибка теста:', e.message); process.exit(2); });
