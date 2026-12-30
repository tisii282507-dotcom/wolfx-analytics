/* Normalization of Muse's single snapshot. No network or DOM dependencies. */
export const KEYS = ['tiktok', 'instagram', 'facebook', 'youtube'];
export const INFO = Object.freeze({
  tiktok: {name:'TikTok', color:'#68e3d5'},
  instagram: {name:'Instagram', color:'#f39cc9'},
  facebook: {name:'Facebook', color:'#8bb4ff'},
  youtube: {name:'YouTube', color:'#ff9289'}
});
export const NA = '\u2014';
const PERIODS = ['followers','views_24h','views_7d','views_30d','likes_7d','likes_30d'];
const DAY = 86400000;
const integer = value => Number.isSafeInteger(value) && value >= 0 ? value : null;
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const label = x => typeof x === 'string' && x.trim() !== '' ? x.trim() : null;
const nf = new Intl.NumberFormat('en-US');
export const fmt = x => x === null || x === undefined ? NA : nf.format(x);
export function aggregate(values) {
  let count = 0, value = 0;
  for (const v of values) if (integer(v) !== null) { count++; value += v; }
  return {count, value: count && Number.isSafeInteger(value) ? value : null};
}
export function validDay(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t=Date.parse(s+'T00:00:00Z');
  return Number.isFinite(t) && new Date(t).toISOString().slice(0,10) === s;
}
export function stamp(s) {
  if (typeof s !== 'string' || !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,9})?)?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/i.test(s) || !validDay(s.slice(0,10))) return null;
  const t=Date.parse(s); return Number.isFinite(t) ? t : null;
}
export const pktDay = ms => new Date(ms + 5*3600000).toISOString().slice(0,10);
const dateFns = Object.fromEntries(Object.entries({
  short:{day:'numeric',month:'short'},
  long:{day:'numeric',month:'short',year:'numeric'},
  axis:{day:'numeric',month:'short'}
}).map(([k,v])=>[k,new Intl.DateTimeFormat('en-GB',{...v,timeZone:'UTC'})]));
export function dayLabel(s,option='short') {
  return validDay(s) ? (dateFns[option] || dateFns.short).format(new Date(s+'T00:00:00Z')) : NA;
}
const tsFormat = new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Karachi',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const stampLabel = v => v===null ? NA : tsFormat.format(new Date(v))+' PKT';
function safeHref(s) {
  if(typeof s!=='string' || !/^https?:\/\//i.test(s) || /[\u0000-\u0020\u007f]/.test(s)) return null;
  try {const u=new URL(s);return !u.username && !u.password && ['http:','https:'].includes(u.protocol) && u.hostname ? u.href : null;} catch {return null;}
}
function video(v) {
  const p = record(v) ? v : {};
  const time = stamp(p.published_at), day = validDay(p.published_at) ? p.published_at : time !== null ? pktDay(time) : null;
  return {platform:KEYS.includes(p.platform)?p.platform:null, title:label(p.title),
    url:safeHref(p.url), day, sortTime:time ?? (day ? Date.parse(day+'T00:00:00+05:00') : -Infinity),
    views:integer(p.views),likes:integer(p.likes),comments:integer(p.comments)};
}
export function normalize(raw, now=Date.now()) {
  if (!record(raw) || !['updated_at','platforms','videos','daily_views'].some(k=>Object.hasOwn(raw,k))) throw Error('Snapshot shape not recognized');
  const updated = stamp(raw.updated_at), platforms={};
  for (const key of KEYS) {
    const src = record(raw.platforms) && record(raw.platforms[key]) ? raw.platforms[key] : {};
    platforms[key] = {handle:label(src.handle)};
    for (const k of PERIODS) platforms[key][k] = integer(src[k]);
  }
  const byDate=new Map();
  if (Array.isArray(raw.daily_views)) for (const r of raw.daily_views) if(record(r) && validDay(r.date)) {
    const row={date:r.date}; for(const key of KEYS) row[key]=integer(r[key]); byDate.set(r.date,row);
  }
  // Calendar buckets are fixed to PKT and never to the viewing browser's locale.
  let latest = '';
  for(const date of byDate.keys()) if(date>latest) latest=date;
  const end = updated !== null ? pktDay(updated) : latest || pktDay(now);
  const midnight=Date.parse(end+'T00:00:00Z');
  const days=Array.from({length:30},(_,i)=>{
    const date=new Date(midnight+(i-29)*DAY).toISOString().slice(0,10);
    return byDate.get(date) || {date,tiktok:null,instagram:null,facebook:null,youtube:null};
  });
  const videos=Array.isArray(raw.videos) ? raw.videos.map(video).sort((a,b)=> a.sortTime === b.sortTime ? 0 : b.sortTime>a.sortTime?1:-1) : null;
  return {updated, sample:raw.dataset_mode==='sample', platforms, videos, days};
}
