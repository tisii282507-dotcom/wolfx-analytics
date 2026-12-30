import {KEYS,INFO,NA,fmt,aggregate,dayLabel} from './core.js';

const $=id=>document.getElementById(id);
const NS='http://www.w3.org/2000/svg';
function el(tag,cls,txt) {const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e;}
function svg(tag,attrs) {const e=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);return e;}
const compact=new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2});
function val(value,cls) {
  const node=el('strong',cls, value!=null && value>=10000000 ? compact.format(value) : fmt(value));
  if(value!=null){node.title=fmt(value);node.setAttribute('aria-label',fmt(value));}
  return node;
}
function coverage(n) {return n===0?'No platforms reporting':n<4?'Partial · '+n+' of 4 platforms':'4 of 4 platforms';}
function tinyWave(days) {
  const values=days.map(d=>{const a=aggregate(KEYS.map(k=>d[k]));return a.count===4?a.value:null;});
  const known=values.filter(v=>v!==null);if(known.length<2)return null;
  const hi=Math.max(...known),lo=Math.min(...known), W=210,H=24;
  const x=i=>2+i*(W-4)/Math.max(1,values.length-1);
  const y=v=>hi===lo?H/2:3+(hi-v)*(H-6)/(hi-lo);
  const s=svg('svg',{class:'hero-wave',viewBox:'0 0 '+W+' '+H,preserveAspectRatio:'none','aria-hidden':'true'});
  let part=[];
  function flush(){if(part.length>1)s.append(svg('polyline',{points:part.join(' ')}));else if(part.length===1){const p=part[0].split(',');s.append(svg('circle',{cx:p[0],cy:p[1],r:1.5}));}part=[];}
  values.forEach((v,i)=>{if(v===null)flush();else part.push(x(i).toFixed(2)+','+y(v).toFixed(2));});flush();
  return s;
}
export function renderCards(model) {
  const pf=model.platforms;
  const total=k=>aggregate(KEYS.map(p=>pf[p][k]));
  const cards=[];
  for(const [k,title,span] of [['views_24h','Views · last 24 hours',0],['views_7d','Views · last 7 days',7],['views_30d','Views · last 30 days',30]]){
    const a=total(k), card=el('article','hero-kpi');
    card.append(el('span','kpi-label',title),val(a.value,'kpi-num'),el('small','kpi-note',coverage(a.count)));
    if(span){const path=tinyWave(model.days.slice(-span));if(path)card.append(path);}
    cards.push(card);
  }
  $('hero').replaceChildren(...cards);
  $('support').replaceChildren(...[['followers','Followers + subscribers'],['likes_7d','Likes · last 7 days'],['likes_30d','Likes · last 30 days']].map(([key,title])=>{
    const a=total(key),box=el('div','support-kpi');box.append(el('span','',title),val(a.value,''),el('small','',coverage(a.count)));return box;
  }));
  const icons={
    tiktok:'M15 3h2.8c.3 2.4 1.6 3.8 4.2 4.2v3a9 9 0 0 1-4.2-1.3v7.3a6.3 6.3 0 1 1-5.4-6.2v3a3.3 3.3 0 1 0 2.6 3.2Z',
    facebook:'M14.5 22v-9h3l.5-3.5h-3.5v-2c0-1 .3-1.8 1.9-1.8H18V2.6a18 18 0 0 0-2.7-.2c-2.7 0-4.6 1.7-4.6 4.7v2.4H8v3.5h2.7v9Z',
    youtube:'M21.4 6.7a2.8 2.8 0 0 0-2-2C17.8 4.3 12 4.3 12 4.3s-5.8 0-7.4.4a2.8 2.8 0 0 0-2 2A24 24 0 0 0 2.2 12a24 24 0 0 0 .4 5.3 2.8 2.8 0 0 0 2 2c1.6.4 7.4.4 7.4.4s5.8 0 7.4-.4a2.8 2.8 0 0 0 2-2 24 24 0 0 0 .4-5.3 24 24 0 0 0-.4-5.3ZM10 15.7V8.3l6 3.7Z'
  };
  function icon(key){
    const i=el('span','platform-icon'),s=svg('svg',{viewBox:'0 0 24 24','aria-hidden':'true'});
    if(key==='instagram'){s.append(svg('rect',{x:3.3,y:3.3,width:17.4,height:17.4,rx:5,stroke:'currentColor','stroke-width':2,fill:'none'}),svg('circle',{cx:12,cy:12,r:4,stroke:'currentColor','stroke-width':2,fill:'none'}),svg('circle',{cx:17.3,cy:6.8,r:1.2,fill:'currentColor'}));}
    else s.append(svg('path',{d:icons[key],fill:'currentColor','fill-rule':'evenodd'}));
    i.append(s);return i;
  }
  $('platform-grid').replaceChildren(...KEYS.map(key=>{
    const p=pf[key], card=el('article','platform-card');
    card.dataset.platform=key;
    const top=el('div','card-top'), name=el('div');name.append(el('h3','',INFO[key].name),el('p','handle',p.handle||NA));top.append(icon(key),name);
    const prime=el('div','platform-primary');prime.append(el('span','label','Views · last 24 hours'),val(p.views_24h,'num'));
    const pair=el('div','metric-pair');
    for(const [k,label] of [['views_7d','7-day views'],['views_30d','30-day views']]){
      const box=el('div','submetric');box.append(el('span','label',label),val(p[k],''));pair.append(box);
    }
    const list=el('div','mini-list');
    for(const [k,title] of [['followers',key==='youtube'?'Subscribers':'Followers'],['likes_7d','Likes · 7 days'],['likes_30d','Likes · 30 days']]){
      const row=el('div','mini-row');row.append(el('span','',title),val(p[k],''));list.append(row);
    }
    card.append(top,prime,pair,list);return card;
  }));
}
export function setupVideos(){
  let videos=null,page=0,filter='all';const size=8;
  const select=$('video-filter'), prev=$('prev'),next=$('next');
  function paint(){
    const items=(videos||[]).filter(v=>filter==='all'||v.platform===filter);
    const pages=Math.ceil(items.length/size);page=Math.max(0,Math.min(page,pages-1));
    const start=page*size,visible=items.slice(start,start+size);
    $('video-rows').replaceChildren();
    if(!visible.length){
      const tr=el('tr'),td=el('td','empty',videos===null?NA+' · Video data unavailable.':filter==='all'?'No videos reported.':'No videos reported for '+INFO[filter].name+'.');
      td.colSpan=6;tr.append(td);$('video-rows').append(tr);
    } else {
      for(const v of visible){
        const tr=el('tr'),title=el('td','video-name');
        if(v.url && v.title){const a=el('a','',v.title);a.href=v.url;a.target='_blank';a.rel='noopener noreferrer';title.append(a);}else title.textContent=v.title||NA;
        const platform=el('td','platform-cell');if(v.platform){platform.dataset.platform=v.platform;const dot=el('span','platform-dot');dot.setAttribute('aria-hidden','true');platform.append(dot,document.createTextNode(' '+INFO[v.platform].name));}else platform.textContent=NA;
        tr.append(title,platform,el('td','',dayLabel(v.day,'long')),el('td','',fmt(v.views)),el('td','',fmt(v.likes)),el('td','',fmt(v.comments)));
        $('video-rows').append(tr);
      }
    }
    $('video-count').textContent=items.length?'Showing '+(start+1)+'–'+(start+visible.length)+' of '+items.length+' videos':videos===null?'Videos: '+NA:'0 videos';
    prev.disabled=page===0;next.disabled=page+1>=pages;$('pagination').hidden=pages<2;
  }
  select.addEventListener('change',()=>{filter=KEYS.includes(select.value)?select.value:'all';page=0;paint();});
  prev.addEventListener('click',()=>{if(page>0){page--;paint();}});
  next.addEventListener('click',()=>{page++;paint();});
  return (model)=>{videos=model.videos;paint();};
}
