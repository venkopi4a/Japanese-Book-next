import { beforeEach, describe, expect, it } from 'vitest';
import { loadTried, mergeTried } from '../src/app/examples';
import { loadGrammar, saveGrammar } from '../src/app/grammarProgress';
import { personKey } from '../src/app/personStore';
import { addProfile, removeProfile } from '../src/app/profiles';
import { getSnooze, setSnooze } from '../src/app/safety';

beforeEach(() => localStorage.clear());

describe('small per-person records', () => {
  it('scores saved before v0.27 are still there, moved to a name with the app address in it', () => {
    localStorage.setItem('jb:grammar:local', JSON.stringify({ wa: { score: 4, total: 5 } }));
    localStorage.setItem('jb:examples-tried:local', '["w1"]');
    localStorage.setItem('jb:backup-snooze:local', '123');
    expect(loadGrammar('local')).toEqual({ wa: { score: 4, total: 5 } });
    expect([...loadTried('local')]).toEqual(['w1']);
    expect(getSnooze('local')).toBe(123);
    expect(localStorage.getItem('jb:grammar:local')).toBeNull();
    expect(personKey('grammar', 'local')).toBe(`jb:${import.meta.env.BASE_URL}:grammar:local`);
    expect(loadGrammar('local').wa).toEqual({ score: 4, total: 5 }); // and again, from the new place
  });
  it('deleting a person leaves nothing for the next one, and does not touch the other person', () => {
    const a = addProfile('Venko'), b = addProfile('Krisi');
    for (const p of [a, b]) { saveGrammar(p.id, 'wa', 5, 5); mergeTried(p.id, ['w']); setSnooze(p.id, 9); }
    localStorage.setItem(`jb:grammar:${a.id}`, '{"wo":3}'); // a leftover under the old name
    removeProfile(a.id);
    expect([...Array(localStorage.length)].map((_, i) => localStorage.key(i)!).filter((k) => k.endsWith(`:${a.id}`))).toEqual([]);
    const again = addProfile('New');
    expect(again.id).toBe('local');
    expect(loadGrammar(again.id)).toEqual({});
    expect(loadGrammar(b.id).wa).toMatchObject({ score: 5, total: 5 });
    expect(loadTried(b.id).size).toBe(1);
  });
  it('merging the example list only adds, and ignores anything odd', () => {
    mergeTried('p', ['a', 'b']); mergeTried('p', ['b', 'c', 5]); mergeTried('p', undefined); mergeTried('p', 'x');
    expect([...loadTried('p')]).toEqual(['a', 'b', 'c']);
    localStorage.setItem(personKey('examples-tried', 'q'), '{"not":"a list"}');
    expect(loadTried('q').size).toBe(0);
  });
});
