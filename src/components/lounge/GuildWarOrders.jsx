import { useMemo, useState } from 'react';
import Icon from '../icons/Icon';
import BossStage from '../BossStage';
import GwDeckSearch from '../GwDeckSearch';
import GwMiniTrio from '../GwMiniTrio';
import { GwDeckBrief, GwDeckInfo, GwMyResult } from '../GwResult';
import { showToast } from '../Toast';
import { copyText } from '../../lib/invite';
import { gwDeckMatchesQuery } from '../../lib/gwDeckSearch';
import { heroLabel } from '../../lib/heroName';
import { GUIDE_ID, MAX_ORDER_TEXT, deleteGwOrder, orderIdOf, saveGwOrder } from '../../lib/guildWarOrders';
import { cleanKakaoText, findGuidesInText, linkId, listGuides, resolveLinks } from '../../lib/gwOrderText';

const SHOWN_COUNTERS = 3;
const timeLabel = (iso) => new Date(iso).toLocaleTimeString('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' });

/**
 * 허브 홈 · 길드전 오더. 길드전 날에만 공성전 대신 나옴(GuildLounge showGwOrders).
 * 관리자가 공격 탭의 상대 덱을 「오늘 상대 주요 덱」으로 끌어오고 덱마다 코멘트를 닮(밍봉 확정).
 * 덱 · 공격 덱은 공격 탭 것을 그대로 가리키므로 거기서 고치면 여기도 바로 바뀜.
 */
export default function GuildWarOrders({ hubId, nickname, orders, gwAttacks, results, members, canManage, war, onOpenAttack, onOpenGuide, resolveHeroByName }) {
  const [editingId, setEditingId] = useState('');
  const [picking, setPicking] = useState(false);
  const guide = orders.find((o) => o.id === GUIDE_ID);
  const mains = orders.filter((o) => o.id !== GUIDE_ID)
    .map((order) => ({ order, target: resolveLinks(order.links, gwAttacks)[0] || null }));
  const title = war?.round ? `길드전 ${war.round}라운드 오더` : '길드전 오더';
  // 전투 중에는 안내 글 없음(밍봉). 아직 못 치는 매칭 시간에만 언제 열리는지 알림
  const notice = war?.burning ? '' : '공격은 오전 9시에 열려요.';

  const attempt = async (work, done) => {
    try {
      await work();
      if (done) showToast(done, 'success');
      return true;
    } catch (err) {
      console.error('gwOrder save failed', err);
      showToast('저장하지 못했습니다. 잠시 후 다시 시도해 주세요.', 'error');
      return false;
    }
  };
  const saveText = async (order, text) => {
    if (await attempt(() => saveGwOrder(hubId, { ...order, links: order.links || [], text }, nickname), '저장했어요.')) setEditingId('');
  };
  const toggleMain = (target) => {
    const id = orderIdOf(target);
    const order = orders.find((o) => o.id === id);
    if (order) { removeMain(order); return; }
    attempt(() => saveGwOrder(hubId, { id, text: '', links: [linkId(target)] }, nickname));
  };
  const removeMain = (order) => {
    if (order.text && !confirm('적어 둔 코멘트도 함께 지워져요. 오늘 주요 덱에서 뺄까요?')) return;
    attempt(() => deleteGwOrder(hubId, order.id));
  };
  const removeGuide = () => {
    if (confirm('공격 가이드라인을 삭제할까요?')) attempt(() => deleteGwOrder(hubId, GUIDE_ID), '삭제했어요.');
  };
  const copyAll = async () => {
    const blocks = mains.map(({ order, target }) => [
      target ? `[상대] ${(target.target.heroNames || []).filter(Boolean).map(heroLabel).join(' ')}` : '',
      order.text,
    ].filter(Boolean).join('\n'));
    if (await copyText([title, ...blocks, `세팅 보기: ${window.location.origin}/hub`].join('\n\n'))) {
      showToast('복사했어요. 단톡방에 붙여넣으세요.', 'success');
    }
  };

  return (
    <BossStage
      className="gw-order-stage"
      art="gw-attack"
      tone="#ff8f8f"
      title={title}
      desc={notice}
      actionLabel={canManage ? '상대 주요 덱 고르기' : '공격 공략 보기'}
      actionIcon={canManage ? 'plus' : 'swords'}
      onAction={canManage ? () => setPicking(!picking) : onOpenAttack}
      secondary={(
        <>
          {canManage ? <button type="button" className="btn-quiet gw-order-toattack" onClick={onOpenAttack}>공격 공략 보기</button> : null}
          {mains.length ? <button type="button" className="btn-quiet" onClick={copyAll}><Icon name="copy" size={13} /> 공지방용 복사</button> : null}
        </>
      )}
    >
      <div className="gw-order-list">
        {canManage && picking ? (
          <TargetPicker gwAttacks={gwAttacks} orders={orders} resolveHeroByName={resolveHeroByName}
            onToggle={toggleMain} onClose={() => setPicking(false)} />
        ) : null}

        {editingId === GUIDE_ID ? (
          <section className="gw-order">
            <h3>공격 가이드라인</h3>
            <TextEditor initial={guide?.text || ''} rows={6} draftKey={`gwOrderDraft:${hubId}:${GUIDE_ID}`}
              placeholder="덱별 세팅처럼 며칠씩 볼 내용을 적어 두세요. 고칠 때까지 다음 라운드에도 남아요."
              onSave={(text) => saveText({ ...guide, id: GUIDE_ID }, text)} onCancel={() => setEditingId('')} />
          </section>
        ) : guide ? (
          <GuideFold>
            <p className="gw-order-text">{guide.text}</p>
            {canManage ? (
              <span className="gw-order-tools">
                <button type="button" onClick={() => setEditingId(GUIDE_ID)}>수정</button>
                <button type="button" onClick={removeGuide}>삭제</button>
              </span>
            ) : null}
          </GuideFold>
        ) : null}

        {mains.map(({ order, target }) => (
          <article key={order.id} className="gw-order gw-match">
            <div className="gw-match-enemy">
              <header>
                <h4>상대 덱</h4>
                {canManage ? (
                  <span className="gw-order-tools"><button type="button" onClick={() => removeMain(order)}>빼기</button></span>
                ) : null}
              </header>
              {target ? (
                <button type="button" className="gw-order-open" onClick={() => onOpenGuide(target)}>
                  <GwMiniTrio heroNames={target.target.heroNames} resolveHeroByName={resolveHeroByName} size={56} />
                  <strong>{target.target.title}</strong>
                </button>
              ) : <span className="gw-order-gone">공격 탭에서 삭제된 상대 덱입니다</span>}
            </div>
            <div className="gw-match-ally">
            <h4>우리 공격 덱</h4>
            {editingId === order.id ? (
              <TextEditor initial={order.text} rows={3} draftKey={`gwOrderDraft:${hubId}:${order.id}`}
                placeholder={'이 덱을 어떻게 칠지 적어 주세요.\n예: 선탄이 쓸 사람 탄지로 조율 3속, 속공 따고 선2탄2이1'}
                onSave={(text) => saveText(order, text)} onCancel={() => setEditingId('')} />
            ) : order.text ? (
              <div className="gw-order-memo">
                <p className="gw-order-text">{order.text}</p>
                <span>
                  {order.author} · {timeLabel(order.updatedAt)}
                  {canManage ? <button type="button" onClick={() => setEditingId(order.id)}>고치기</button> : null}
                </span>
              </div>
            ) : canManage ? (
              <button type="button" className="gw-order-memo-add" onClick={() => setEditingId(order.id)}>코멘트 쓰기</button>
            ) : null}
            {target ? (
              <CounterList target={target} text={order.text} gwAttacks={gwAttacks} results={results} members={members}
                resolveHeroByName={resolveHeroByName} onOpenGuide={onOpenGuide} />
            ) : null}
            </div>
          </article>
        ))}

        {!mains.length ? (
          <p className="gw-order-none">
            {canManage ? '공격 탭에 있는 상대 덱 중 오늘 상대 길드가 쓰는 주요 덱을 골라 주세요. 공격 덱도 함께 따라와요.' : '아직 올라온 오더가 없습니다.'}
          </p>
        ) : null}
        {canManage && !guide && editingId !== GUIDE_ID ? (
          <div className="gw-order gw-order-extra">
            <button type="button" className="btn-quiet" onClick={() => setEditingId(GUIDE_ID)}>공격 가이드라인 쓰기</button>
          </div>
        ) : null}
      </div>
    </BossStage>
  );
}

