// Run with headless Chrome debugging on port 9222 and the local app on port 3000.
const targets = await (await fetch('http://[::1]:9222/json/list')).json();
const page = targets.find(target => target.type === 'page');
if (!page) throw new Error('Chrome page not found');
const socket = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let nextId = 0;
const pending = new Map();
const errors = [];
socket.onmessage = event => {
  const message = JSON.parse(event.data);
  if (!message.id) {
    if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
    return;
  }
  const handler = pending.get(message.id);
  if (handler) { pending.delete(message.id); handler(message); }
};
function call(method, params = {}) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    pending.set(id, message => message.error ? reject(new Error(message.error.message)) : resolve(message.result));
    socket.send(JSON.stringify({id, method, params}));
  });
}
async function evaluate(expression) {
  const result = await call('Runtime.evaluate', {expression, returnByValue:true});
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}
await call('Page.enable');
await call('Runtime.enable');
await call('Page.navigate', {url:'http://127.0.0.1:3000/'});
for (let i=0; i<30; i++) {
  if (await evaluate("document.querySelectorAll('.nearby-list button').length === 6 && !!document.querySelector('.leaflet-map-pane')")) break;
  await new Promise(resolve => setTimeout(resolve, 300));
}
console.log('page', await evaluate("({url:location.href,map:!!document.querySelector('.leaflet-map-pane'),loading:document.querySelector('.map-loading')?.textContent,buttons:document.querySelectorAll('.nearby-list button').length,scripts:document.querySelectorAll('script[src]').length})"), errors);
const before = await evaluate("Array.from(document.querySelectorAll('.leaflet-zoom-animated')).map(element=>element.style.transform).join('|')");
const chosen = await evaluate("document.querySelectorAll('.nearby-list button')[5]?.querySelector('span')?.textContent || ''");
await evaluate("document.querySelectorAll('.nearby-list button')[5]?.click()");
await new Promise(resolve => setTimeout(resolve, 1000));
const after = await evaluate("Array.from(document.querySelectorAll('.leaflet-zoom-animated')).map(element=>element.style.transform).join('|')");
const tooltip = await evaluate("Array.from(document.querySelectorAll('.leaflet-tooltip-pane .leaflet-tooltip')).map(element=>element.textContent).join('|')");
const details = await evaluate("document.querySelector('.drawer h2')?.textContent || ''");
await evaluate("Array.from(document.querySelectorAll('.map-filter button')).find(button => button.textContent.includes('စားသောက်ဆိုင်'))?.click()");
await new Promise(resolve => setTimeout(resolve, 800));
const restaurantMarkers = await evaluate("document.querySelectorAll('.leaflet-overlay-pane .leaflet-interactive').length");
console.log(JSON.stringify({chosen,before,after,tooltip,details,restaurantMarkers},null,2));
socket.close();
if (!chosen || before === after || !tooltip.includes(chosen) || details !== chosen || restaurantMarkers < 2) process.exitCode = 1;
