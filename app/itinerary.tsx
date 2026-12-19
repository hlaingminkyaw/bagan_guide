'use client';
import { useEffect, useState } from 'react';
import data from '../data/bagan.json';

type Period = 'morning' | 'afternoon';
type Day = { title: string; morning: string[]; afternoon: string[] };
const defaults: Day[] = [
  {title:'ညောင်ဦးနှင့် ပုဂံဟောင်း', morning:['shwezigon','htilominlo','ananda'], afternoon:['thatbyinnyu','mahabodi_temple','bu_hpaya']},
  {title:'မင်းနန်သူနှင့် မြင်းကပါ', morning:['sulamani','dhammayangyi','dhammayazika'], afternoon:['gubyaukgyi','myazedi_pagoda','manuha']},
  {title:'ပုဂံတောင်ပိုင်း', morning:['nannpaya','shwesandaw'], afternoon:['lawkananda','bu_hpaya']},
];
const keyFor = (day:number, period:Period, id:string) => `${day}:${period}:${id}`;
const allIds = (days:Day[]) => days.flatMap(day=>[...day.morning,...day.afternoon]).sort().join('|');

export default function Itinerary({hotelName,visited,onSelect,onToggleVisited}: {
  hotelName:string; visited:string[]; onSelect:(id:string)=>void; onToggleVisited:(id:string)=>void;
}) {
  const [dayCount,setDayCount] = useState(2);
  const [middayRest,setMiddayRest] = useState(true);
  const [plans,setPlans] = useState<Day[]>(defaults);
  const [skipped,setSkipped] = useState<string[]>([]);
  const [replacements,setReplacements] = useState<Record<string,string>>({});
  const [editing,setEditing] = useState<string | null>(null);
  const [moving,setMoving] = useState<string | null>(null);
  const [loaded,setLoaded] = useState(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('bagan-itinerary-v1') || 'null');
      if (saved) {
        if ([1,2,3].includes(saved.dayCount)) setDayCount(saved.dayCount);
        if (typeof saved.middayRest === 'boolean') setMiddayRest(saved.middayRest);
        const validPlans = Array.isArray(saved.plans) && saved.plans.length===defaults.length &&
          saved.plans.every((day:Day)=>(['morning','afternoon'] as Period[]).every(period=>Array.isArray(day[period]) && day[period].every(id=>typeof id==='string'))) &&
          allIds(saved.plans)===allIds(defaults);
        const restored:Day[] = validPlans ? saved.plans.map((day:Day,index:number)=>({...defaults[index],morning:day.morning,afternoon:day.afternoon})) : defaults;
        if (validPlans) setPlans(restored);
        const validKeys = restored.flatMap((day,index)=>(['morning','afternoon'] as Period[]).flatMap(period=>day[period].map(id=>keyFor(index,period,id))));
        if (Array.isArray(saved.skipped)) setSkipped(saved.skipped.filter((value:unknown):value is string => typeof value === 'string' && validKeys.includes(value)));
        if (saved.replacements && typeof saved.replacements === 'object') {
          setReplacements(Object.fromEntries(Object.entries(saved.replacements).filter(([key,value])=>validKeys.includes(key) && data.places.some(place=>place.id===value && place.category==='temple')) as [string,string][]));
        }
      }
    } catch { /* Use the default plan if storage is unavailable. */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem('bagan-itinerary-v1',JSON.stringify({dayCount,middayRest,plans,skipped,replacements})); } catch { /* The plan still works until reload. */ }
  }, [loaded,dayCount,middayRest,plans,skipped,replacements]);

  function move(dayIndex:number, period:Period, index:number, direction:-1|1) {
    setPlans(current=>current.map((day,i)=>{
      if (i!==dayIndex) return day;
      const places=[...day[period]];
      const next=index+direction;
      if (next<0 || next>=places.length) return day;
      [places[index],places[next]]=[places[next],places[index]];
      return {...day,[period]:places};
    }));
  }
  function toggleSkip(key:string) { setSkipped(current=>current.includes(key)?current.filter(item=>item!==key):[...current,key]); }
  function moveTo(dayIndex:number, period:Period, id:string, targetDay:number, targetPeriod:Period) {
    if (dayIndex===targetDay && period===targetPeriod) return;
    if (plans[targetDay][targetPeriod].includes(id)) return;
    const oldKey=keyFor(dayIndex,period,id);
    const newKey=keyFor(targetDay,targetPeriod,id);
    setPlans(current=>current.map((day,index)=>{
      if (index===dayIndex && index===targetDay) return {...day,[period]:day[period].filter(item=>item!==id),[targetPeriod]:[...day[targetPeriod],id]};
      if (index===dayIndex) return {...day,[period]:day[period].filter(item=>item!==id)};
      if (index===targetDay) return {...day,[targetPeriod]:[...day[targetPeriod],id]};
      return day;
    }));
    setSkipped(current=>current.includes(oldKey)?[...current.filter(item=>item!==oldKey),newKey]:current);
    setReplacements(current=>{
      if (!current[oldKey]) return current;
      const next={...current,[newKey]:current[oldKey]};
      delete next[oldKey];
      return next;
    });
    setMoving(null);
    setEditing(null);
  }
  function replace(key:string, originalId:string, nextId:string) {
    setReplacements(current=>{
      const next={...current};
      if (nextId===originalId) delete next[key]; else next[key]=nextId;
      return next;
    });
    setSkipped(current=>current.filter(item=>item!==key));
    setEditing(null);
  }
  function rows(dayIndex:number,period:Period) {
    if (!plans[dayIndex][period].length) return <span className="empty-period">ဤအပိုင်းတွင် နေရာမရှိပါ။</span>;
    return plans[dayIndex][period].map((id,index)=>{
      const place=data.places.find(item=>item.id===id);
      if (!place) return null;
      const key=keyFor(dayIndex,period,id);
      const isSkipped=skipped.includes(key);
      const name=place.name_mm || place.name_en;
      const actualId=replacements[key] || id;
      const actual=data.places.find(item=>item.id===actualId) || place;
      const alternatives=data.places.filter(item=>item.category==='temple' && item.zone===place.zone && item.id!==id);
      return <div key={key} className={'itinerary-place'+(isSkipped?' skipped':'')}>
        <button className="itinerary-name" onClick={()=>onSelect(actualId)}>{actual.name_mm || actual.name_en}</button>
        {actualId!==id && <small className="replacement-note">မူလနေရာ: {name} · ဝင်ခွင့်ကို ရောက်မှ စစ်ပါ</small>}
        <div className="itinerary-actions">
          <button onClick={()=>move(dayIndex,period,index,-1)} disabled={index===0} aria-label={`${name} အပေါ်ရွှေ့ရန်`}>↑</button>
          <button onClick={()=>move(dayIndex,period,index,1)} disabled={index===plans[dayIndex][period].length-1} aria-label={`${name} အောက်ရွှေ့ရန်`}>↓</button>
          <button onClick={()=>toggleSkip(key)} aria-pressed={isSkipped}>{isSkipped?'ပြန်ထည့်':'ကျော်'}</button>
          <button onClick={()=>setMoving(current=>current===key?null:key)} aria-expanded={moving===key}>ရွှေ့</button>
          <button onClick={()=>setEditing(current=>current===key?null:key)} aria-expanded={editing===key}>{actualId===id?'အစားထိုး':'ပြန်ရွေး'}</button>
          <button onClick={()=>onToggleVisited(actualId)} aria-pressed={visited.includes(actualId)}>{visited.includes(actualId)?'✓ သွားပြီး':'○ သွားပြီး'}</button>
        </div>
        {editing===key && <div className="replacement-picker"><label htmlFor={`replace-${key}`}>အစားထိုးမည့်နေရာ (တူညီသောဒေသ)</label><select id={`replace-${key}`} value={actualId} onChange={event=>replace(key,id,event.target.value)}><option value={id}>မူလနေရာ — {name}</option>{alternatives.map(item=><option key={item.id} value={item.id}>{item.name_mm || item.name_en}</option>)}</select><small>ဖွင့်ထားမှုနှင့် ဝင်ခွင့်ကို ရောက်မှ စစ်ဆေးပါ။</small></div>}
        {moving===key && <div className="replacement-picker"><label htmlFor={`move-${key}`}>ရွှေ့မည့်နေ့နှင့်အပိုင်း</label><select id={`move-${key}`} value="" onChange={event=>{const [targetDay,targetPeriod]=event.target.value.split(':');moveTo(dayIndex,period,id,Number(targetDay),targetPeriod as Period)}}><option value="" disabled>ရွေးရန်</option>{plans.slice(0,dayCount).flatMap((day,index)=>(['morning','afternoon'] as Period[]).filter(part=>!(index===dayIndex && part===period) && !day[part].includes(id)).map(part=><option key={`${index}:${part}`} value={`${index}:${part}`}>နေ့ {index+1} · {part==='morning'?'မနက်ပိုင်း':'နေ့လယ်နောက်ပိုင်း'}</option>))}</select></div>}
      </div>;
    });
  }
  return <section className="itinerary" aria-labelledby="itinerary-title">
    <div className="itinerary-heading"><div><h2 id="itinerary-title">နေ့အလိုက် ခရီးစဉ်မူကြမ်း</h2><p>အစီအစဉ်ပြင်ထားမှုကို ယခုဖွင့်ထားသည့်ဖုန်း/Browser တွင်သာ သိမ်းထားသည်။ အခြားစက်သို့ မကူးပါ။</p></div><div className="day-switch" aria-label="ခရီးရက်ရွေးရန်">{[1,2,3].map(count=><button key={count} className={dayCount===count?'active':''} aria-pressed={dayCount===count} onClick={()=>setDayCount(count)}>{count} ရက်</button>)}</div></div>
    <label className="rest-toggle"><input type="checkbox" checked={middayRest} onChange={e=>setMiddayRest(e.target.checked)} /> နေ့လယ် {hotelName} သို့ ပြန်နားရန်</label>
    <div className="itinerary-days">{plans.slice(0,dayCount).map((day,index)=><article key={day.title} className="itinerary-day"><h3>နေ့ {index+1} · {day.title}</h3><p>မနက်ပိုင်း</p><div className="itinerary-places">{rows(index,'morning')}</div>{middayRest && <div className="rest-note">နေ့လယ် · {hotelName} သို့ ပြန်နားရန် (လမ်းနှင့်ကြာချိန် စစ်ရန်)</div>}<p>နေ့လယ်နောက်ပိုင်း</p><div className="itinerary-places">{rows(index,'afternoon')}</div></article>)}</div>
  </section>;
}
