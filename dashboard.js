import {normalize, NA, stampLabel} from './core.js';
import {renderCards, setupVideos} from './cards.js';
import {setupTrend} from './trend.js';

const $=id=>document.getElementById(id);
$('boot-guide').hidden=true;
const HOUR=3600000;
const nextHour=now=>(Math.floor(now/HOUR)+1)*HOUR;
const trend=setupTrend(), videos=setupVideos();
let data=null, pending=false, failure=false, due=nextHour(Date.now());

function show(model) {renderCards(model);trend(model);videos(model);}
function set(el,s){if(el.textContent!==s)el.textContent=s;}
function status(){
  const pill=$('status-pill'),notice=$('notice'),button=$('refresh');
  const age=data?.updated==null?null:Date.now()-data.updated;
  let state='loading', caption='Loading feed', message='';
  if(failure){
    state='error';caption=data?(data.sample?'Saved sample · offline':'Last good snapshot'):'Feed unavailable';
    message=data?'Refresh failed. Still showing the last successful '+(data.sample?'sample ':'')+'snapshot. Use Refresh to try again.':
      'Could not load data/analytics.json. Check that the site is served over HTTP(S) and the file contains valid JSON, then choose Refresh.';
  }else if(data?.sample){
    state='sample';caption='Sample data';message='Preview mode: these are fictional figures, not live account analytics.';
  }else if(data){
    if(age===null){state='warn';caption='Update time unknown';}
    else if(age>2*HOUR){state='warn';caption='Snapshot delayed';message='This snapshot is over two hours old. The dashboard will keep checking for the next collector update.';}
    else if(age< -5*60000){state='warn';caption='Check timestamp';message='The snapshot timestamp is ahead of this device. Check the collector clock or timezone.';}
    else {state='ok';caption='Feed current';}
  }
  if(pending && data && !failure)caption = data.sample?'Checking sample':'Checking feed';
  set(pill,caption);pill.dataset.state=state;set(notice,message);notice.dataset.state=state;notice.hidden=!message;
  button.disabled=pending;button.setAttribute('aria-busy',String(pending));
  const stamp=$('updated');
  set(stamp,stampLabel(data?.updated??null));
  if(data?.updated!=null){stamp.dateTime=new Date(data.updated).toISOString();stamp.title=stamp.textContent;}
  else {stamp.removeAttribute('datetime');stamp.removeAttribute('title');}
}
async function refresh(){
  if(pending)return;
  pending=true;status();
  const ctl=new AbortController(),deadline=setTimeout(()=>ctl.abort(),15000);
  try{
    // Only this same-origin JSON endpoint is ever requested for analytics.
    const res=await fetch('./data/analytics.json',{cache:'no-store',mode:'same-origin',credentials:'omit',redirect:'error',signal:ctl.signal,headers:{Accept:'application/json'}});
    if(!res.ok)throw Error('HTTP '+res.status);
    const next=normalize(await res.json());
    show(next);data=next;failure=false;
  }catch{failure=true;}
  finally{clearTimeout(deadline);pending=false;status();}
}
function tick(){
  const now=Date.now();
  if(now>=due && !document.hidden){due=nextHour(now);void refresh();}
  const seconds=Math.max(0,Math.ceil((due-now)/1000));
  const hh=Math.floor(seconds/3600),mm=Math.floor(seconds%3600/60),ss=seconds%60;
  set($('countdown'),[hh,mm,ss].map(k=>String(k).padStart(2,'0')).join(':'));
  status();
}
$('refresh').addEventListener('click',refresh);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick();});
window.addEventListener('pageshow',tick);
const anchors=[...document.querySelectorAll('.top-nav a')];
let frame=0;
function markSection(){
  frame=0;let active=anchors[0];
  for(const a of anchors){const section=document.getElementById(a.hash.slice(1));if(section && section.getBoundingClientRect().top<window.innerHeight*0.32)active=a;}
  if(window.scrollY>0 && innerHeight+window.scrollY>=document.documentElement.scrollHeight-4)active=anchors[anchors.length-1];
  for(const a of anchors){if(a===active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current');}
}
window.addEventListener('scroll',()=>{if(!frame)frame=requestAnimationFrame(markSection);},{passive:true});
window.addEventListener('resize',()=>{if(!frame)frame=requestAnimationFrame(markSection);},{passive:true});
show(normalize({platforms:null}));markSection();tick();void refresh();setInterval(tick,1000);
