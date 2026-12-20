import {cargoKinds,canSupply} from './engine/world.mjs';
import {COLORS} from './art.mjs?v=377c95c8';
import {bothNames,english,englishName,fold,language,msg,nameOf,numberLocale,quantity} from './locale.mjs';
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));

export function buildCatalog(world,profiles,goods){
 return [...world.families.values()].map(stars=>{
  const members=stars.map(star=>{
   const children=new Map(),items=[];
   for(const body of world.system(star.id).bodies){
    if(body.kind==='star')continue;
    const port=world.portMap.get(body.id);
    const terms=port?[profiles[port.profile].label,...port.outputs.map(k=>goods[k])]:[];
    const detail={ru:terms.join(' · '),en:terms.map(english).join(' · ')};
    const item={body,port,detail,text:fold([bothNames(body.name),body.rawName,detail.ru,detail.en].join(' '))};
    items.push(item);
    if(!children.has(body.parent))children.set(body.parent,[]);
    children.get(body.parent).push(item);
   }
   return {star,items,children};
  });
  const dots=members.flatMap(m=>m.items).filter(i=>i.port&&i.body.kind!=='station');
  return {members,dots,name:stars.map(s=>s.name).join(' / '),text:fold(stars.map(s=>[bothNames(s.name),s.alias,s.id].join(' ')).join(' '))};
 });
}

export function destinationOrders(requests){
 const orders=new Map();
 for(const q of requests){
  if(q.state==='done'||q.qty<=(q.delivered||0))continue;
  if(!orders.has(q.port))orders.set(q.port,[]);
  orders.get(q.port).push(q);
 }
 return orders;
}

export function orderLabel(q,goods){
 const name=q.evacuation?msg('Эвакуация личного состава'):msg(goods[q.kind]);
 const remaining=Math.max(0,q.qty-(q.delivered||0));
 return name+' · '+quantity(remaining,'units');
}

function cargoManifest(ship){
 const manifest=[ship?.bulk,ship?.job?.cargo,ship?.interruptedRoute?.cargo].filter(c=>c?.qty>0);
 for(const [kind,qty] of Object.entries(ship?.hold||{}))if(qty>0)manifest.push({kind,qty});
 return manifest;
}

export function pickupPorts(ship,sim){
 const ports=new Map();
 if(!ship||cargoManifest(ship).length||sim.loadSpace(ship,null)<1)return ports;
 const kinds=cargoKinds(ship.cls);
 for(const port of sim.w.ports){
  if(port.id===ship.port&&ship.phase==='idle')continue;
  const stock=sim.s.ports[port.id].stock;
  const available=kinds.filter(k=>canSupply(port,k)&&stock[k]>=1);
  if(available.length)ports.set(port.id,new Set(available));
 }
 return ports;
}

export function cargoRequests(ship,requests){
 const ports=new Map(),manifest=cargoManifest(ship);
 if(!manifest.length)return ports;
 for(const q of requests){
  if(q.evacuation||!manifest.some(c=>c.kind===q.kind&&(q.state==='open'||q.state==='reserved'&&c.request===q.id)))continue;
  if(!ports.has(q.port))ports.set(q.port,new Set());
  ports.get(q.port).add(q.kind);
 }
 return ports;
}

export function stopCargo(ship,route,orders){
 const hold={...ship?.hold};
 if(ship?.bulk)hold[ship.bulk.kind]=(hold[ship.bulk.kind]||0)+ship.bulk.qty;
 for(const port of new Set(route)){
  for(const q of orders.get(port)||[]){
   if(q.state!=='open'||q.evacuation||!hold[q.kind])continue;
   hold[q.kind]-=q.qty-(q.delivered||0);
   if(hold[q.kind]<=0)delete hold[q.kind];
  }
 }
 return hold;
}

export function rankSystems(entries,origin,requestedPorts,distances){
 const rows=entries.map(group=>{
  const d=Math.min(...group.members.map(m=>distance(m.star.p,origin)));
  let closest=null,nearest=Infinity;
  if(requestedPorts?.size)for(const member of group.members){
   for(const item of member.items){
    if(!requestedPorts.has(item.body.id))continue;
    const range=distances?.get(item.body.id)??distance(member.star.p,origin);
    if(range<nearest){nearest=range;closest={item,star:member.star};}
   }
  }
  return {group,d:closest?nearest:d,requested:Boolean(closest),closest};
 });
 return rows.sort((a,b)=>Number(b.requested)-Number(a.requested)||a.d-b.d||a.group.name.localeCompare(b.group.name));
}

// Update labels in place so expanded systems, moons and pagination survive a language switch.
const updates=new WeakMap(),bodies=new WeakMap();
function label(node,render){
 updates.set(node,render);
 render(node);
}
export function refreshCatalog(root){
 for(const node of root.querySelectorAll('*'))updates.get(node)?.(node);
}
export function findCatalogBody(root,query){
 const term=fold(query);
 for(const button of root.querySelectorAll('button[data-body-name]')){
  const body=bodies.get(button);
  if([body.name,englishName(body.name),body.rawName].some(value=>fold(value)===term))return button;
 }
}

