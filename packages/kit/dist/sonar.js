// Generated from the CHTH kit (chth.hub/kit) by `npm run sync`. Do not edit here: edit the kit and sync.
// The dot field behind the sign-in card: a plain-JavaScript port of chth.shop's SonarGrid. A canvas
// of dots; a ping travels across it every few seconds, and a click or tap starts one. Colour
// follows the canvas's CSS `color`, so light and dark need nothing here. With
// prefers-reduced-motion it draws one still frame. Markup: <main data-sonar><canvas></canvas>...
// The loginPageHtml() page inlines this string (SONAR_JS) in a <script>.

export const SONAR_JS = `(function(){
var host=document.querySelector('[data-sonar]');if(!host)return;
var canvas=host.querySelector('canvas'),ctx=canvas.getContext('2d');
var o={spacing:26,dotRadius:1.4,baseOpacity:.15,pingEvery:7,speed:240,ringWidth:80,amplitude:2.2,maxRings:6,pingArea:[.15,.2,.85,.8]};
var rm=matchMedia('(prefers-reduced-motion: reduce)'),rings=[],w=0,h=0,raf=0,timer=0,color='',nextPing=performance.now()+o.pingEvery*1000,TAU=Math.PI*2,seeded=false;
function readColor(){color=getComputedStyle(canvas).color}
function add(x,y,b){readColor();rings.push({x:x,y:y,born:b});while(rings.length>o.maxRings)rings.shift()}
function draw(now){
  var life=(Math.hypot(w,h)+o.ringWidth)/o.speed;
  rings=rings.filter(function(r){return(now-r.born)/1000<life});
  var live=rings.map(function(r){var a=(now-r.born)/1000,rad=a*o.speed;return{x:r.x,y:r.y,radius:rad,reach:rad+o.ringWidth,fade:1-a/life}});
  ctx.clearRect(0,0,w,h);ctx.fillStyle=color;
  var cols=Math.ceil(w/o.spacing)+1,rows=Math.ceil(h/o.spacing)+1,ox=(w-(cols-1)*o.spacing)/2,oy=(h-(rows-1)*o.spacing)/2,hot=[];
  ctx.globalAlpha=o.baseOpacity;ctx.beginPath();
  for(var i=0;i<cols;i++){var cx=ox+i*o.spacing;for(var j=0;j<rows;j++){var cy=oy+j*o.spacing,e=0;
    for(var k=0;k<live.length;k++){var r=live[k];if(Math.abs(cx-r.x)>r.reach||Math.abs(cy-r.y)>r.reach)continue;
      var d=Math.abs(Math.hypot(cx-r.x,cy-r.y)-r.radius);if(d>=o.ringWidth)continue;var t=1-d/o.ringWidth,s=t*t*(3-2*t)*r.fade;if(s>e)e=s}
    if(e<.01){ctx.moveTo(cx+o.dotRadius,cy);ctx.arc(cx,cy,o.dotRadius,0,TAU)}else hot.push(cx,cy,e)}}
  ctx.fill();
  for(var m=0;m<hot.length;m+=3){ctx.globalAlpha=o.baseOpacity+(1-o.baseOpacity)*hot[m+2];ctx.beginPath();ctx.arc(hot[m],hot[m+1],o.dotRadius*(1+o.amplitude*hot[m+2]),0,TAU);ctx.fill()}
  ctx.globalAlpha=1}
function resize(){var b=host.getBoundingClientRect();w=Math.max(1,Math.round(b.width));h=Math.max(1,Math.round(b.height));var dpr=Math.min(devicePixelRatio||1,2);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);
  if(!seeded){seeded=true;var a=o.pingArea;if(!rm.matches)add(w*(a[0]+(a[2]-a[0])*.68),h*(a[1]+(a[3]-a[1])*.34),performance.now()-500)}
  draw(performance.now())}
function tick(now){raf=0;if(document.hidden)return;if(rm.matches){rings=[];draw(now);return}
  if(now>=nextPing){var a=o.pingArea;add(w*(a[0]+Math.random()*(a[2]-a[0])),h*(a[1]+Math.random()*(a[3]-a[1])),now);nextPing=now+o.pingEvery*1000}
  draw(now);if(rings.length)raf=requestAnimationFrame(tick);else timer=setTimeout(function(){tick(performance.now())},Math.max(16,nextPing-now))}
function wake(){if(!raf){clearTimeout(timer);raf=requestAnimationFrame(tick)}}
host.addEventListener('pointerdown',function(e){if(rm.matches)return;var b=host.getBoundingClientRect();add(e.clientX-b.left,e.clientY-b.top,performance.now());wake()});
new ResizeObserver(resize).observe(host);
new MutationObserver(function(){readColor();wake()}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
document.addEventListener('visibilitychange',function(){if(!document.hidden)wake()});
readColor();resize();wake()})();`;
