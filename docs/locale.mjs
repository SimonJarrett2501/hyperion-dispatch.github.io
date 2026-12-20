import {labels} from './english.mjs?v=1e57c52d';
import {solarNames} from './engine/world.mjs';

export let language='ru';
export let numberLocale='ru-RU';
export function setLanguage(value){
 language=value==='en'?'en':'ru';
 numberLocale=language==='en'?'en-US':'ru-RU';
}
export const english=key=>Object.hasOwn(labels,key)?labels[key]:key;
export const msg=key=>language==='en'?english(key):key;

const names=new Map([
 ...Object.entries(solarNames).map(([en,ru])=>[ru,en]),
 ['Гелиос','Helios'],['Солнце','Sun'],['Проксима Центавра','Proxima Centauri'],
 ['Альфа Центавра','Alpha Centauri'],['Сириус','Sirius'],['Эпсилон Эридана','Epsilon Eridani'],
 ['Росс 128','Ross 128'],['Процион','Procyon'],['Тау Кита','Tau Ceti'],['Альтаир','Altair'],
 ['Фомальгаут','Fomalhaut'],['Вега','Vega'],['Арктур','Arcturus']
]);
// Only replace the proper name. Preserve component, planet and moon designators verbatim.
export function englishName(name){
 if(!/^[А-ЯЁ]/.test(name))return name;
 if(names.has(name))return names.get(name);
 for(const [ru,en] of names)if(name.startsWith(ru+' '))return en+name.slice(ru.length);
 return name;
}
export const nameOf=name=>language==='en'?englishName(name):name;
export function bothNames(name){
 const en=englishName(name);
 return name===en?name:name+' '+en;
}
export const fold=value=>String(value||'').trim().toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ');

const ruPlural=new Intl.PluralRules('ru');
const nouns={
 systems:{one:'система',few:'системы',many:'систем',en:'system'},
 records:{one:'запись',few:'записи',many:'записей',en:'record'},
 objects:{one:'объект',few:'объекта',many:'объектов',en:'object'},
 units:{one:'ед.',few:'ед.',many:'ед.',en:'unit'},
 AET:{one:'челнок СКАТ',few:'челнока СКАТ',many:'челноков СКАТ',en:'AET shuttle'},
 MANTA:{one:'корвет МАНТА',few:'корвета МАНТА',many:'корветов МАНТА',en:'MANTA corvette'}
};
export function quantity(count,kind){
 const forms=nouns[kind];
 const noun=language==='en'?forms.en+(Math.abs(count)===1?'':'s'):forms[ruPlural.select(count)]||forms.few;
 return count.toLocaleString(numberLocale,{maximumFractionDigits:0})+' '+noun;
}

// Saved shifts contain Russian log lines. Resolve their known templates at display time,
// including place names, without modifying ledger entries, ship histories or request IDs.
const eventPrefixes=[
 ['Вылет на перехват ','Departing to intercept '],
 ['Разворот с рейса к ','Rerouted from flight to '],
 ['Назначена стыковка с ','Ordered to dock with '],
 ['Назначена расстыковка с ','Ordered to undock from '],
 ['Расстыковка с ','Undocking from '],['Стыковка с ','Docking with '],
 ['Отделение ','Releasing '],['Приём ','Receiving '],
 ['Челнок к орбитальному лайнеру ','Shuttle en route to orbiting liner '],
 ['Выполнен запрос ','Completed request '],['Досрочное выполнение ','Early completion of '],
 ['Сбор к носителю ','Rendezvous with carrier '],['Задержка ','Overdue request '],
 ['курс на ','bound for ']
];
function eventPart(part){
 if(part==='Отправление')return 'Departure';
 if(Object.hasOwn(labels,part))return english(part);
 for(const [ru,en] of eventPrefixes)if(part.startsWith(ru))return en+englishName(part.slice(ru.length));
 const evac=part.match(/^(\d+) чел\. на борту$/);
 if(evac)return evac[1]+(evac[1]==='1'?' person aboard':' people aboard');
 return englishName(part);
}
export function englishEvent(text){
 if(Object.hasOwn(labels,text))return english(text);
 const route=text.match(/^Назначен (\w+) через борт (.+)$/);
 if(route)return route[1]+' assigned via ship '+route[2];
 const migration=text.match(/^Обновление специализаций: отозвано неподходящих заявок — (\d+)\./);
 if(migration)return 'Specializations updated · incompatible requests withdrawn ('+migration[1]+'). Cargo in transit retained.';
 return text.split(/( · | × | → )/).map(eventPart).join('');
}
export const eventText=text=>language==='en'?englishEvent(text):text;

// Bind only the initial markup. Dynamic views render from their own data on language change.
export function bindLanguage(doc,onChange){
 const key='hyperion-language';
 try{setLanguage(localStorage.getItem(key));}catch{setLanguage('ru');}
 const bindings=[];
 const walker=doc.createTreeWalker(doc.documentElement,NodeFilter.SHOW_TEXT);
 for(let node=walker.nextNode();node;node=walker.nextNode()){
  const value=node.data,ru=value.trim();
  if(!ru)continue;
  const translation=node.parentElement.dataset.en??english(ru);
  if(translation===ru)continue;
  const en=value.replace(ru,()=>translation);
  bindings.push(()=>{node.data=language==='en'?en:value;});
 }
 for(const element of doc.querySelectorAll('[title],[aria-label]')){
  for(const attr of ['title','aria-label']){
   const ru=element.getAttribute(attr);
   if(ru&&Object.hasOwn(labels,ru)){
    bindings.push(()=>element.setAttribute(attr,msg(ru)));
   }
  }
 }
 for(const link of doc.querySelectorAll('a[href="./specification.md"]')){
  bindings.push(()=>{
   link.href=language==='en'?'./specification.en.md':'./specification.md';
   link.download=language==='en'?'Hyperion-Specification.md':'Hyperion-TZ.md';
   link.hreflang=language;
  });
 }
 const buttons=doc.querySelectorAll('button[data-lang]');
 function apply(){
  doc.documentElement.lang=language;
  for(const update of bindings)update();
  for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.lang===language));
 }
 for(const button of buttons){
  button.onclick=()=>{
   if(button.dataset.lang===language)return;
   setLanguage(button.dataset.lang);
   try{localStorage.setItem(key,language);}catch{}
   apply();
   onChange?.();
  };
 }
 apply();
}