/** 상대 덱에 등록된 공격 덱 — 코멘트에 적힌 덱(「선탄이」)을 맨 앞에, 나머지는 공격 탭 우선순위대로 */
function CounterList({ target, text, gwAttacks, results, members, resolveHeroByName, onOpenGuide }) {
  const [all, setAll] = useState(false);
  const guides = useMemo(() => {
    const own = listGuides(gwAttacks).filter((g) => g.counter && g.targetId === target.targetId && g.altId === target.altId);
    // 이 상대 덱만 넘겨서 찾음 — 같은 공격 덱이 다른 상대에도 있을 수 있음
    const named = new Set(findGuidesInText(text, [{ ...target.target, altDecks: [] }]).map((id) => id.split('|')[2]).filter(Boolean));
    return [...own.filter((g) => named.has(g.counterId)), ...own.filter((g) => !named.has(g.counterId))]
      .map((g) => ({ ...g, named: named.has(g.counterId) }));
  }, [gwAttacks, target, text]);
  if (!guides.length) return <p className="gw-order-gone">아직 등록된 공격 덱이 없습니다.</p>;
  const shown = all ? guides : guides.slice(0, SHOWN_COUNTERS);
  return (
    <div className="gw-order-guides">
      {shown.map((g) => (
        <div key={linkId(g)} className="gw-order-counter">
        <button type="button" className="gw-order-counter-open" onClick={() => onOpenGuide(g)}>
          <GwMiniTrio heroNames={g.counter.heroNames} resolveHeroByName={resolveHeroByName} size={36} />
          <span className="gw-order-copy">
            <strong>{g.counter.title}</strong>
            {g.named ? <em>오더</em> : null}
            <GwDeckBrief counter={g.counter} />
          </span>
          <GwMyResult results={results} counter={g.counter} />
          <Icon name="chevronRight" size={13} />
        </button>
        <GwDeckInfo results={results} counter={g.counter} members={members} />
        </div>
      ))}
      {guides.length > SHOWN_COUNTERS ? (
        <button type="button" className="gw-order-all" onClick={() => setAll(!all)}>
          {all ? '접기' : `공격 덱 ${guides.length - SHOWN_COUNTERS}개 더 보기`}
        </button>
      ) : null}
    </div>
  );
}

