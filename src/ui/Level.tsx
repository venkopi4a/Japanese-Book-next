import { useApp } from '../app/state';
import { Blossom } from '../app/icons';
import { levelFor } from '../domain/levels';
import { useOverall } from './Celebrate';

/** The level, its name and how far the next one is. On Today it opens Progress. */
export function LevelCard({ onOpen }: { onOpen?: () => void }) {
  const { profile } = useApp();
  const all = useOverall(), lv = levelFor(all);
  const body = <>
    <span class="level-badge"><Blossom size={onOpen ? 34 : 46} /></span>
    <span style="flex:1;min-width:0;display:block">
      <span class="m" style="display:block">{onOpen ? `Level ${lv.n}` : `${profile.name}, level ${lv.n}`}</span>
      <span class="j" style="display:block;font-size:24px;line-height:1.2">{lv.name}</span>
      {lv.to !== null && <>
        <span class="bar" style="margin:8px 0 4px;display:block"><i style={`width:${((all - lv.from) / (lv.to - lv.from)) * 100}%`} /></span>
        <span class="m" style="display:block;font-size:13px">Learn {lv.to - all} more to reach {lv.nextName}</span>
      </>}
    </span>
    {onOpen && <span class="chev" aria-hidden="true">›</span>}
  </>;
  return onOpen ? <button class="card level-card tap" name="open-progress" onClick={onOpen}>{body}</button> : <div class="card level-card">{body}</div>;
}
