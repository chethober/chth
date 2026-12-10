import { page } from './base';

// Daily bars like brbot's Screen Time widget: title, two big totals, day bars with
// today highlighted, average dashed line, and a row of summary figures.
// Payload: { t:title, a:labelA, b:labelB, av:avgLabel, empty, c:[counts oldest→today],
//   s: utc day number of c[0], n: total (or sum of c), k:[[label,value],…] up to 6 }

export default page(
  `.hd{display:flex;gap:16px;margin-top:8px}.hd>div{flex:1;min-width:0}.hd .big{font-size:34px}
.cw{position:relative;display:flex;margin-top:12px}
.ch{height:112px;display:flex;align-items:flex-end;gap:4px;border-bottom:1px solid var(--g)}
.gu{position:relative;padding-inline-start:5px;font-size:10px;line-height:12px;color:var(--h)}.gu b{position:absolute;inset-inline-start:5px;font-weight:400;white-space:nowrap}.gu .ag{color:var(--um);font-weight:600}
.sz{display:block;height:0;overflow:hidden;visibility:hidden;font-weight:600;white-space:nowrap}
.gl,.av{position:absolute;inset-inline:0;border-top:1px solid var(--g)}.av{border-top:1px dashed var(--um);z-index:1}
.b{flex:1;min-width:0;height:100%;display:flex;align-items:flex-end}.b i{display:block;width:100%;border-radius:3px 3px 1px 1px;background:var(--a);opacity:.38;transform-origin:bottom}.b.td i{opacity:1}
.dl{display:flex;gap:4px;margin-top:3px}.dl span{flex:1;min-width:0;text-align:center;font-size:10px;color:var(--h)}.dl .td{color:var(--a);font-weight:700}
.em{position:absolute;top:0;inset-inline:0;height:112px;display:flex;align-items:center;justify-content:center;text-align:center;font-size:13px;color:var(--h)}.em span{background:var(--s);padding:2px 6px}
.ft{display:flex;gap:8px;margin-top:10px;padding-top:8px}.ft>div{flex:1;min-width:0}.ft b{display:block;font-size:17px;line-height:22px}.ft .h{line-height:16px}
.in .b i{animation:gr .4s var(--e) backwards}@keyframes gr{from{transform:scaleY(0)}}
@media(prefers-reduced-motion:reduce){.in .b i{animation:none}}`,
  '<div id=a></div>',
  `var R=go(function(){var d=D,c=d.c||[],k=c.length,mx=Math.max.apply(0,c.concat(0)),top=nm(mx),av=k?sum(c)/k:0,y=function(v){return Math.round(112*(1-v/top))},ya=y(av),yl=ya<13?ya+2:ya-13,bars='',dl='',gu='',ln='',week=sum(c.slice(-7));
c.forEach(function(v,i){var t=i==k-1?' td':'';bars+='<div class="b'+t+'"><i style="height:'+(100*v/top).toFixed(1)+'%;animation-delay:'+i*14+'ms"></i></div>';dl+='<span class="n'+t+'">'+I(new Date((d.s+i)*864e5).getUTCDate())+'</span>'});
[top,top/2].forEach(function(v){var t=y(v);ln+='<div class=gl style="top:'+t+'px"></div>';if(!mx||Math.abs(yl-t-2)>=12)gu+='<b class=n style="top:'+(t+2)+'px">'+I(v)+'</b>'});
if(mx){ln+='<div class=av style="top:'+ya+'px"></div>';gu+='<b class=ag style="top:'+yl+'px">'+E(d.av||'avg')+'</b>'}
var keys=d.k||[],ft='';
for(var i=0;i<keys.length;i+=3){ft+='<div class="ft'+(i?'':' ln')+'">';for(var j=i;j<Math.min(i+3,keys.length);j++)ft+='<div class=sg style="animation-delay:'+(120+j*40)+'ms"><div class="h e">'+E(keys[j][0])+'</div><b class="n e">'+E(keys[j][1])+'</b></div>';ft+='</div>'}
$('a').innerHTML='<div class=r><span class="f t1 e">'+E(d.t)+'</span></div>'+
'<div class=hd><div class=sg><div class="h e">'+E(d.a)+'</div><div class=big>'+I(week)+'</div></div><div class=sg style="animation-delay:40ms"><div class="h e">'+E(d.b)+'</div><div class=big>'+I(d.n!=null?d.n:sum(c))+'</div></div></div>'+
'<div class=cw><div class=f><div class=ch>'+bars+'</div><div class=dl>'+dl+'</div></div><div class=gu><span class=sz>'+E(d.av||'avg')+'</span><span class="sz n">'+I(top)+'</span>'+gu+'</div>'+ln+(mx?'':'<div class=em><span>'+E(d.empty||'No data yet')+'</span></div>')+'</div>'+ft});
boot(R)`,
);
