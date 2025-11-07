// background.js — OffscreenCanvas icon with logs
chrome.runtime.onMessage.addListener((msg)=>{
  if(msg && msg.action==='updateIcon'){
    const color = (msg.value && msg.value.color) || 'green';
    const sizes = [16,32,48,128];
    const dict = {};
    for(const s of sizes){ dict[s] = drawIcon(color, s); }
    chrome.action.setIcon({ imageData: dict });
    console.log('[bg] setIcon color', color);
  }
});
function drawIcon(color, size){
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,size,size);
  ctx.beginPath();
  ctx.fillStyle = color;
  ctx.arc(size/2, size/2, size/2, 0, 2*Math.PI);
  ctx.fill();
  return ctx.getImageData(0,0,size,size);
}
