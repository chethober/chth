import { page } from './base';

// One row per bot: icon+name, sparkline, headline count, hint (last seen / errors).
// Payload: { t:title, u:unix updated, r:[[id,ico,name,count,hint,spark base36×1],…] }

export default page(
  `.c{padding:6px 0}.y{width:110px;flex:none}.y b{display:block;font-size:15px}.k{width:72px;flex:none;position:relative;height:28px}.k svg{height:28px}.k .dt{width:6px;height:6px;margin:-3px 0 0 -3px}.v{text-align:right;flex:none;min-width:64px}`,
  '<div id=a></div>',
  `function T(t){var d=new Date(t*1e3);return('0'+d.getHours()).slice(-2)+':'+('0'+d.getMinutes()).slice(-2)}
var R=go(function(){var d=D,h='<div class=r style="padding-bottom:6px"><span class="f t1 e">'+E(d.t)+'</span><span class=h>Updated '+T(d.u)+'</span></div>';
(d.r||[]).forEach(function(c,i){var a=c[5]?V(c[5],1):[],col='var(--a)';
h+='<div class=ln><div class="c r sg" style="animation-delay:'+i*40+'ms"><div class="y e"><b class=e>'+E(c[1]+' '+c[2])+'</b><span class="h e" style="display:block">'+E(c[4]||'')+'</span></div><span class=f></span>'+(a.length>1?'<div class=k><svg class=rv style="animation-delay:'+(i*40+80)+'ms" viewBox="0 0 72 28" preserveAspectRatio=none><polyline points="'+Q(a,72,28,3)+'" fill=none stroke="'+col+'" stroke-width=1.5 vector-effect=non-scaling-stroke stroke-linejoin=round /></svg><div class=dt style="left:100%;top:'+(3+22*(1-a[a.length-1])).toFixed(1)+'px;background:'+col+'"></div></div>':'')+'<span class=f></span><div class="v n"><div style="font-weight:700;font-size:18px">'+I(c[3])+'</div></div></div></div>'});
if(!(d.r&&d.r.length))h+='<p class=h style="padding-top:12px">No bots reporting yet.</p>';
$('a').innerHTML=h});
boot(R)`,
);