/** 공격 탭의 상대 덱 목록 — 누르면 바로 오늘 주요 덱에 들어가고, 다시 누르면 빠짐 */
function TargetPicker({ gwAttacks, orders, resolveHeroByName, onToggle, onClose }) {
  const [search, setSearch] = useState('');
  const targets = listGuides(gwAttacks).filter((g) => !g.counter);
  const shown = targets.filter((g) => !search.trim() || gwDeckMatchesQuery(g.target, search));
  return (
    <section className="gw-order gw-order-picker">
      <div className="gw-order-picker-head">
        <h3>오늘 상대 주요 덱</h3>
        <button type="button" className="btn-quiet" onClick={onClose}>다 골랐어요</button>
      </div>
      <GwDeckSearch value={search} onChange={setSearch} placeholder="덱 검색 (예: 윤동목)" ariaLabel="상대 덱 검색" />
      <div className="gw-order-pick">
        {shown.map((g) => {
          const on = orders.some((o) => o.id === orderIdOf(g));
          return (
            <button key={linkId(g)} type="button" aria-pressed={on} onClick={() => onToggle(g)}>
              <GwMiniTrio heroNames={g.target.heroNames} resolveHeroByName={resolveHeroByName} size={34} />
              <strong>{g.target.title}</strong>
              <small>{g.altId ? '파생 · ' : ''}공격 덱 {(g.target.counters || []).length}개</small>
              <i aria-hidden>{on ? <Icon name="check" size={13} /> : null}</i>
            </button>
          );
        })}
        {!shown.length ? (
          <p className="gw-order-none">{targets.length ? '맞는 상대 덱이 없습니다.' : '길드전 공격 탭에 상대 덱을 먼저 등록해 주세요.'}</p>
        ) : null}
      </div>
    </section>
  );
}

function GuideFold({ children }) {
  const [open, setOpen] = useState(false);
  return (
    <section className="gw-order">
      <button type="button" className="gw-order-fold" aria-expanded={open} onClick={() => setOpen(!open)}>
        <h3>공격 가이드라인</h3>
        <span>{open ? '접기' : '펼치기'}</span>
        <Icon name="chevronDown" size={14} />
      </button>
      {open ? children : null}
    </section>
  );
}

/** 공격 탭 위에 두는 가이드라인 — 홈의 오더 칸은 길드전 날에만 나오므로 준비하는 날에도 볼 수 있게 */
export function GuildWarGuide({ orders }) {
  const guide = orders.find((o) => o.id === GUIDE_ID);
  if (!guide) return null;
  return (
    <div className="gw-guide-box">
      <GuideFold><p className="gw-order-text">{guide.text}</p></GuideFold>
    </div>
  );
}

const readDraft = (key) => { try { return sessionStorage.getItem(key); } catch { return null; } };
const writeDraft = (key, text) => {
  try {
    if (text == null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, text);
  } catch { /* 저장 못 해도 쓰는 데 지장 없음 */ }
};

/** 글 입력칸 — 쓰다가 다른 탭을 보고 와도 남아 있음 */
function TextEditor({ initial, rows, placeholder, draftKey, onSave, onCancel }) {
  const [text, setText] = useState(() => readDraft(draftKey) ?? initial);
  const [busy, setBusy] = useState(false);
  const change = (value) => { setText(value); writeDraft(draftKey, value); };
  const paste = (e) => {
    const raw = e.clipboardData.getData('text');
    const clean = cleanKakaoText(raw);
    if (!raw || clean === raw.trim()) return;
    e.preventDefault();
    const { selectionStart: a, selectionEnd: b } = e.target;
    change((text.slice(0, a) + clean + text.slice(b)).slice(0, MAX_ORDER_TEXT));
  };
  const submit = async () => {
    setBusy(true);
    writeDraft(draftKey, null);
    await onSave(text.trim());
    setBusy(false);
  };
  return (
    <div className="gw-compose">
      <textarea autoFocus value={text} maxLength={MAX_ORDER_TEXT} placeholder={placeholder} aria-label="글"
        rows={Math.min(14, Math.max(rows, text.split('\n').length))} onChange={(e) => change(e.target.value)} onPaste={paste} />
      <div className="gw-compose-foot">
        <button type="button" className="btn-quiet" onClick={() => { writeDraft(draftKey, null); onCancel(); }}>취소</button>
        <button type="button" className="btn-ops" disabled={busy || text.trim() === initial} onClick={submit}>저장</button>
      </div>
    </div>
  );
}
