import { useEffect, useState } from 'react';
import Icon from './icons/Icon';
import { LOSE_REASONS, MAX_NOTE, MIN_RATE_COUNT, petName, skillOrderText } from '../lib/guildWarOrders';
import { showToast } from './Toast';
import { rateTone } from '../lib/gwRate';

/** 상세를 열지 않아도 보이는 한 줄 — 「스2 밀1 윤2 · 펫 연지」 */
export function GwDeckBrief({ counter }) {
  const skills = skillOrderText(counter);
  const pet = petName(counter.petId);
  if (!skills && !pet) return null;
  return (
    <span className="gw-deck-brief">
      {skills ? <b>{skills}</b> : null}
      {pet ? <span>펫 {pet}</span> : null}
    </span>
  );
}

const dayLabel = (day) => `${Number(day.slice(5, 7))}.${Number(day.slice(8))}`;
const reasonLabel = (id) => LOSE_REASONS.find((r) => r.id === id)?.label || '';

/** 덱 줄 오른쪽 — 누르면 결과를 적을 수 있다는 표시, 적었으면 이번 라운드 내 결과 */
export function GwMyResult({ results, counter }) {
  if (!results.canRecord) return null;
  const { result } = results.mineOf(counter);
  if (!result) return <span className="gw-my-result">결과 적기</span>;
  return <span className={`gw-my-result is-${result}`}>내 공격 {result === 'win' ? '성공' : '실패'}</span>;
}

/**
 * 목록의 공격 덱 바로 밑 정보 박스 — 승률 · 진 이유 · 길드원 후기(밍봉 확정: 보는 건 전부 여기, 적는 건 창에서).
 * 후기는 눌렀을 때만 읽고, 정해진 높이 안에서 스크롤. 라운드가 바뀌어도 그 덱에 계속 쌓임.
 */
