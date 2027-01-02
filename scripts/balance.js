// Who wins with each job.  node scripts/balance.js [games] [jobs]
const E=require('../engine.js'),R=require('../race.js'),N=+process.argv[2]||150,J=(process.argv[3]||Object.keys(E.JOBS).join()).split(','),only=process.argv[4]&&process.argv[4].split(',');
for(const kv of (process.env.T||'').split(',').filter(Boolean)){const [k,v]=kv.split('=');const p=k.split('.');let o=p[0]==='R'?(p.shift(),E.RULES):p[0]==='S'?(p.shift(),E.SHOP):p[0]==='J'?(p.shift(),E.JOBS):E.TUNE;while(p.length>1)o=o[p.shift()];o[p[0]]=+v}
const mk=s=>{let x=s|0;return()=>((x=(Math.imul(x,1103515245)+12345)&0x7fffffff)/0x7fffffff)};
const team=g=>{const size=E.fundSize(g),lv=size>6e8?3:size>1.5e8?2:size>4e7?1:0;for(const k in g.fund.team){while(g.fund.team[k]<lv)if(!E.hire(g,k,1))break;while(g.fund.team[k]>lv)if(!E.hire(g,k,-1))break}if(g.cash>3*g.costs)E.moveMoney(g,g.cash-3*g.costs)};
const spread=g=>{E.clearAll(g);E.setWeight(g,E.INDEX,1)};
const P={
 button:(g)=>{if(E.canOpen(g))E.openFund(g);if(g.fund)team(g);E.followCalls(g)||spread(g);E.endTurn(g)},
 digbutton:(g)=>{if(E.canOpen(g))E.openFund(g);if(g.fund)team(g);for(const n of Object.keys(g.calls))E.dig(g,n);E.followCalls(g)||spread(g);E.endTurn(g)},
 byhand:(g,r)=>{if(E.canOpen(g))E.openFund(g);if(g.fund)team(g);E.clearAll(g);const up=Object.keys(g.calls).filter(n=>g.calls[n].up).slice(0,4);if(!up.length)spread(g);else if(g.fund)up.forEach(n=>E.setWeight(g,n,Math.min(.4,1/up.length)));else{const c=g.cash;up.forEach(n=>E.trade(g,n,c/up.length))}E.endTurn(g)},
 think:(g,r)=>R.step(g,r),
};
const med=a=>a.length?a.sort((x,y)=>x-y)[a.length>>1]:'-';
for(const [k,f] of Object.entries(P)){if(only&&!only.includes(k))continue;const out=[];let sum=0;for(const j of J){let w=0,b=0;const ag=[],op=[];for(let s=1;s<=N;s++){const r=mk(s*77+3),g=E.newGame(s*7919+13,j);while(!g.over)f(g,r);if(g.over==='billion'){w++;ag.push(E.age(g))}if(g.over==='broke')b++;if(g.fund)op.push(g.fund.opened)}w=100*w/N;sum+=w;out.push(`${j.slice(0,6)} ${w.toFixed(0)}${b/N>.02?` (broke ${(100*b/N).toFixed(0)})`:''}`)}console.log(k.padEnd(10),(sum/J.length).toFixed(0).padStart(3)+'% ',out.join('  '))}
