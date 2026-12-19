# Bagan Field Guide — MVP Plan

## Goal

Build an offline-capable Bagan travel guide for practical temple visits and e-bike route planning. The app must present uncertain, changing information—prices, access, road conditions, operating status—as dated and verifiable notes rather than permanent facts.

## Current MVP · 2026-12-18

**ခရီးစဉ်အခြေစိုက်ရာ** — [Bagan Sense Hotel](https://www.bagansensehotel.com/)၊ ညောင်ဦး၊ အနော်ရထာလမ်း။ `meta.default_hotel_id` = `bagan_sense`။

နေရာ ၅၇ ခုထဲမှာ ဟိုတယ် ၅ ခု ပါပြီးသားဖြစ်ပါတယ်။ မြေပြင်အတည်ပြုပြီးတဲ့နေရာ ၀ ခုပါ။ OpenStreetMap snapshot ရက်စွဲက 2026-06-01 ဖြစ်ပါတယ်။

| အမျိုးအစား | လက်ရှိ | ရည်မှန်းချက် |
|---|---:|---:|
| ဘုရား၊ စေတီ | 45 | 45+ |
| ဟိုတယ် | 5 | 5 |
| ရှုခင်းကြည့်နေရာ | 2 | 8+ |
| စားသောက်ဆိုင် | မြေပုံ pin ပါ 2၊ အမည်/ဒေသစာရင်းသာ 3 | 20+ |
| E-bike အငှားဆိုင် | 1 | 5+ |
| နန်းတော်၊ ပြတိုက် | 2 | 2 |
| GitHub ခရီးစဉ် | 4 | 4+ |
| ဟိုတယ်အခြေပြု E-bike ခရီးစဉ် | 2 | 6+ |

### ပြီးထားသောအလုပ်များ

- Next.js + React + Tailwind-enabled project structure
- Leaflet map with OpenStreetMap tiles
- Static source of truth: `data/bagan.json`
- Hotel selector, Bagan Sense Hotel default pin, Back to Hotel link
- Morning and evening loops with straight-line round trips only
- Four reference itineraries, place source links and verification badges
- Place history, etiquette, climbing-status, and Google Maps direction links
- Validation command: `npm run data:validate`
- PWA manifest and service-worker cache for core shell and data endpoint
- မြန်မာစာအခြေပြု mobile UI၊ hero အကြီးစားဖယ်ရှားပြီး ကျစ်လျစ်သော header
- မြန်မာ/အင်္ဂလိပ် အမည်ရှာဖွေခြင်း၊ အမျိုးအစားအားလုံး စစ်ထုတ်ခြင်း၊ favorites နှင့် သွားပြီးမှတ်ခြင်း (စက်ထဲသိမ်း)
- ခွင့်ပြုချက်တောင်းပြီး လက်ရှိ GPS pin နှင့် တိကျမှုအဝိုင်းပြခြင်း၊ GPS သို့မဟုတ် ဟိုတယ်မှ အနီးဆုံးနေရာ ၆ ခု စီခြင်း (မျဉ်းဖြောင့်အကွာအဝေး)
- အနီးဆုံးနေရာ/ရှာဖွေရလဒ်ကို နှိပ်လျှင် မြေပုံကို pin ဆီ ရွှေ့ခြင်း၊ ရွေးထားသည့် pin အမည်ပြခြင်း၊ အမျိုးအစား filter ဖြင့် map zoom ချိန်ခြင်းနှင့် အရောင်ကွဲ pin များ
- ၁/၂/၃ ရက် ခရီးစဉ်မူကြမ်း၊ နေ့လယ်ဟိုတယ်ပြန်နားရန် ရွေးချယ်မှု
- E-bike ၂၅,၀၀၀ ကျပ်မှစနှင့် မြင်းလှည်း ၃၀,၀၀၀–၅၀,၀၀၀ ကျပ်ကို သုံးစွဲသူပေးသည့် အတည်မပြုရသေးသော ခန့်မှန်းချက်အဖြစ် ပြခြင်း
- စားသောက်ဆိုင် ၃ ဆိုင်၏ အမည်/ဒေသ/ရင်းမြစ်စာရင်း (pin နှင့် လက်ရှိဖွင့်မဖွင့် မအတည်ပြုရသေး)
- PWA icon၊ cache update၊ offline ဖြစ်ချိန် မြေပုံအစား ခရီးစဉ်နေရာစာရင်းနှင့် ဟိုတယ် GPS ပြခြင်း

## Data Rules

1. Every place needs a stable `id`, category, zone, latitude, and longitude.
2. `last_verified` records the date of manual confirmation. Keep it null and set `verified` to false until confirmed. Record source publication dates separately.
3. Prices and opening hours must have a `verified_date`; otherwise show them as unverified notes.
4. `climb_allowed` defaults to `false` unless a current official/local confirmation proves otherwise.
5. Do not scrape restricted or login-gated sources. Add TikTok/video findings only through manually entered field notes.

## Data Schema

### `places[]`

`id`, `name_mm`, `name_en`, `zone`, `category`, `lat`, `lng`, `climb_allowed`, `history_short`, `best_time`, `entry_fee_note`, `last_verified`, `verified`, `source`

Allowed zones:

- `nyaung_u`
- `old_bagan`
- `minnanthu`
- `myinkaba`
- `new_bagan`

Allowed categories:

- `temple`
- `viewpoint`
- `restaurant`
- `hotel`
- `ebike_hub`
- `landmark`

### `hotels[]`

`id`, `name`, `zone`, `lat`, `lng`

### `ebike_routes[]`

`id`, `title`, `period`, `from_hotel_id`, `est_duration_min`, `est_distance_km`, `battery_safe`, `terrain_note`, `distance_method`, `stops[]`

Each stop uses `{ place_id, note }`. The validator rejects references to missing places or hotel origins.

### `reference_routes[]`

`id`, `title`, `stops[]` in source order. These itineraries have no confirmed road geometry or ride times.

### `transport_rates[]`

`mode`, `unit`, `price_mmk_approx`, `source_note`, `verified_date`, `verified`

Use `null` for an unknown price. A traveler-supplied estimate may be recorded with its source and date, but must remain `verified: false` and be labeled as an estimate in the app. The horse-cart estimate also has `price_mmk_max_approx`.

## ကျန်ရှိသောအလုပ်များ

ခရီးမထွက်မီ Phase 1 နဲ့ 2 ကို ဦးစားပေးပြီး Phase 6 ထဲက offline စမ်းသပ်မှုကိုပါ ပြီးအောင်လုပ်ရန်။

### Phase 1 — အချက်အလက် စစ်ဆေးဖြည့်စွက်ရန်

၂၀၂၆ ဒီဇင်ဘာ ၁၈ အထိ လုပ်ဆောင်ပြီးစီးမှု

- [x] ဘုရား ၄၅ ဆူအနက် ၄၄ ဆူအတွက် မြန်မာလို မှတ်စုတိုနှင့် ကိုးကားချက် ထည့်ပြီး။
- [x] Wikimedia Commons ဓာတ်ပုံ ၁၇ ပုံကို ဓာတ်ပုံရှင်၊ လိုင်စင်၊ မူရင်းလင့်ခ်နှင့် တွဲပြထားပြီး။
- [ ] ဖွားစောအုတ်ကျောင်းအတွက် သမိုင်းရင်းမြစ်ရှာရန်။ `history_review` မှတ်ထားသည့် ၇ ခုကို အခြားရင်းမြစ်နှင့် တိုက်စစ်ရန်။
- [ ] ဓာတ်ပုံကျန် ၂၈ ခု ရှာရန်။ ရက်စွဲနှင့် အလှူရှင် မသေချာသော မှတ်စုများကို ဆက်ဖြည့်ရန်။

- [ ] ဘုရား ၄၅ ဆူအတွက် မြန်မာလို သမိုင်းအကျဉ်း၊ တည်ခဲ့သူ၊ ခေတ်၊ ခုနှစ်နဲ့ ထူးခြားချက်ကို ကိုးကားချက်နဲ့ ဖြည့်ရန်။
- [ ] ဓာတ်ပုံတစ်ပုံချင်းစီအတွက် အသုံးပြုခွင့်၊ မူရင်းလင့်ခ်နဲ့ ဓာတ်ပုံရှင်အမည် မှတ်တမ်းတင်ရန်။
- [ ] GPS၊ ဝင်ပေါက်၊ အတွင်းဝင်ခွင့်၊ အတက်အဆင်း ကန့်သတ်ချက်နဲ့ ဖိနပ်ချွတ်ရမည့်နေရာ စစ်ရန်။ `meta.review_queue` ထဲက ၅ ခုကို ပြန်စစ်ရန်။
- [ ] နေထွက်၊ နေဝင်ကြည့်နိုင်တဲ့ အများပြည်သူဝင်ခွင့်ရှိသော နေရာ ၈ ခုအထိ ဦးစွာရှာပြီး ဝင်ခွင့်အတည်ပြုရန်။
- [ ] [YouTube 1](https://youtu.be/OjL4yVAikeY)၊ [YouTube 2](https://youtu.be/v-gE0Vp8vDg)၊ [TikTok 1](https://vt.tiktok.com/ZSGQGHMJc/)၊ [TikTok 2](https://vt.tiktok.com/ZSGQGE1m6/) မှ လက်ဖြင့် မှတ်ထားတဲ့အချက်တွေကို ခရီးသွားရက်၊ ဗီဒီယိုအချိန်နဲ့တကွ ထည့်ရန်။ သီးခြားအတည်ပြုမပြီးမချင်း `verified: false` ထားရန်။
- [ ] E-bike၊ မြင်းလှည်း၊ ကားငှားခနဲ့ နန်းတော်၊ ပြတိုက်၊ ဇုန်ဝင်ကြေးကို နှုန်းထား၊ ယူနစ်၊ သက်ဆိုင်သူ၊ ရက်စွဲနဲ့ ရင်းမြစ်အလိုက် စစ်ပြီး app မှာ ပြရန်။

### Phase 2 — Bagan Sense Hotel မှ အသွားအပြန်လမ်းကြောင်း

- [ ] ဟိုတယ်ဝင်ပေါက်နဲ့ ယာဉ်လာကြိုရာနေရာကို ဧည့်ကြိုကောင်တာမှာ အတည်ပြုရန်။
- [ ] လက်ရှိ မျဉ်းဖြောင့်အကွာအဝေးအစား E-bike သွားခွင့်ရှိတဲ့လမ်းအတိုင်း ဟိုတယ်မှ ဘုရားတစ်ဆူချင်းစီနဲ့ အသွားအပြန်ခရီးစဉ်စုစုပေါင်းကို တွက်ရန်။
- [ ] မနက်နဲ့ ညနေခရီးစဉ် ၂ ခုကို လက်တွေ့စမ်းပြီး မောင်းချိန်၊ ရပ်နားချိန်၊ ဘက်ထရီသုံးစွဲမှုနဲ့ အပြန်အတွက် လိုအပ်တဲ့အား မှတ်ရန်။ ခရီးစဉ် ၆ ခုအထိ တိုးရန်။
- [ ] သဲလမ်း၊ လမ်းကြမ်း၊ ညဘက်မီးမရှိတဲ့လမ်းနဲ့ ပိတ်ထားတဲ့လမ်းတွေကို ဖော်ပြပြီး အစားထိုးလမ်း ထည့်ရန်။
- [x] ခွင့်ပြုချက်တောင်းပြီး GPS တည်နေရာကို မြေပုံပေါ်ပြရန်။ GPS သို့မဟုတ် ဟိုတယ်မှ အနီးဆုံးနေရာများကို မျဉ်းဖြောင့်အကွာအဝေးအလိုက် စီရန်။
- [ ] ကိုယ်တိုင် pin ချခြင်း၊ လမ်းအတိုင်း အကွာအဝေး/ကြာချိန်အလိုက် နေရာနှင့် ခရီးစဉ်များကို စီခြင်း ထည့်ရန်။

### Phase 3 — နေ့အလိုက် ခရီးစဉ်

- [x] ၁ ရက်၊ ၂ ရက်၊ ၃ ရက် မူကြမ်းရွေးနိုင်ပြီး နေ့လယ် ဟိုတယ်ပြန်နားရန် ဖွင့်/ပိတ်နိုင်ရန်။
- [ ] လမ်းအတိုင်းသွားရမည့် ကြာချိန်နှင့် နေ့လယ်ဟိုတယ်ပြန်နားချိန်ကို လက်တွေ့အချိန်ဇယားအဖြစ် စစ်ဆေးဖြည့်ရန်။
- [ ] ၂ ရက်စာ မူကြမ်းမှာ ပထမနေ့ ညောင်ဦးနဲ့ ပုဂံဟောင်း၊ ဒုတိယနေ့ မင်းနန်သူ၊ မြင်းကပါနဲ့ ပုဂံမြို့သစ်ကို စီစဉ်ပြီး လမ်းအခြေအနေအလိုက် ပြန်စစ်ရန်။
- [x] သွားပြီးသားနေရာကို မှတ်ပြီး စက်ထဲသိမ်းရန်။
- [x] နေရာကျော်ခြင်း၊ မနက်/နေ့လယ်နောက်ပိုင်း အပိုင်းတစ်ခုအတွင်း အစဉ်ပြောင်းခြင်းနှင့် ပြင်ထားသည့်ခရီးစဉ်ကို စက်ထဲသိမ်းခြင်း ထည့်ရန်။
- [x] ပိတ်ထားသည့်နေရာအတွက် တူညီသောဒေသရှိ ဘုရားကို အစားထိုးရွေးပြီး စက်ထဲသိမ်းရန်။ ဖွင့်ထားမှု/ဝင်ခွင့်ကို ရောက်မှ စစ်ဆေးရန်။
- [x] ရွေးထားသည့်ရက်အတွင်း နေရာကို မနက်/နေ့လယ်အပိုင်းတစ်ခုမှ အခြားနေ့/အပိုင်းသို့ ရွှေ့ပြီး စက်ထဲသိမ်းရန်။

### Phase 4 — စားသောက်ဆိုင်နဲ့ လိုအပ်သော ဝန်ဆောင်မှုများ

- [ ] ဟိုတယ်နားက မနက်စာဆိုင်၊ ဒေသထွက်အစားအစာ၊ ကော်ဖီဆိုင်နဲ့ ညစာဆိုင် စုစုပေါင်း ၂၀ ခုအထိ ဖြည့်ပြီး လက်ရှိဖွင့်မဖွင့် စစ်ရန်။
- [ ] E-bike အငှားဆိုင် ၅ ခုအထိ ဖြည့်ပြီး ဖုန်း၊ ဟယ်လ်မက်၊ အားသွင်းရန်နေရာ၊ ပြန်အပ်ချိန်နဲ့ ပျက်စီးမှုလျော်ကြေး စစ်ရန်။
- [ ] ဆေးဆိုင်၊ ဆေးရုံ၊ ATM၊ လက်ဆောင်ဆိုင်နဲ့ အရေးပေါ်ဆက်သွယ်ရန် ဖုန်းနံပါတ်များကို စစ်ပြီး ထည့်ရန်။

### Phase 5 — ဖုန်းပေါ် အသုံးပြုရလွယ်ကူစေရန်

- [x] မြန်မာ/အင်္ဂလိပ် နှစ်ဘာသာဖြင့် အမည်ရှာခြင်းနှင့် အမျိုးအစားအားလုံး စစ်ထုတ်ခြင်း ထည့်ရန်။
- [ ] UI ကို မြန်မာ/အင်္ဂလိပ် ဘာသာပြောင်းခြင်း ထည့်ရန်။ လက်ရှိ UI က မြန်မာစာအခြေပြုဖြစ်ပြီး data မှ အင်္ဂလိပ်စာအချို့ ကျန်သေးသည်။
- [x] ဓာတ်ပုံရှိသည့်နေရာအသေးစိတ်ပြခြင်းနှင့် အကြိုက်ဆုံးနေရာများကို စက်ထဲသိမ်းခြင်း။
- [ ] Dark Mode နှင့် ခရီးစရိတ်တွက်စက် ထည့်ရန်။
- [ ] ဖုန်းမျက်နှာပြင်အသေး၊ မြန်မာစာဖတ်ရလွယ်မှု၊ ခလုတ်အရွယ်အစားနဲ့ keyboard အသုံးပြုမှု စမ်းရန်။
  - 2026-12-19 တွင် Chrome ဖုန်းပုံစံ 320၊ 390 နှင့် 412 CSS px အကျယ်တို့၌ touch ဖြင့် စမ်းသပ်ပြီး။ အနီးဆုံးနေရာကို နှိပ်လျှင် ရွေးထားသည့် pin နှင့် အမည် ပေါ်သည်။ ဘုရား၊ ရှုခင်း၊ စားသောက်ဆိုင်၊ ဟိုတယ်နှင့် E-bike filter များ အလုပ်လုပ်ပြီး စာမျက်နှာ အလျားလိုက် မလျှံပါ။ ဖုန်းအစစ်ပေါ်တွင် စာဖတ်ရလွယ်မှု၊ keyboard နှင့် ခလုတ်အသုံးပြုမှု စစ်ရန် ကျန်သည်။

### Phase 6 — Offline အသုံးပြုမှုနဲ့ ဖြန့်ချိခြင်း

- [ ] App ဖိုင်များနဲ့ JSON သိမ်းပြီးကြောင်း စစ်ပြီးမှ Offline Ready ပြရန်။ မြေပုံမပေါ်ချိန်တွင် ခရီးစဉ်နဲ့ နေရာအသေးစိတ် ဖတ်နိုင်ရန်။ App shell/data/JS/CSS cache စစ်ပြီး အခြေခံ offline status ပြနိုင်ပြီ။ 2026-12-18 တွင် desktop Chrome headless profile တစ်ခု၌ production app ဖွင့်ပြီး server ရပ်ကာ profile တူဖြင့် ပြန်ဖွင့်ရာ app shell/status ပြန်ပေါ်သည်။ Android/iPhone airplane-mode စမ်းသပ်မှု မပြီးသေး။
- [ ] Offline သိမ်းခွင့်ရှိတဲ့ မြေပုံနဲ့ လမ်းကြောင်းဒေတာကို ရွေးပြီး အင်တာနက်မရှိချိန် ဟိုတယ်ပြန်လမ်းကြည့်နိုင်ရန်။
- [x] App icon ထည့်ရန်။
- [x] Android Chrome နှင့် iPhone Safari install လမ်းညွှန်တို ထည့်ရန်။
- [ ] Android နဲ့ iPhone မှာ install၊ airplane mode ဖြင့် ပြန်ဖွင့်ခြင်း၊ data အသစ်ပြောင်းခြင်း စမ်းရန်။
  - 2026-12-19 တွင် production app ကို Chrome ဖုန်းပုံစံ (390 CSS px) မှာ စမ်းပြီး။ Keyboard ဖြင့် စာရိုက်၊ Tab နှင့် Enter သုံးပြီး ရှာဖွေရလဒ် ရွေးနိုင်သည်။ စမ်းသပ် GPS တည်နေရာဖြင့် ခွင့်ပြု/ငြင်းပယ်ခြင်း၊ pin ပြခြင်းနှင့် ပိတ်ခြင်း အောင်မြင်သည်။ Network ပိတ်ပြီး reload လုပ်ရာ ဘုရားမှတ်စု၊ ခရီးစဉ်နှင့် ဟိုတယ် GPS ဖတ်နိုင်သည်။ ဖုန်းအစစ်ပေါ် install နှင့် airplane mode စစ်ဆေးမှု ကျန်သည်။
- [ ] Dependency လုံခြုံရေးပြဿနာများ ပြန်စစ်ပြီး ပြင်ရန်။
- [ ] အောက်ပါစစ်ဆေးမှုများ အောင်မြင်ပြီး ဖြန့်ချိခွင့်ရလျှင် Vercel မှာ တင်ရန်။

```sh
npm run data:validate
npm run build
```

## Field-Verification Checklist

### Bagan360MM source check · 2026-12-18

- Site: https://www.bagan360mm.com/ — Flutter web app; public HTML contains only the app shell, not place records.
- The shipped client references `https://api.bagan360mm.com/` endpoints for pagodas, restaurants, e-bike shops, destinations, and hotels.
- Direct read-only requests to `/api/mobile/pagoda/list`, `/api/restaurant/list`, `/api/e-bike/shop/list`, and `/api/mobile/destination/list` each returned HTTP 401 `Token Not Found!`.
- No Bagan360MM place or price records have been imported. Obtain a public share/export, accessible page, or authorized data access before adding records with Bagan360MM attribution.

- [ ] Exact hotel pin and property name
- [ ] Temple entrance/interior access and footwear requirements
- [ ] Whether a viewpoint is public, ground-level, and currently allowed
- [ ] E-bike price, battery range, helmet, damage policy, and return time
- [ ] Horse-cart/car quote, duration, route, and waiting time
- [ ] Restaurant location and same-day operating status
- [ ] Road/sand condition and safe return route after sunset

## Out of Scope for MVP

- External database changes or production integrations
- Automatic scrape of restricted social/video sites
- Treating historical or third-party price reports as current rates
- Claiming access to closed temples or elevated viewpoints
