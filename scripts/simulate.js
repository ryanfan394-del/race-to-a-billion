// Plays thousands of games with different players to see who wins and how fast.  node scripts/simulate.js [games]
const E=require('../engine.js'),N=+process.argv[2]||300,J=Object.keys(E.JOBS);
const nz=sd=>sd*(Math.random()+Math.random()+Math.random()-1.5)*2;
const sc={
 random:()=>nz(1),
 cheap:(g,c)=>-Math.log(E.pe(c)),
 news:(g,c)=>({Buying:1,Selling:-1,Quiet:0})[c.insiders]+nz(.6),
 calls:(g,c)=>g.calls[c.name]?(g.calls[c.name].up?1:-1)+nz(.2):nz(.2),
 // someone who weighs everything on the page, roughly
 good:(g,c)=>{const s=g.sectors[c.ind],call=g.calls[c.name];return .045*(Math.log((8+1.2*Math.max(-2,c.expect))/E.pe(c))+E.normal(g,c))+.35*c.beat+.012*({Buying:1,Selling:-1,Quiet:0})[c.insiders]+.02*({Short:1,Balanced:0,'Too much coming':-1})[s.supply]-(E.cover(g,c)<2.2?.04:0)+(call?(call.up?.05:-.05):0)},
};
sc.casual=(g,c)=>sc.good(g,c)+nz(.07);
const rank=(g,k)=>g.companies.map(c=>[sc[k](g,c),c.name]).sort((a,b)=>b[0]-a[0]);
const q=(a,p)=>a.length?a[Math.min(a.length-1,Math.floor(a.length*p))]:NaN,k=x=>x>=1e9?(x/1e9).toFixed(1)+'B':x>=1e6?(x/1e6).toFixed(1)+'M':Math.round(x/1e3)+'k';
function focus(g){const f=E.choices(g).map(x=>x[0]);if(!f.length)return;const w={bank:g.fund?'loans':'safe',doctor:g.fund?'trials':'hospital',sales:g.fund?'raise':(g.turn%2?'sell':'meet'),agent:g.fund?'scout':'show',owner:g.econ>.2?'fair':'low',teacher:g.turn%3?'classes':'mentor',economist:'economy'}[g.job];if(f.includes(w))E.setFocus(g,w)}
function pay(g,how){focus(g);if(g.shop)while(g.shop.n<5&&g.cash+E.stockValue(g)>E.shopCost(g)*1.6&&g.turn<24){if(g.cash<E.shopCost(g))E.clearAll(g);if(!E.openShop(g))break}
 E.clearAll(g);const r=rank(g,how),c=g.cash;r.slice(0,4).forEach(([,n])=>E.trade(g,n,c/4))}
function fund(g,how,L,S,e){focus(g);E.clearAll(g);const f=E.forecast(g);const r=rank(g,how);let m=1;if(f&&f.economy.say==='bad')m=.4;r.slice(0,L).forEach(([,n])=>E.setWeight(g,n,e*m));r.slice(-S||99).forEach(([,n])=>S&&E.setWeight(g,n,-e*.6));
 const size=E.fundSize(g);if(how!=='random'&&how!=='cheap'){const lv=size>6e8?3:size>1.5e8?2:size>4e7?1:0;for(const t of['research','traders','relations'])while(g.fund.team[t]<(t==='research'?Math.min(3,lv+ (size>2e7?1:0)):lv))E.hire(g,t,1);for(const t of['research','traders','relations'])while(g.fund.team[t]>(t==='research'?Math.min(3,lv+(size>2e7?1:0)):lv))E.hire(g,t,-1)}
 if(g.cash>3*g.costs)E.moveMoney(g,g.cash-3*g.costs)}
const D=[];function race(jobs,how,L=4,S=3,e=.3){const o=[],w=[],v=[];let b=0,nv=0;for(let s=1;s<=N;s++){const g=E.newGame(s*7919+13,jobs[s%jobs.length]);while(!g.over&&!E.canOpen(g)){pay(g,how);E.endTurn(g)}if(g.over){g.over==='broke'?b++:nv++;continue}o.push(g.turn);E.openFund(g);while(!g.over){fund(g,how,L,S,e);E.endTurn(g);if(g.turn===36)v.push(E.netWorth(g))}if(g.over==='broke'){b++;D.push([g.turn-g.fund.opened,Math.round(g.costs/1e3),Math.round(g.pay/1e3),g.fund.outside>0,Math.round(g.cash/1e3),g.recap.fund?Math.round(g.recap.fund.pay/1e3):0])}if(g.over==='billion')w.push(E.age(g))}
 [o,w,v].forEach(a=>a.sort((x,y)=>x-y));return `open ${[.1,.5,.9].map(p=>q(o,p)).join('/')}`.padEnd(18)+`broke ${(100*b/N).toFixed(0)}% never ${(100*nv/N).toFixed(0)}% BILLION ${Math.round(100*w.length/N)}%`.padEnd(38)+`age ${[.1,.5,.9].map(p=>q(w,p)).join('/')}`.padEnd(22)+`at 40: ${[.1,.5,.9].map(p=>k(q(v,p))).join(' / ')}`}
if(!process.argv[3])for(const j of J)console.log(E.JOBS[j].name.padEnd(19),race([j],'casual'));
for(const h of Object.keys(sc))console.log(('all, '+h).padEnd(19),race(J,h));
console.log('no bets, fees only '.padEnd(19),race(J,'good',0,0));console.log('good, long only'.padEnd(19),race(J,'good',4,0,.25));console.log('good, max borrow'.padEnd(19),race(J,'good',5,0,.4));

console.log(D.slice(0,25).map(x=>x.join(' ')).join('\n'))
