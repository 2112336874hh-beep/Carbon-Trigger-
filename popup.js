// v3 Debug build with verbose logs + mock button
const form = document.getElementById('configForm');
const apiKeyInput = document.getElementById('apiKey');
const presetSelect = document.getElementById('preset');
const zoneInput = document.getElementById('zone');
const fetchBtn = document.getElementById('fetchBtn');
const testBtn = document.getElementById('testBtn');
const resetBtn = document.getElementById('resetBtn');

const loading = document.getElementById('loading');
const errors = document.getElementById('errors');
const results = document.getElementById('results');
const myzone = document.getElementById('myzone');
const usage = document.getElementById('usage');
const fossilfuel = document.getElementById('fossilfuel');
const recentSection = document.getElementById('recent');
const recentList = document.getElementById('recentList');

function setLoading(v){ loading.classList.toggle('hidden', !v); document.title = v ? 'Loading...' : 'Ready'; }
function setError(msg){
  if(!msg){ errors.classList.add('hidden'); errors.textContent=''; }
  else { errors.classList.remove('hidden'); errors.textContent = msg; }
  console.log('[UI] error =', msg);
}
function setResults(v){ results.classList.toggle('hidden', !v); }
function setRecent(v){ recentSection.classList.toggle('hidden', !v); }

function pushRecent(item){
  return chrome.storage.local.get(['recent']).then(({recent})=>{
    const arr = Array.isArray(recent) ? recent : [];
    arr.unshift(item);
    const trimmed = arr.slice(0,3);
    return chrome.storage.local.set({ recent: trimmed }).then(()=> trimmed);
  });
}
function renderRecent(items){
  recentList.innerHTML='';
  items.forEach(it=>{
    const li = document.createElement('li');
    const date = new Date(it.ts).toLocaleString();
    li.textContent = `${date} — ${it.zone}: ${Math.round(it.co2)}g, fossil ${it.fossil.toFixed(1)}%`;
    recentList.appendChild(li);
  });
  setRecent(items.length>0);
}

async function calculateColor(value){
  const co2Scale = [0,150,600,750,800];
  const colors = ['#2AA364','#F5EB4D','#9E4229','#381D02','#381D02'];
  const closestNum = [...co2Scale].sort((a,b)=>Math.abs(a-value)-Math.abs(b-value))[0];
  const scaleIndex = co2Scale.findIndex(n=>n>closestNum);
  const closestColor = colors[scaleIndex];
  console.log('[calcColor]', value, '=>', closestColor);
  chrome.runtime.sendMessage({ action:'updateIcon', value:{ color: closestColor }});
}

function resolveZone(){
  const p = (presetSelect.value||'').trim();
  const c = (zoneInput.value||'').trim().toUpperCase();
  const z = p || c || 'KR'; // default to KR
  console.log('[resolveZone]', {p, c, z});
  return z;
}

async function fetchV3(apiKey, zone){
  const url = new URL('https://api.electricitymaps.com/v3/carbon-intensity/latest');
  url.searchParams.set('zone', zone);
  console.log('[fetchV3]', url.toString());
  const res = await fetch(url.toString(), { headers: { 'auth-token': apiKey }});
  console.log('[fetchV3] status', res.status);
  if(!res.ok) throw new Error('API error: '+res.status+' '+res.statusText);
  const json = await res.json();
  console.log('[fetchV3] json', json);
  const ci = Number(json?.carbonIntensity ?? json?.data?.carbonIntensity);
  const ff = Number(json?.fossilFuelPercentage ?? json?.data?.fossilFuelPercentage);
  if(Number.isNaN(ci)) throw new Error('No carbonIntensity in response');
  return { co2: ci, fossil: Number.isNaN(ff) ? 0 : ff };
}

async function displayLatest(apiKey, zone){
  setError(null); setLoading(true); setResults(false);
  try{
    const { co2, fossil } = await fetchV3(apiKey, zone);
    myzone.textContent = zone;
    usage.textContent = `${Math.round(co2)} gCO₂e/kWh`;
    fossilfuel.textContent = isFinite(fossil) ? `${fossil.toFixed(2)}% fossil` : '—';
    await calculateColor(co2);
    const recent = await pushRecent({ zone, co2, fossil, ts: Date.now() });
    renderRecent(recent);
    setLoading(false); setResults(true);
  }catch(err){
    console.error('[displayLatest] error', err);
    setLoading(false); setResults(false);
    setError(err.message || 'Failed to fetch.');
    chrome.runtime.sendMessage({ action:'updateIcon', value:{ color:'gray' }});
  }
}

async function init(){
  chrome.runtime.sendMessage({ action:'updateIcon', value:{ color:'green' }});
  const { apiKey, zone, recent } = await chrome.storage.local.get(['apiKey','zone','recent']);
  if(apiKey) apiKeyInput.value = apiKey;
  if(zone) zoneInput.value = zone;
  if(Array.isArray(recent)) renderRecent(recent);
  console.log('[init] storage', { apiKey: !!apiKey, zone });
}

form.addEventListener('submit', async (e)=>{
  e.preventDefault();
  const apiKey = apiKeyInput.value.trim();
  const zone = resolveZone();
  if(!apiKey){ setError('Please paste your auth-token first.'); return; }
  await chrome.storage.local.set({ apiKey, zone });
  displayLatest(apiKey, zone);
});

fetchBtn.addEventListener('click', async ()=>{
  const { apiKey } = await chrome.storage.local.get(['apiKey']);
  const zone = resolveZone();
  if(!apiKey){ setError('Please paste your auth-token first.'); return; }
  await chrome.storage.local.set({ zone });
  displayLatest(apiKey, zone);
});

testBtn.addEventListener('click', async ()=>{
  // mock data flow without API call
  const zone = resolveZone();
  const co2 = 420; const fossil = 33.3;
  myzone.textContent = zone;
  usage.textContent = `${Math.round(co2)} gCO₂e/kWh (mock)`;
  fossilfuel.textContent = `${fossil.toFixed(2)}% fossil (mock)`;
  await calculateColor(co2);
  const recent = await pushRecent({ zone, co2, fossil, ts: Date.now() });
  renderRecent(recent);
  setError('Mock data shown (no network).'); setTimeout(()=> setError(null), 1500);
  setResults(true);
});

resetBtn.addEventListener('click', async ()=>{
  await chrome.storage.local.remove(['apiKey','zone','recent']);
  apiKeyInput.value=''; zoneInput.value=''; presetSelect.value='';
  setError(null); setResults(false); setRecent(false);
  chrome.runtime.sendMessage({ action:'updateIcon', value:{ color:'green' }});
  console.log('[reset] done');
});

init();