export function showCatalog(root,entries,origin,{query='',profile='',portsOnly=false,onBody,onStar,requestedPorts,pickups,distances,goods,orders}){
 const term=fold(query);
 const matches=item=>(!profile||item.port?.profile===profile);
 const visibleGroups=entries.filter(group=>group.members.some(m=>m.items.some(i=>matches(i)&&(group.text.includes(term)||i.text.includes(term))))||!profile&&group.text.includes(term));
 const loading=Boolean(pickups?.size);
 const rows=rankSystems(visibleGroups,origin,loading?pickups:requestedPorts,distances);
 const nearest=!term&&rows[0]?.closest;
 const ranges=new Map();
 function branchRange(m,item){
  if(!ranges.has(item)){
   const range=distances?.get(item.body.id)??Infinity;
   const children=m.children.get(item.body.id)||[];
   ranges.set(item,Math.min(range,...children.map(child=>branchRange(m,child))));
  }
  return ranges.get(item);
 }
 function ordered(m,items){
  return distances?.size?[...items].sort((a,b)=>branchRange(m,a)-branchRange(m,b)):items;
 }
 root.replaceChildren();
 function el(tag,parent,text,cls){
  const e=document.createElement(tag);
  if(typeof text==='function')label(e,n=>{n.textContent=text();});
  else if(text)e.textContent=text;
  if(cls)e.className=cls;
  parent.append(e);return e;
 }
 function member(parent,m,all){
  const visible=item=>matches(item)&&(all||item.text.includes(term));
  function branch(item,host){
   const children=m.children.get(item.body.id)||[];
   const contains=i=>visible(i)||(m.children.get(i.body.id)||[]).some(contains);
   if(!contains(item))return;
   const row=el('div',host,'','catalogBody');
   const nested=children.some(contains),line=el('div',row,'','catalogLine');
   let sub;
   if(nested){
    const toggle=el('button',line,'▸','branchToggle');toggle.type='button';
    label(toggle,n=>n.setAttribute('aria-label',msg('Спутники')+' · '+nameOf(item.body.name)));
    toggle.onclick=()=>{sub.hidden=!sub.hidden;toggle.textContent=sub.hidden?'▸':'▾';toggle.setAttribute('aria-expanded',String(!sub.hidden));};
    sub=el('div',row,'','catalogChildren');sub.hidden=!term&&!children.some(c=>Number.isFinite(branchRange(m,c)));toggle.textContent=sub.hidden?'▸':'▾';toggle.setAttribute('aria-expanded',String(!sub.hidden));ordered(m,children).forEach(c=>branch(c,sub));
   }
   const selectable=(!portsOnly||item.port)&&matches(item);
   const name=el(selectable?'button':'span',line,'','catalogName');
   bodies.set(name,item.body);
   label(name,n=>{n.textContent=n.dataset.bodyName=nameOf(item.body.name);});
   if(selectable)name.onclick=()=>onBody(item.body,m.star);
   const demand=requestedPorts?.get(item.body.id);
   if(demand||pickups?.has(item.body.id))line.classList.add('catalogDemand');
   if(item.port)el('small',line,()=>item.detail[language]);
   const requests=orders?.get(item.body.id);
   if(requests?.length){
    const list=el('div',line,'','catalogOrders');
    for(const q of requests){
     const matches=demand?.has(q.kind)&&!q.evacuation;
     el('small',list,()=>(q.state==='reserved'?msg('Назначен'):msg('Запрос'))+' · '+orderLabel(q,goods),matches?'matchingOrder':'');
    }
   }
  }
  if(onStar){const button=el('button',parent,()=>nameOf(m.star.name)+' · '+msg('звезда'),'catalogName');button.onclick=()=>onStar(m.star);}
  else if(parent.dataset.multiple==='true')el('strong',parent,()=>nameOf(m.star.name));
  const list=m.children.get(m.star.id+':star')||[];
  if(!list.length)el('small',parent,()=>msg('Нет тел в каталоге'));
  ordered(m,list).forEach(i=>branch(i,parent));
 }
 if(nearest){
  const {item,star}=nearest;
  const shortcut=el('button',root,()=>loading?
   (language==='en'?'Nearest pickup':'Ближайшая погрузка')+' · '+nameOf(item.body.name)+' · '+
   [...pickups.get(item.body.id)].map(k=>msg(goods[k])).join(', '):
   msg('Ближайший запрос')+' · '+nameOf(item.body.name)+' · '+
   orders.get(item.body.id).filter(q=>!q.evacuation&&requestedPorts.get(item.body.id).has(q.kind))
    .map(q=>orderLabel(q,goods)).join(', '),'nearestPort');
  shortcut.type='button';
  shortcut.onclick=()=>onBody(item.body,star);
 }
 let start=0;
 function appendPage(){
  for(const {group,d,requested} of rows.slice(start,start+60)){
   const details=el('details',root,'','catalogSystem'),summary=el('summary',details);
   el('span',summary,()=>group.members.map(m=>nameOf(m.star.name)).join(' / '));
   el('small',summary,()=>(requested?(loading?(language==='en'?'Pickup':'Погрузка'):msg('Запрос'))+' · ':'')+d.toLocaleString(numberLocale,{maximumFractionDigits:3})+' '+msg('св. л.'));
   const dots=el('span',summary,'','catalogDots');
   for(const i of group.dots){
    const dot=el('i',dots);
    label(dot,n=>{n.title=nameOf(i.body.name)+' · '+i.detail[language];});
    dot.style.background=({garrison:COLORS.garrison,industrial:COLORS.industrial})[i.body.climate?.settlement]||COLORS.agrarian;
   }
   const contents=el('div',details,'','catalogBranches');contents.dataset.multiple=String(group.members.length>1);
   function fill(){if(!contents.childElementCount)group.members.forEach(m=>member(contents,m,group.text.includes(term)));}
   details.ontoggle=()=>{if(details.open)fill();};
   if(term&&rows.length<=12||nearest&&group===rows[0].group){details.open=true;fill();}
  }
  start+=60;if(start<rows.length){const more=el('button',root,()=>msg('Ещё системы'),'thin');more.onclick=()=>{more.remove();appendPage();};}
 }
 appendPage();if(!rows.length)el('p',root,()=>msg('Совпадений нет.'));
 return rows.length;
}
