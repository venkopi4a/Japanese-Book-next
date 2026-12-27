/**
 * Writes src/data/verb-classes.json: how every verb that ends in -iru or -eru changes, taken from JMdict's marks in
 * dictionary.json. 帰る and 変える look alike but change differently, and the 3 MB dictionary is not loaded during practice.
 * Every other verb says it by its ending. Run by Claude, not part of the app build:
 *   npx rolldown scripts/make-verb-classes.ts --file /tmp/vc.mjs --platform node && node /tmp/vc.mjs > src/data/verb-classes.json
 */
import dictionary from '../src/data/dictionary.json';
import { classOf, type DictEntry } from '../src/domain/lookup';

const out: Record<'ichidan' | 'godan', string[]> = { ichidan: [], godan: [] };
for (const e of dictionary as unknown as DictEntry[]) {
  const cls = classOf(e);
  if ((cls === 'ichidan' || cls === 'godan') && /[いきぎしじちぢにひびぴみりえけげせぜてでねへべぺめれ]る$/.test(e[1])) out[cls].push(e[0] === e[1] ? e[0] : `${e[0]} ${e[1]}`);
}
console.log(JSON.stringify({ ichidan: [...new Set(out.ichidan)], godan: [...new Set(out.godan)] }));