export function GwDeckInfo({ results, counter, members }) {
  const [open, setOpen] = useState(false);
  const [reviews, setReviews] = useState(null);
  const stat = results.statOf(counter);
  const total = stat.win + stat.lose;
  const rate = total ? Math.round((stat.win / total) * 100) : 0;
  const reasons = LOSE_REASONS.filter((r) => stat.why[r.id] > 0).sort((a, b) => stat.why[b.id] - stat.why[a.id]);
  const mine = results.mineOf(counter);
  const { canReadNotes, loadNotes } = results;
  const showReviews = canReadNotes && open && stat.notes > 0;
  // 합계가 바뀌면(누가 기록 · 후기를 남기면) 다시 읽음 — 후기마다 실시간 구독을 걸지 않으려고
  const version = `${stat.win}|${stat.lose}|${stat.notes}|${mine.reason}|${mine.note}`;
  useEffect(() => {
    if (!showReviews) return undefined;
    let alive = true;
    loadNotes(counter).then((list) => { if (alive) setReviews(list); }).catch((err) => {
      console.error('gw reviews load failed', err);
      if (!alive) return;
      setReviews((prev) => prev || []);
      showToast('후기를 불러오지 못했습니다.', 'error');
    });
    return () => { alive = false; };
    // loadNotes 는 합계가 바뀔 때마다 새로 만들어지므로 version 으로만 다시 읽음
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showReviews, counter, version]);

  if (!total) return <div className="gw-info is-empty">아직 공격 기록이 없어요</div>;
  return (
    <div className="gw-info">
      <div className="gw-info-line">
        {total >= MIN_RATE_COUNT ? <strong className={rateTone(rate)}>승률 {rate}%</strong> : null}
        <span>공격 성공 {stat.win} · 실패 {stat.lose}</span>
        {canReadNotes && stat.notes ? (
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            후기 {stat.notes} <Icon name="chevronDown" size={12} />
          </button>
        ) : null}
      </div>
      {reasons.length ? (
        <p className="gw-info-why">진 이유 <b>{reasons.map((r) => `${r.label} ${stat.why[r.id]}`).join(' · ')}</b></p>
      ) : null}
      {showReviews && !reviews ? <p className="gw-info-why">후기를 불러오는 중이에요.</p> : null}
      {showReviews && reviews?.length ? (
        <ul className="gw-reviews" tabIndex={0} aria-label="길드원 후기">
          {reviews.map((n) => (
            <li key={n.id}>
              <div>
                <b className={n.result === 'win' ? 'is-win' : 'is-lose'}>{n.result === 'win' ? '공격 성공' : '공격 실패'}</b>
                <small>{members?.find((m) => m.id === n.uid)?.nickname || '나간 길드원'} · {dayLabel(n.day)}</small>
              </div>
              <span>{[reasonLabel(n.reason), n.note].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/**
 * 공격 덱 창 안 — 이번 라운드 내 결과만 적는 곳(승률 · 남의 후기는 넣지 말 것, 밍봉 확정).
 * 누르면 바로 기록, 이유 · 한 줄은 그 뒤에 선택(꼭 적게 하면 기록 자체를 안 함).
 */
export default function GwResult({ results, counter, target }) {
  const [draft, setDraft] = useState(null);
  const mine = results.mineOf(counter);
  const text = draft ?? mine.note;

  /** 화면은 저장을 기다리지 않고 바로 바뀜(느린 연결 대비). 실패하면 원래대로 돌아가고 알림 */
  const save = async (next, done) => {
    try {
      await results.save(counter, target, next);
      if (done) showToast(done, 'success');
      return true;
    } catch (err) {
      console.error('gw result save failed', err);
      showToast('기록하지 못했습니다. 잠시 후 다시 시도해 주세요.', 'error');
      return false;
    }
  };
  const press = (result) => {
    setDraft(null);
    // 진 이유로 쓴 글이 성공 후기로 넘어가지 않게 비우고 새로
    if (mine.result === result) save({ result: '', reason: '', note: '' }, '기록을 취소했어요.');
    else save({ result, reason: '', note: '' }, result === 'win' ? '공격 성공으로 기록했어요.' : '공격 실패로 기록했어요.');
  };
  const submitNote = async (e) => {
    e.preventDefault();
    setDraft(null);
    if (!await save({ ...mine, note: text }, '후기를 남겼어요.')) setDraft(text);
  };

  if (!results.canRecord) {
    return results.canReadNotes ? (
      <section className="gw-result"><p className="gw-result-hint">공격 결과는 길드전 날 오전 9시부터 새벽 2시까지 적을 수 있어요.</p></section>
    ) : null;
  }
  return (
    <section className="gw-result">
      <div className="gw-result-mine-row">
        <span>{results.round ? `${results.round}라운드 내 공격` : '오늘 내 공격'}</span>
        <div className="gw-result-btns" role="group" aria-label="이번 라운드 내 공격 결과">
          <button type="button" className="is-win" aria-pressed={mine.result === 'win'} onClick={() => press('win')}>성공</button>
          <button type="button" className="is-lose" aria-pressed={mine.result === 'lose'} onClick={() => press('lose')}>실패</button>
        </div>
      </div>
      {mine.result ? (
        <form className="gw-result-form" onSubmit={submitNote}>
          {mine.result === 'lose' ? (
            <div className="gw-result-reasons" role="group" aria-label="왜 졌나요">
              {LOSE_REASONS.map((r) => (
                <button key={r.id} type="button" aria-pressed={mine.reason === r.id}
                  onClick={() => save({ ...mine, reason: mine.reason === r.id ? '' : r.id })}>{r.label}</button>
              ))}
            </div>
          ) : null}
          <div className="gw-result-note">
            <input value={text} maxLength={MAX_NOTE} onChange={(e) => setDraft(e.target.value)}
              aria-label="공격 후기" placeholder={mine.result === 'lose' ? '왜 졌나요? (선택)' : '어떻게 이겼나요? (선택)'} />
            <button type="submit" className="btn-quiet" disabled={text.trim() === mine.note}>남기기</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
