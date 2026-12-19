'use client';
import dynamic from 'next/dynamic';
import data from '../data/bagan.json';
import { RegisterSW } from './register-sw';
import Itinerary from './itinerary';
import OfflineMap from './offline-map';
import { useEffect, useMemo, useRef, useState } from 'react';

const BaganMap = dynamic(() => import('./map'), { ssr: false, loading: () => <div className="map-loading">မြေပုံ ဖွင့်နေသည်…</div> });
type Category = 'all'|'temple'|'viewpoint'|'restaurant'|'hotel'|'ebike_hub'|'landmark'|'favorites';
const categories: {id:Category; label:string}[] = [
  {id:'all',label:'အားလုံး'}, {id:'temple',label:'ဘုရား'}, {id:'viewpoint',label:'ရှုခင်း'},
  {id:'restaurant',label:'စားသောက်ဆိုင်'}, {id:'hotel',label:'ဟိုတယ်'},
  {id:'ebike_hub',label:'E-bike'}, {id:'landmark',label:'အထင်ကရနေရာ'}, {id:'favorites',label:'သိမ်းထားသောနေရာ'},
];
const categoryColors: Partial<Record<Category,string>> = {temple:'#a14b34',viewpoint:'#714aa0',restaurant:'#d68726',hotel:'#176b59',ebike_hub:'#2279a8',landmark:'#676f87'};
const restaurantDirectory = [
  {name:'Sanon Restaurant', area:'ညောင်ဦး · Pyu Saw Hti လမ်း', mapQuery:'Sanon Restaurant Bagan Myanmar'},
  {name:'Mahar Bagan Restaurant', area:'ပုဂံမြို့သစ် · Khayee လမ်း', mapQuery:'Mahar Bagan Restaurant Bagan Myanmar'},
  {name:'Queen Restaurant', area:'ညောင်ဦးနှင့် ပုဂံဟောင်းကြား · Wetkyi-Inn', mapQuery:'Queen Restaurant Bagan Myanmar'},
];
const icons: Record<string, string> = { temple:'⌁', viewpoint:'◉', restaurant:'⌂', hotel:'▣', ebike_hub:'⚡' };
const routeTitles: Record<string, string> = {
  heritage_morning: 'ရှေးဟောင်းဘုရားများ မနက်ခရီးစဉ်',
  sunset_south: 'တောင်ပိုင်းဘုရားများ ညနေခရီးစဉ်',
  '7C1DDEED-1B9E-4B54-8AE9-986BB44C42C1': 'ပြတိုက်နှင့် အထင်ကရနေရာများ',
  '5381343D-1F64-4D39-849A-E889C554B5E6': 'နန်းတော်နှင့် ဗိသုကာလက်ရာများ',
  'A2B3C4D5-E6F7-4G8H-9I0J-K1L2M3N4O5P6': 'ဘုရားများနှင့် ဧရာဝတီမြစ်ကမ်း',
  'F1E2D3C4-B5A6-4987-8765-43210FEDCBA9': 'အရှေ့ပိုင်းဘုရားများ',
  classic_bagan: 'ပုဂံအထင်ကရနေရာများ',
  temples_and_sunrise: 'ဘုရားများနှင့် နေထွက်ချိန်',
  temples_and_sunset: 'ဘုရားများနှင့် နေဝင်ချိန်',
  full_day_bagan: 'ပုဂံတစ်နေ့တာခရီးစဉ်',
};
const routeNotes: Record<string, string> = {
  heritage_morning: 'လမ်းခင်းထားသောလမ်းများ အများစုဖြစ်ပြီး သဲလမ်းတိုများ ရှိနိုင်သည်။',
  sunset_south: 'လမ်းအခြေအနေကို မထွက်မီ စစ်ဆေးပြီး မှောင်မီ ဟိုတယ်ပြန်ရောက်ပါ။',
};
function routeTitle(id: string, title: string) { return routeTitles[id] || title; }
function routeNote(id: string, note: string) { return routeNotes[id] || note; }
const timeLabels: Record<string,string> = {'Check with reception':'ဧည့်ကြိုကောင်တာမှာ မေးရန်',Daylight:'နေ့ခင်းဘက်', 'Late afternoon':'ညနေပိုင်း',Morning:'မနက်ပိုင်း','Early morning':'မနက်စောစော',Sunset:'နေဝင်ချိန်','Sunrise or dusk':'နေထွက်ချိန် သို့မဟုတ် ညနေစောင်း'};
function km(a:[number,number], b:[number,number]) { const r=6371, dLat=(b[0]-a[0])*Math.PI/180, dLng=(b[1]-a[1])*Math.PI/180; const x=Math.sin(dLat/2)**2+Math.cos(a[0]*Math.PI/180)*Math.cos(b[0]*Math.PI/180)*Math.sin(dLng/2)**2; return 2*r*Math.atan2(Math.sqrt(x),Math.sqrt(1-x)); }
export default function Guide() {
  const [hotelId, setHotelId] = useState(data.meta.default_hotel_id); const [routeId, setRouteId] = useState(data.ebike_routes[0].id); const [selectedId, setSelectedId] = useState('ananda'); const [filter, setFilter] = useState<Category>('all');
  const [query, setQuery] = useState('');
  const [online, setOnline] = useState(true);
  const [userLocation, setUserLocation] = useState<{lat:number;lng:number;accuracy:number}>();
  const [focusTarget, setFocusTarget] = useState<{lat:number;lng:number}>();
  const [locationMessage, setLocationMessage] = useState('');
  const [locating, setLocating] = useState(false);
  const [locationCenterTick, setLocationCenterTick] = useState(0);
  const [baganCenterTick, setBaganCenterTick] = useState(0);
  const [mapFullscreen, setMapFullscreen] = useState(false);
  const locationWatch = useRef<number | null>(null);
  const gotFirstLock = useRef(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [visited, setVisited] = useState<string[]>([]);
  useEffect(() => {
    try { setFavorites(JSON.parse(localStorage.getItem('bagan-favorites') || '[]')); } catch { setFavorites([]); }
    try { setVisited(JSON.parse(localStorage.getItem('bagan-visited') || '[]')); } catch { setVisited([]); }
  }, []);
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);
  useEffect(() => {
    if (!mapFullscreen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setMapFullscreen(false); };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mapFullscreen]);
  useEffect(() => () => { if (locationWatch.current !== null) navigator.geolocation.clearWatch(locationWatch.current); }, []);
  function stopLocation() {
    if (locationWatch.current !== null) {
      navigator.geolocation.clearWatch(locationWatch.current);
      locationWatch.current = null;
    }
    gotFirstLock.current = false;
    setLocating(false);
    setUserLocation(undefined);
    setLocationMessage('');
  }
  function startLocationWatch(highAccuracy: boolean) {
    if (locationWatch.current !== null) {
      navigator.geolocation.clearWatch(locationWatch.current);
      locationWatch.current = null;
    }
    locationWatch.current = navigator.geolocation.watchPosition(
      position => {
        setUserLocation({lat:position.coords.latitude,lng:position.coords.longitude,accuracy:position.coords.accuracy});
        setLocationMessage('');
        if (!gotFirstLock.current) {
          gotFirstLock.current = true;
          setLocationCenterTick(tick => tick + 1);
        }
      },
      error => {
        if (error.code === 1) {
          stopLocation();
          setLocationMessage('တည်နေရာခွင့်ပြုချက် ပိတ်ထားသည်။ iPhone Settings → Privacy → Location Services → Safari တွင် Allow ဖွင့်ပါ။');
          return;
        }
        if (highAccuracy) {
          setLocationMessage('GPS ချိတ်ဆက်နေသည်…');
          startLocationWatch(false);
          return;
        }
        stopLocation();
        setLocationMessage('GPS signal မရသေးပါ။ အပြင်ဘက် (မိုးကောင်းကင်မြင်ရသည့်နေရာ) တွင် ပြန်စမ်းပါ။');
      },
      highAccuracy
        ? {enableHighAccuracy:true,maximumAge:30000,timeout:12000}
        : {enableHighAccuracy:false,maximumAge:120000,timeout:20000}
    );
  }
  function toggleLocation() {
    if (locating || locationWatch.current !== null) {
      stopLocation();
      return;
    }
    if (!navigator.geolocation) { setLocationMessage('ဤ browser တွင် တည်နေရာမရနိုင်ပါ။'); return; }
    if (!window.isSecureContext) { setLocationMessage('HTTPS ဖြင့် ဖွင့်မှသာ တည်နေရာ ရနိုင်ပါမည်။'); return; }
    setFocusTarget(undefined);
    setLocating(true);
    gotFirstLock.current = false;
    setLocationMessage('တည်နေရာ ရယူနေသည်…');
    startLocationWatch(true);
  }
  function toggleFavorite(id: string) {
    setFavorites(current => {
      const next = current.includes(id) ? current.filter(value => value !== id) : [...current, id];
      localStorage.setItem('bagan-favorites', JSON.stringify(next));
      return next;
    });
  }
  function toggleVisited(id: string) {
    setVisited(current => {
      const next = current.includes(id) ? current.filter(value => value !== id) : [...current, id];
      localStorage.setItem('bagan-visited', JSON.stringify(next));
      return next;
    });
  }
  const hotel = data.hotels.find(h => h.id === hotelId)!; const ride = data.ebike_routes.find(r => r.id === routeId); const route = ride ?? data.reference_routes.find(r=>r.id===routeId)!;
  const routePlaces = useMemo(() => route.stops.map(s => data.places.find(p => p.id === s.place_id)!).filter(Boolean), [route]);
  const selected = data.places.find(p => p.id === selectedId) || routePlaces[0];
  const visible = useMemo(() => data.places.filter(p => {
    const matchesCategory = filter === 'all' || (filter === 'favorites' ? favorites.includes(p.id) : p.category === filter);
    const matchesQuery = `${p.name_mm || ''} ${p.name_en}`.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
    return matchesCategory && matchesQuery;
  }), [filter, favorites, query]);
  const nearby = useMemo(() => {
    const origin: [number,number] = userLocation ? [userLocation.lat,userLocation.lng] : [hotel.lat,hotel.lng];
    return visible.filter(p=>p.id!==hotelId).map(place=>({place,distance:km(origin,[place.lat,place.lng])})).sort((a,b)=>a.distance-b.distance).slice(0,6);
  }, [visible, userLocation, hotel, hotelId]);
  function showPlaceOnMap(id:string) {
    const place=data.places.find(item=>item.id===id);
    if (!place) return;
    setSelectedId(id);
    setFocusTarget({lat:place.lat,lng:place.lng});
    if (window.matchMedia('(max-width: 600px)').matches) requestAnimationFrame(()=>document.querySelector('.map-wrap')?.scrollIntoView({block:'start',behavior:'smooth'}));
  }
  function chooseCategory(next:Category) {
    setFilter(next);
    setQuery('');
    setFocusTarget(undefined);
    const first=data.places.find(place=>next==='favorites'?favorites.includes(place.id):next==='all'||place.category===next);
    if (first && next!=='all') setSelectedId(first.id);
  }
  function loopDistance(loop: typeof data.ebike_routes[number]) {
    const points = [hotel, ...loop.stops.map(stop => data.places.find(p => p.id === stop.place_id)!), hotel];
    return points.slice(1).reduce((total, point, i) =>
      total + km([points[i].lat, points[i].lng], [point.lat, point.lng]), 0).toFixed(1);
  }
  const returnLink = `https://www.google.com/maps/dir/?api=1&destination=${hotel.lat},${hotel.lng}`;
  const mapsLink = selected ? `https://www.google.com/maps/dir/?api=1&origin=${hotel.lat},${hotel.lng}&destination=${selected.lat},${selected.lng}&travelmode=bicycling` : '#';
  return <main>
    <header className="app-header"><h1>ပုဂံခရီးလမ်းညွှန်</h1><span>တက်ရောက်ခွင့်ရှိသောဘုရားများသာ တက်ပါ · ဝင်ခွင့်ကို ရောက်ရှိချိန် စစ်ဆေးပါ</span></header>
    <div className="warning-banner" role="alert"><strong>⚠️ သတိပေးချက် —</strong> ည ၇:၀၀ နာရီနောက်ပိုင်း တစ်ယောက်တည်း အပြင်မသွားပါနှင့်။ လုံခြုံရေးအရ အန္တရာယ်ရှိနိုင်သောကြောင့် လမ်းမီးမရှိသော နေရာများနှင့် သဲလမ်းများကို ရှောင်၍ မမှောင်မီ ဟိုတယ်သို့ ပြန်ပါ။</div>
    <RegisterSW />
    {!online && <div className="offline-banner" role="status">အင်တာနက်မရှိပါ။ Offline မြေပုံ၊ ဟိုတယ်ပြန်ဦးတည်ချက်၊ နေရာမှတ်စုနှင့် ခရီးစဉ်ကို ဆက်သုံးနိုင်သည်။</div>}
    <section className="controls"><div><label htmlFor="hotel">စတင်မည့်နေရာ</label><select id="hotel" value={hotelId} onChange={e => setHotelId(e.target.value)}>{data.hotels.map(h => <option key={h.id} value={h.id}>{h.name}</option>)}</select><a className="block text-xs underline mt-2" href={returnLink} target="_blank" rel="noreferrer">ဟိုတယ်သို့ လမ်းညွှန် ↗</a></div><div><label>ခရီးထွက်ချိန်</label><div className="segmented">{data.ebike_routes.map(r => <button className={r.id===routeId?'active':''} key={r.id} onClick={()=>setRouteId(r.id)}>{r.period==='morning'?'မနက်ပိုင်း':'ညနေပိုင်း'}</button>)}</div></div>{ride ? <><div className="ride-stat"><b>{loopDistance(ride)} ကီလိုမီတာ</b><span>အသွားအပြန် ခန့်မှန်းအကွာအဝေး</span></div><div className="ride-stat"><b>မိနစ် {ride.est_duration_min}</b><span>ရပ်နားချိန်ပါ ခန့်မှန်းချက်</span></div></> : <span>နေရာ {route.stops.length} ခု · ကြာချိန်မတွက်ရသေး</span>}</section>
    <section className="place-search" aria-label="နေရာရှာဖွေရန်"><label htmlFor="place-query">နေရာရှာရန်</label><input id="place-query" type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="ဘုရားအမည် (မြန်မာ / English)" /><span>{visible.length} နေရာ</span>{query && <div className="search-results">{visible.slice(0,8).map(p=><button key={p.id} onClick={()=>{showPlaceOnMap(p.id);setQuery('')}}>{p.name_mm || p.name_en}<small>{p.name_en}</small></button>)}{visible.length===0 && <p>ရှာဖွေမှုနှင့် ကိုက်ညီသည့်နေရာ မရှိပါ။</p>}</div>}</section>
    <section className="nearby" aria-label="အနီးဆုံးနေရာများ"><div className="nearby-title"><strong>အနီးဆုံးနေရာများ</strong><small>{userLocation?'လက်ရှိ GPS မှ':'ဟိုတယ်မှ'} · မျဉ်းဖြောင့်အကွာအဝေး</small></div><div className="nearby-list">{nearby.map(({place,distance})=><button key={place.id} onClick={()=>showPlaceOnMap(place.id)}><span>{place.name_mm || place.name_en}</span><small>{distance.toFixed(1)} km</small></button>)}{nearby.length===0 && <span className="nearby-empty">ဤစစ်ထုတ်မှုတွင် နေရာမရှိပါ။</span>}</div></section>
    <section className="content-grid"><div className="left-column"><div className="section-label"><span>၁ / ခရီးလမ်းကြောင်းရွေးရန်</span><small>မျဉ်းဖြောင့် အသွားအပြန်</small></div>{data.ebike_routes.map(r => <article className={'route-card '+(r.id===routeId?'chosen':'')} key={r.id} onClick={()=>setRouteId(r.id)}><div><p className="route-kind">{r.period==='morning'?'မနက်ပိုင်း':'ညနေပိုင်း'}</p><h2>{routeTitle(r.id, r.title)}</h2><p>{routeNote(r.id, r.terrain_note)}</p></div><strong>{loopDistance(r)} <small>ကီလိုမီတာ</small></strong></article>)}<h2 className="mt-5 mb-2 font-bold">အခြားခရီးစဉ်များ</h2>
    {data.reference_routes.map((r,i)=><button key={r.id} className={'route-card w-full text-left text-sm '+(r.id===routeId?'chosen':'')} onClick={()=>{setRouteId(r.id);setSelectedId(r.stops[0].place_id)}}>{i+1}. {routeTitle(r.id, r.title)} · နေရာ {r.stops.length} ခု</button>)}
    <div className="safety"><b>မထွက်ခင် စစ်ရန်</b><p>ဘရိတ်၊ မီး၊ ဘက်ထရီ စစ်ပါ။ အငှားe-bikeများ ပြန်အပ်ချိန် စစ်ဆေးပါ။ ညနေနေဝင်ပြီးနောက် မီးမရှိသော သဲလမ်းများကို ရှောင်ပါ။ ဘေးကင်းရေးသာ အဓိကပါ။</p></div></div>
    <div className={[online ? 'map-wrap' : 'map-wrap map-wrap-offline', mapFullscreen ? 'map-wrap-fullscreen' : ''].filter(Boolean).join(' ')}>
      <div className="map-filter">{categories.map(f=><button key={f.id} className={filter===f.id?'active':''} onClick={()=>chooseCategory(f.id)} aria-pressed={filter===f.id}>{categoryColors[f.id] && <span className="category-dot" style={{backgroundColor:categoryColors[f.id]}} />}{f.label}</button>)}</div>
      <div className="location-control">
        <button type="button" onClick={toggleLocation} aria-pressed={locating}>{locating ? '● တည်နေရာ · ပိတ်ရန်' : '◎ ကျွန်ုပ်၏တည်နေရာ'}</button>
        {userLocation && <button type="button" onClick={()=>{setFocusTarget(undefined);setLocationCenterTick(t=>t+1)}}>◎ ကျွန်ုပ်နေရာ</button>}
        {userLocation && <button type="button" onClick={()=>{setFocusTarget(undefined);setBaganCenterTick(t=>t+1)}}>⌂ ပုဂံသို့</button>}
        <button type="button" className="fullscreen-toggle" onClick={()=>setMapFullscreen(v=>!v)} aria-pressed={mapFullscreen}>{mapFullscreen ? '✕ ပိတ်ရန်' : '⛶ အပြည့်ကြည့်ရန်'}</button>
        {locationMessage && <span role="status">{locationMessage}</span>}
        {userLocation && !locationMessage && <span role="status">GPS ±{Math.round(userLocation.accuracy)}m · ဟိုတယ်မှ {km([userLocation.lat,userLocation.lng],[hotel.lat,hotel.lng]).toFixed(1)} km</span>}
      </div>
      {visible.length===0 && filter!=='all' && <div className="map-empty">ဤအမျိုးအစားတွင် နေရာမရှိပါ။</div>}
      {online ? <BaganMap key={hotelId+routeId} hotel={hotel} roundTrip={!!ride} places={visible.filter(p=>p.id!==hotelId)} route={routePlaces} selected={selected?.id} onSelect={setSelectedId} origin={[hotel.lat,hotel.lng]} userLocation={userLocation} focusTarget={focusTarget} filter={filter} fullscreen={mapFullscreen} locationCenterTick={locationCenterTick} baganCenterTick={baganCenterTick} /> : <OfflineMap hotel={hotel} routeId={route.id} roundTrip={!!ride} places={visible.filter(p=>p.id!==hotelId)} route={routePlaces} selected={selected?.id} onSelect={setSelectedId} origin={[hotel.lat,hotel.lng]} userLocation={userLocation} focusTarget={focusTarget} filter={filter} locationCenterTick={locationCenterTick} baganCenterTick={baganCenterTick} fullscreen={mapFullscreen} />}
      {mapFullscreen && selected && <div className="fullscreen-selected-bar"><span><strong>{selected.name_mm || selected.name_en}</strong><small>{selected.name_en} · ဟိုတယ်မှ {km([selected.lat,selected.lng],[hotel.lat,hotel.lng]).toFixed(1)} km</small></span><button type="button" onClick={()=>{setMapFullscreen(false);requestAnimationFrame(()=>document.querySelector('.drawer')?.scrollIntoView({block:'start',behavior:'smooth'}))}}>အသေးစိတ်</button></div>}
      <p className="map-caption"><a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a> · လမ်းအခြေအနေကို ဒေသခံများထံ စစ်ဆေးပါ။</p>
    </div>
    <aside className="drawer">{selected && <><div className="drawer-top"><span className="place-icon">{icons[selected.category]}</span>{selected.verified && <span className="badge verified">စစ်ဆေးပြီး</span>}</div><p className="eyebrow">{selected.zone.replace('_',' ')} · {selected.category==='temple'?'ဘုရား':selected.category==='hotel'?'ဟိုတယ်':selected.category==='restaurant'?'စားသောက်ဆိုင်':'နေရာ'}</p><h2>{selected.name_mm || selected.name_en}</h2><div className="place-actions"><button className="favorite-button" onClick={()=>toggleFavorite(selected.id)} aria-pressed={favorites.includes(selected.id)}>{favorites.includes(selected.id)?'★ သိမ်းထားပြီး':'☆ အကြိုက်ဆုံးထဲ သိမ်းရန်'}</button><button className="favorite-button" onClick={()=>toggleVisited(selected.id)} aria-pressed={visited.includes(selected.id)}>{visited.includes(selected.id)?'✓ သွားပြီး':'○ သွားပြီးဟု မှတ်ရန်'}</button></div>{selected.name_mm && <p className="burmese secondary-name">{selected.name_en}</p>}{selected.photo && <figure className="my-4">
      <img className="w-full rounded" src={selected.photo.src} alt={selected.id==='myazedi_pagoda'?'Myazedi inscription':selected.name_en}/>
    <figcaption className="mt-1 text-xs"><a className="underline" href={selected.photo.source} target="_blank" rel="noreferrer">{selected.photo.author} · မူရင်းပုံ</a> · <a className="underline" href={selected.photo.license_url} target="_blank" rel="noreferrer">{selected.photo.license}</a></figcaption>
    </figure>}
    {selected.history_mm ? <section lang="my" className="place-summary">
      <p className="font-semibold">{[selected.era_mm,selected.patron_mm].filter(Boolean).join(' · ')}</p>
      <p>{selected.history_mm}</p>
      {'folklore_mm' in selected && selected.folklore_mm && <div className="folklore-box"><b>ဒေသခံ ပါးစပ်ရာဇဝင်</b><p>{selected.folklore_mm}</p></div>}
      {selected.history_review && <p className="text-xs text-amber-800">သမိုင်းအချက်အလက် ထပ်စစ်ရန်</p>}
      {selected.history_sources.some(url => !url.includes('raw.githubusercontent.com')) && <details className="source-details"><summary>ကိုးကားချက်များ</summary>{selected.history_sources.filter(url => !url.includes('raw.githubusercontent.com')).map((url,i)=><a key={url} className="underline mr-2" href={url} target="_blank" rel="noreferrer">ရင်းမြစ် {i+1} ↗</a>)}</details>}
    </section> : selected.category==='temple' && <p lang="my">သမိုင်းအချက်အလက် စစ်ဆေးဆဲ</p>}
    {selected.website && <a className="underline text-sm" href={selected.website} target="_blank" rel="noreferrer">ဟိုတယ်ဝက်ဘ်ဆိုက် ↗</a>}<dl><div><dt>သွားရန်အချိန်</dt><dd>{timeLabels[selected.best_time] || 'ရောက်မှ စစ်ဆေးပါ'}</dd></div><div><dt>ဘုရားပေါ်</dt><dd className="no">{selected.category==='temple' ? 'မတက်ပါနှင့်' : '—'}</dd></div></dl><div className="etiquette"><b>မသွားမှီ သိထားရန်</b><p>{selected.category==='temple' ? 'ဝင်ခွင့်၊ ထွက်ခွင့်နှင့် အတွင်းဝင်ခွင့်ကို အတည်မပြုရသေးပါ။ ရောက်မှ စစ်ဆေးပါ။ ပခုံးနှင့် ဒူးဖုံးပြီး သတ်မှတ်နေရာတွင် ဖိနပ်၊ ခြေအိတ်ချွတ်ပါ။' : 'ဝင်ခွင့်၊ ဖွင့်ချိန်နှင့် ဈေးနှုန်းကို ရောက်မှ စစ်ဆေးပါ။'}</p></div><a className="directions" href={selected.id===hotelId ? returnLink : mapsLink} target="_blank" rel="noreferrer">{selected.id===hotelId ? 'ဟိုတယ်သို့ လမ်းညွှန်' : 'Google Maps လမ်းညွှန်'} ↗</a>{!selected.source.includes('raw.githubusercontent.com') && <p className="verified-date"><a className="underline" href={selected.source} target="_blank" rel="noreferrer">မြေပုံရင်းမြစ် ↗</a></p>}</>}</aside></section>
    <div className="px-6 pt-6"><label htmlFor="temple">ဘုရားမှတ်စု ရွေးရန်</label>
    <select className="max-w-full" id="temple" value={selected.category==='temple'?selected.id:''} onChange={e=>{setSelectedId(e.target.value);document.querySelector('.drawer')?.scrollIntoView({block:'start'})}}>
    <option value="" disabled>ဘုရားရွေးရန်</option>{data.places.filter(p=>p.category==='temple').map(p=><option key={p.id} value={p.id}>{p.name_mm} · {p.name_en}{p.history_mm?'':' (စစ်ဆေးဆဲ)'}</option>)}</select></div>
    <section className="stops"><div className="section-label"><span>၂ / {routeTitle(route.id, route.title)}</span><small>နေရာတစ်ခုရွေးပြီး အသေးစိတ်ကြည့်ရန်</small></div><div className="stop-list">{route.stops.map((s,i)=>{const p=data.places.find(x=>x.id===s.place_id)!; return <button key={i} onClick={()=>setSelectedId(s.place_id)} className={selectedId===s.place_id?'selected':''}><em>{visited.includes(p.id)?'✓':String(i+1).padStart(2,'0')}</em><span><b>{p.name_mm || p.name_en}</b><small>{visited.includes(p.id)?'သွားပြီး':s.note}</small></span><i>→</i></button>})}</div></section>
    <Itinerary hotelName={hotel.name} visited={visited} onToggleVisited={toggleVisited} onSelect={id=>{setSelectedId(id);document.querySelector('.drawer')?.scrollIntoView({block:'start',behavior:'smooth'})}} />
    <section className="restaurant-directory"><h2>စားသောက်ဆိုင်များ</h2><p>နေရာအမည်များကို လမ်းညွှန်စာရင်းအဖြစ်သာ အသုံးပြုပါ။ ဖွင့်မဖွင့်၊ တည်နေရာနှင့် ဈေးနှုန်းကို မသွားမှီ စစ်ဆေးပါ။</p><div>{restaurantDirectory.map(item=><article key={item.name}><strong>{item.name}</strong><span>{item.area}</span><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.mapQuery)}`} target="_blank" rel="noreferrer">တည်နေရာကြည့်ရန် (Google Maps) ↗</a></article>)}</div></section>
    <section className="rates"><div><p className="eyebrow">ခန့်မှန်းနှုန်း</p><h2>သွားလာရေးအချက်အလက်</h2><p>အောက်ပါနှုန်းများမှာ ခန့်မှန်းချက်ဖြစ်ပြီး ဆိုင်တွင် ပြန်မေးရန်လိုပါသည်။</p></div><div className="rate-table">{data.transport_rates.map(r=><div key={r.mode}><b>{r.mode==='ebike'?'E-bike':r.mode==='horse_cart'?'မြင်းလှည်း':'ကား'}</b><span>{r.price_mmk_approx ? `${r.price_mmk_approx.toLocaleString()}${'price_mmk_max_approx' in r ? `–${r.price_mmk_max_approx?.toLocaleString()}` : ' မှစ'} ကျပ်` : 'ဈေးနှုန်း မသိရသေး'}</span><small>{r.verified ? `စစ်ဆေးပြီး ${r.verified_date}` : 'ခန့်မှန်းနှုန်း · ဆိုင်တွင်စစ်ဆေးပါ'}</small></div>)}</div></section>
    <footer>
      <p>ပုဂံခရီးလမ်းညွှန် · ဒေတာရက်စွဲ {data.meta.data_version} · ဝင်ခွင့်၊ လမ်းအခြေအနေနှင့် ဈေးနှုန်းကို ရောက်ရှိချိန်တွင် စစ်ဆေးပါ။</p>
      <p className="powered-by" lang="en">
        <span>Powered by</span>{' '}
        <strong>Hlaing Min Kyaw</strong>{' '}
        <span className="powered-by-alias">( Winter Solider )</span>
      </p>
    </footer>
  </main>;
}
