/*
 * Em busca do WebDeveloper Perdido — Pré-cadastro Beta
 * Lógica da SPA (JavaScript puro) integrada ao Supabase:
 *   - Autenticação oficial do Supabase (signUp, signInWithPassword, signOut)
 *   - Lobby "Meus Personagens" lendo a tabela `personagens` do banco
 *   - Criador de personagem em 5 passos, com visuais SVG gerados por código
 *   - Modal de confirmação da Key e pop-up de lançamento com contagem regressiva
 *
 * Os personagens são imutáveis: o banco (RLS + trigger) bloqueia UPDATE.
 * Veja supabase.sql para criar a tabela e as políticas de segurança.
 */

/* ╔══════════════════════════════════════════════════════════════╗
   ║  CONFIGURAÇÃO DO SUPABASE — COLE SUAS CHAVES AQUI            ║
   ║  Painel Supabase → Project Settings → API                    ║
   ║  A chave "anon / public" é feita para ficar no front-end;    ║
   ║  a segurança vem das políticas RLS do banco. NUNCA use aqui  ║
   ║  a chave "service_role".                                     ║
   ╚══════════════════════════════════════════════════════════════╝ */
const SUPABASE_URL = 'https://ipultuqunsaihpekdhma.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_dzRIb8nyDf-G8X3YhG4psA_xKr0YW6O';
/* ═══════════════════════ FIM DA CONFIGURAÇÃO ═══════════════════════ */

(function(){
'use strict';
var $=function(s){return document.querySelector(s)};
/* ===== SUPABASE (cliente e estado) ===== */
var sb=null,CFG_MSG='';
if(SUPABASE_URL.indexOf('SUA_')===0||SUPABASE_ANON_KEY.indexOf('SUA_')===0){
 CFG_MSG='⚠ Configure SUPABASE_URL e SUPABASE_ANON_KEY no topo do script.js.';
}else if(!window.supabase){
 CFG_MSG='⚠ A biblioteca do Supabase não carregou (CDN bloqueada ou sem internet). Verifique a tag <script> no index.html.';
}else{
 try{sb=window.supabase.createClient(SUPABASE_URL,SUPABASE_ANON_KEY)}
 catch(e){CFG_MSG='⚠ Erro ao iniciar o Supabase: '+e.message}
}
var me=null;          // usuário autenticado: {id, email}
var lastChar=null;    // último personagem criado/aberto
/* Tradução entre os ids da interface e os valores guardados no banco */
var DB_G={m:'masculino',f:'feminino'},DB_G_REV={masculino:'m',feminino:'f'};
function fromRow(r){
 var g=DB_G_REV[r.genero],v=r.visual_escolhido-1,vis=visualsFor(g,r.raca,r.classe)[v];
 return {id:r.id,name:r.nome,g:g,r:r.raca,c:r.classe,v:v,level:r.nivel,visualName:vis.name,desc:vis.desc,createdAt:r.created_at};
}
function setBusy(form,busy){var b=form.querySelector('button[type=submit]');b.disabled=busy;b.style.opacity=busy?.6:''}

/* embers */
(function(){var h=$('#embers');for(var i=0;i<18;i++){var e=document.createElement('i');e.className='ember';e.style.left=Math.random()*100+'%';e.style.animationDuration=(7+Math.random()*9)+'s';e.style.animationDelay=(-Math.random()*12)+'s';e.style.transform='scale('+(.6+Math.random()*1.2)+')';h.appendChild(e)}})();

/* screens & modals */
var screens=['auth','lobby','create','final'];
function show(name){screens.forEach(function(n){var el=$('#screen-'+n);if(n===name){el.hidden=false;el.classList.remove('in');void el.offsetWidth;el.classList.add('in')}else el.hidden=true});window.scrollTo(0,0)}
var lastFocus=null;
function openModal(el,focusEl){lastFocus=document.activeElement;el.hidden=false;void el.offsetWidth;el.classList.add('open');setTimeout(function(){focusEl.focus()},60)}
function closeModal(el){el.classList.remove('open');setTimeout(function(){el.hidden=true},300);if(lastFocus&&lastFocus.focus)try{lastFocus.focus()}catch(e){}}

/* ===== AUTH (Supabase Auth) ===== */
var tabs=$('.tabs');
function setTab(t){var s=t==='signup';tabs.classList.toggle('signup',s);$('#tabLogin').setAttribute('aria-selected',!s);$('#tabSignup').setAttribute('aria-selected',s);$('#formLogin').hidden=s;$('#formSignup').hidden=!s;$('#lMsg').textContent='';$('#sMsg').textContent=''}
document.querySelectorAll('[data-tab]').forEach(function(b){b.addEventListener('click',function(){setTab(b.dataset.tab)})});
var emailRe=/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
function msg(el,text,ok){el.textContent=text;el.className='msg'+(ok?' ok':'')}
/* Traduz os erros do Supabase para mensagens claras em português */
function traduz(err){
 var t=((err&&err.message)||'').toLowerCase();
 if(t.indexOf('invalid login')>=0)return 'E-mail ou senha incorretos. Verifique e tente novamente.';
 if(t.indexOf('not confirmed')>=0)return 'Confirme seu e-mail pelo link que enviamos antes de entrar.';
 if(t.indexOf('already')>=0)return 'Este e-mail já está cadastrado. Use a aba Entrar.';
 if(t.indexOf('rate limit')>=0||t.indexOf('too many')>=0)return 'Muitas tentativas. Aguarde um instante e tente de novo.';
 if(t.indexOf('password')>=0)return 'Senha inválida: use pelo menos 6 caracteres.';
 if(t.indexOf('failed to fetch')>=0||t.indexOf('network')>=0)return 'Sem conexão com o servidor. Tente novamente.';
 return 'Erro: '+((err&&err.message)||'tente novamente.');
}

$('#formSignup').addEventListener('submit',async function(ev){
 ev.preventDefault();var m=$('#sMsg'),form=this;
 var email=$('#sEmail').value.trim().toLowerCase(),pw=$('#sPass').value;
 if(!email||!pw)return msg(m,'Preencha e-mail e senha.');
 if(!emailRe.test(email))return msg(m,'Informe um e-mail válido.');
 if(pw.length<6)return msg(m,'A senha precisa ter pelo menos 6 caracteres.');
 if(!sb)return msg(m,CFG_MSG);
 setBusy(form,true);msg(m,'Forjando sua conta…',true);
 try{
  var res=await sb.auth.signUp({email:email,password:pw});
  if(res.error)return msg(m,traduz(res.error));
  /* Com "Confirm email" ativo, e-mail repetido volta sem erro e com identities vazio */
  if(res.data.user&&res.data.user.identities&&res.data.user.identities.length===0)return msg(m,'Este e-mail já está cadastrado. Use a aba Entrar.');
  var confirma=!res.data.session;
  if(res.data.session)await sb.auth.signOut();   // mantém o fluxo: cadastro → login
  msg(m,'Conta criada com sucesso!'+(confirma?' Confirme o link enviado ao seu e-mail e depois entre.':' Redirecionando para o login…'),true);
  $('#lEmail').value=email;$('#lPass').value='';$('#sPass').value='';
  setTimeout(function(){setTab('login');msg($('#lMsg'),confirma?'Conta criada! Confirme seu e-mail e entre.':'Conta criada! Agora é só entrar.',true);$('#lPass').focus()},confirma?2200:1300);
 }catch(e){msg(m,traduz(e))}
 finally{setBusy(form,false)}
});
$('#formLogin').addEventListener('submit',async function(ev){
 ev.preventDefault();var m=$('#lMsg'),form=this;
 var email=$('#lEmail').value.trim().toLowerCase(),pw=$('#lPass').value;
 if(!email||!pw)return msg(m,'Preencha e-mail e senha.');
 if(!sb)return msg(m,CFG_MSG);
 setBusy(form,true);
 try{
  var res=await sb.auth.signInWithPassword({email:email,password:pw});
  if(res.error)return msg(m,traduz(res.error));
  $('#lPass').value='';msg(m,'');
  login(res.data.user);
 }catch(e){msg(m,traduz(e))}
 finally{setBusy(form,false)}
});
function login(user){me={id:user.id,email:user.email};$('#whoEmail').textContent=me.email;$('#topbar').hidden=false;goLobby()}
async function logout(){
 try{if(sb)await sb.auth.signOut()}catch(e){}
 me=null;lastChar=null;$('#topbar').hidden=true;$('#lMsg').textContent='';closeLaunchNow();setTab('login');show('auth');
}
$('#logoutBtn').addEventListener('click',logout);

/* ===== DADOS ===== */
var GENDERS=[{id:'m',label:'Masculino',ico:'♂'},{id:'f',label:'Feminino',ico:'♀'}];
var RACES=[{id:'anao',label:'Anão',ico:'⛏️',d:'Robusto e forjador'},{id:'humano',label:'Humano',ico:'🛡️',d:'Versátil e ambicioso'},{id:'elfo',label:'Elfo',ico:'🌿',d:'Ágil e ancestral'}];
var CLASSES=[{id:'arqueiro',label:'Arqueiro',ico:'🏹',d:'Precisão a distância'},{id:'mago',label:'Mago',ico:'🔮',d:'Poder arcano'},{id:'guerreiro',label:'Guerreiro',ico:'⚔️',d:'Força no combate'}];
var NAMES={
 anao:{arqueiro:['Besteiro das Montanhas','Atirador das Minas','Caçador da Forja Real'],mago:['Runomante Ancestral','Sábio das Cinzas','Mestre das Gemas'],guerreiro:['Guardião Ancestral','Martelo Sombrio','Forja Real']},
 humano:{arqueiro:['Patrulheiro do Reino','Sombra da Floresta','Atirador da Guarda Real'],mago:['Arcanista da Torre','Feiticeiro da Noite','Mago da Corte Real'],guerreiro:['Cavaleiro Sentinela','Lâmina Sombria','Campeão Real']},
 elfo:{arqueiro:['Arqueiro Luminar','Sombra da Floresta','Atirador da Aurora Real'],mago:['Sábio Lunar','Tecelão de Sombras','Arquimago Solar'],guerreiro:['Lâmina Silvestre','Dançarino da Noite','Paladino da Corte Élfica']}};
var ARM={anao:'placas rúnicas forjadas nas profundezas da montanha',humano:'couro reforçado e malha de aço de oficina real',elfo:'vestes de fibra prateada tecidas com mithril'};
var TONE=['com filigranas douradas e o brasão de uma linhagem ancestral','tingida em verde-musgo e violeta, feita para passar despercebida','em carmesim e ouro, com capa e insígnia da realeza'];
var GEAR={arqueiro:['um arco longo de carvalho e uma aljava de flechas emplumadas','um arco de brilho esverdeado e flechas silenciosas','um arco cravejado de ouro e flechas de ponta real'],mago:['um cajado com orbe arcano de luz dourada','um cajado de cristal sombrio que sussurra feitiços','um cajado cerimonial coroado por uma gema rubra'],guerreiro:['uma espada longa e um escudo de aço polido','um machado de batalha e um escudo marcado por cicatrizes','um martelo de guerra e um escudo ornamentado da corte']};
var PAL=[
 {armor:'#5d6573',dark:'#2a2f3a',trim:'#d4af37',glow:'#ffd86b',cape:'#3b4252',a:'rgba(245,215,122,.55)',b:'rgba(212,175,55,.35)'},
 {armor:'#26382d',dark:'#121a15',trim:'#8b5cf6',glow:'#39ff9a',cape:'#2d1b4e',a:'rgba(57,255,154,.5)',b:'rgba(139,92,246,.35)'},
 {armor:'#8a1f2e',dark:'#3a0e15',trim:'#e6c35c',glow:'#ff6b81',cape:'#5c0f1d',a:'rgba(255,107,129,.55)',b:'rgba(230,195,92,.3)'}];
var SKIN={anao:'#d9a574',humano:'#f1c9a5',elfo:'#e9dfcb'};
var HAIR=['#5a3a22','#c9c9d6','#e8c050'];
var BEARD=['#b5541c','#8e8e99','#e8c050'];
function lab(list,id){return list.filter(function(x){return x.id===id})[0].label}
function visualsFor(g,r,c){return [0,1,2].map(function(v){
  var desc=(g==='f'?'Ela veste ':'Ele veste ')+ARM[r]+', '+TONE[v]+'. Porta '+GEAR[c][v]+'.';
  return {v:v,name:NAMES[r][c][v],desc:desc}})}

/* ===== PERSONAGEM SVG ===== */
var uid=0;
function figure(g,r,c,v){
 var p=PAL[v],skin=SKIN[r],hair=HAIR[v],beard=BEARD[v],f=g==='f',id='gl'+(uid++);
 var sx=r==='anao'?1.14:r==='elfo'?.94:1,sy=r==='anao'?.88:r==='elfo'?1.05:1;
 var s='<svg viewBox="0 0 120 160" role="img" aria-label="'+lab(RACES,r)+' '+lab(CLASSES,c)+'"><defs><filter id="'+id+'" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="2.4" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
 s+='<ellipse cx="60" cy="151" rx="34" ry="5" fill="#000" opacity=".5"/>';
 s+='<g transform="translate(60 150) scale('+sx+' '+sy+') translate(-60 -150)">';
 if(v>0)s+='<path d="M44 66 Q60 71 76 66 L88 142 Q60 152 32 142Z" fill="'+p.cape+'" stroke="'+p.trim+'" stroke-width=".8"/>';
 if(c==='arqueiro')s+='<g transform="rotate(18 78 70)"><rect x="74" y="50" width="8" height="28" rx="2" fill="#5a3a1c" stroke="'+p.trim+'" stroke-width=".8"/><line x1="76" y1="50" x2="76" y2="42" stroke="'+p.glow+'" stroke-width="1.4"/><line x1="80" y1="50" x2="80" y2="43" stroke="'+p.glow+'" stroke-width="1.4"/></g>';
 if(c!=='mago'){
  s+='<rect x="48" y="104" width="10" height="44" rx="3" fill="'+p.dark+'"/><rect x="62" y="104" width="10" height="44" rx="3" fill="'+p.dark+'"/><rect x="46" y="140" width="13" height="9" rx="3" fill="'+p.trim+'"/><rect x="61" y="140" width="13" height="9" rx="3" fill="'+p.trim+'"/>';
 }
 s+='<path d="M43 68 L30 98" stroke="'+p.armor+'" stroke-width="9" stroke-linecap="round"/><path d="M77 68 L90 96" stroke="'+p.armor+'" stroke-width="9" stroke-linecap="round"/>';
 s+='<circle cx="30" cy="99" r="4" fill="'+skin+'"/><circle cx="90" cy="97" r="4" fill="'+skin+'"/>';
 if(c==='mago'){
  s+='<path d="M44 66 Q60 60 76 66 L85 143 L35 143Z" fill="'+p.armor+'" stroke="'+p.trim+'" stroke-width="1.4"/><path d="M35 138 L85 138" stroke="'+p.trim+'" stroke-width="2"/><path d="M60 64 L60 143" stroke="'+p.dark+'" stroke-width="1.2" opacity=".6"/>';
 }else if(f){
  s+='<path d="M45 66 Q60 60 75 66 L70 92 L84 122 L36 122 L50 92Z" fill="'+p.armor+'" stroke="'+p.trim+'" stroke-width="1.4"/>';
 }else{
  s+='<path d="M41 66 Q60 59 79 66 L74 108 L46 108Z" fill="'+p.armor+'" stroke="'+p.trim+'" stroke-width="1.4"/>';
 }
 s+='<rect x="'+(f&&c!=='mago'?49:45)+'" y="'+(c==='mago'?96:f?92:100)+'" width="'+(f&&c!=='mago'?22:30)+'" height="5" fill="'+p.dark+'" stroke="'+p.trim+'" stroke-width=".8"/>';
 s+='<polygon points="60,74 64,80 60,86 56,80" fill="'+p.glow+'" filter="url(#'+id+')"/>';
 var pr=c==='guerreiro'?9:7;
 s+='<circle cx="42" cy="68" r="'+pr+'" fill="'+p.trim+'" stroke="'+p.dark+'" stroke-width="1"/><circle cx="78" cy="68" r="'+pr+'" fill="'+p.trim+'" stroke="'+p.dark+'" stroke-width="1"/>';
 if(f)s+='<path d="M46 40 Q39 66 48 86 L55 56Z" fill="'+hair+'"/><path d="M74 40 Q81 66 72 86 L65 56Z" fill="'+hair+'"/>';
 s+='<circle cx="60" cy="46" r="14" fill="'+skin+'"/>';
 if(r==='elfo')s+='<path d="M47 44 L32 35 L48 53Z" fill="'+skin+'"/><path d="M73 44 L88 35 L72 53Z" fill="'+skin+'"/>';
 else s+='<circle cx="46" cy="48" r="3" fill="'+skin+'"/><circle cx="74" cy="48" r="3" fill="'+skin+'"/>';
 var eye=v===1?p.glow:'#1a1a1a';
 s+='<circle cx="55" cy="47" r="1.8" fill="'+eye+'"'+(v===1?' filter="url(#'+id+')"':'')+'/><circle cx="65" cy="47" r="1.8" fill="'+eye+'"'+(v===1?' filter="url(#'+id+')"':'')+'/><path d="M56 54 Q60 56.5 64 54" stroke="#6b3a2a" stroke-width="1.2" fill="none" stroke-linecap="round"/>';
 s+='<path d="M45 46 Q44 25 60 25 Q76 25 75 46 Q70 36 60 36 Q50 36 45 46Z" fill="'+hair+'"/>';
 /* headgear */
 if(c==='guerreiro'){
  if(v===0)s+='<path d="M44 46 Q44 23 60 23 Q76 23 76 46 L70 46 L70 40 L50 40 L50 46Z" fill="#9aa3b2" stroke="'+p.trim+'" stroke-width="1.2"/><rect x="58" y="40" width="4" height="13" fill="#9aa3b2"/>';
  if(v===1)s+='<rect x="45" y="34" width="30" height="5" fill="'+p.trim+'"/><path d="M63 40 L68 52" stroke="#b34" stroke-width="1.4"/>';
  if(v===2)s+='<path d="M44 46 Q44 23 60 23 Q76 23 76 46 L70 46 L70 40 L50 40 L50 46Z" fill="'+p.armor+'" stroke="'+p.trim+'" stroke-width="1.4"/><path d="M60 23 Q70 4 86 13 Q73 17 67 26Z" fill="'+p.glow+'"/>';
 }
 if(c==='mago'){
  if(v===0)s+='<path d="M43 36 L63 2 L78 36Z" fill="'+p.armor+'" stroke="'+p.trim+'" stroke-width="1"/><ellipse cx="60" cy="36" rx="23" ry="5" fill="'+p.dark+'" stroke="'+p.trim+'" stroke-width="1"/><rect x="48" y="31" width="24" height="3.5" fill="'+p.trim+'"/>';
  if(v===1)s+='<path d="M43 52 Q42 22 60 22 Q78 22 77 52 Q60 38 43 52Z" fill="'+p.cape+'" stroke="'+p.trim+'" stroke-width="1"/>';
  if(v===2)s+='<path d="M43 36 L60 12 L77 36Z" fill="'+p.armor+'" stroke="'+p.trim+'" stroke-width="1"/><ellipse cx="60" cy="36" rx="27" ry="5.5" fill="'+p.dark+'" stroke="'+p.trim+'" stroke-width="1"/><circle cx="60" cy="31" r="3.2" fill="'+p.glow+'" filter="url(#'+id+')"/>';
 }
 if(c==='arqueiro'){
  if(v===0)s+='<path d="M45 41 Q60 21 75 41 Q60 33 45 41Z" fill="#3f6b3a"/><path d="M72 33 Q90 20 95 6 Q82 22 70 31Z" fill="'+p.glow+'"/>';
  if(v===1)s+='<path d="M43 52 Q42 22 60 22 Q78 22 77 52 Q60 38 43 52Z" fill="'+p.cape+'" stroke="'+p.trim+'" stroke-width="1"/>';
  if(v===2)s+='<path d="M46 38 Q60 31 74 38" stroke="'+p.trim+'" stroke-width="2.6" fill="none"/><circle cx="60" cy="34" r="2.8" fill="'+p.glow+'" filter="url(#'+id+')"/>';
 }
 /* barba / tranças */
 if(r==='anao'){
  if(!f)s+='<path d="M47 50 Q60 88 73 50 Q60 59 47 50Z" fill="'+beard+'" stroke="'+p.dark+'" stroke-width=".6"/><rect x="57" y="70" width="6" height="3" rx="1" fill="'+p.trim+'"/>';
  else s+='<ellipse cx="45" cy="62" rx="3.2" ry="10" fill="'+beard+'"/><ellipse cx="75" cy="62" rx="3.2" ry="10" fill="'+beard+'"/><rect x="43" y="70" width="4" height="2.5" fill="'+p.trim+'"/><rect x="73" y="70" width="4" height="2.5" fill="'+p.trim+'"/>';
 }
 /* armas */
 if(c==='arqueiro'){
  var bc=['#8b5a2b',p.glow,p.trim][v];
  s+='<path d="M90 46 Q116 98 90 150" stroke="'+bc+'" stroke-width="3.4" fill="none" stroke-linecap="round"'+(v===1?' filter="url(#'+id+')"':'')+'/><line x1="90" y1="46" x2="90" y2="150" stroke="#e5e5e5" stroke-width=".8"/>';
 }
 if(c==='mago'){
  s+='<line x1="93" y1="30" x2="93" y2="150" stroke="#6b4423" stroke-width="3.2" stroke-linecap="round"/>';
  if(v===0)s+='<circle cx="93" cy="24" r="7" fill="'+p.glow+'" filter="url(#'+id+')"/>';
  if(v===1)s+='<polygon points="93,14 101,25 93,36 85,25" fill="'+p.glow+'" filter="url(#'+id+')"/>';
  if(v===2)s+='<circle cx="93" cy="24" r="5" fill="'+p.glow+'" filter="url(#'+id+')"/><circle cx="93" cy="24" r="10" fill="none" stroke="'+p.trim+'" stroke-width="1.4"/>';
  s+='<circle cx="106" cy="52" r="1.6" fill="'+p.glow+'"><animate attributeName="opacity" values=".1;1;.1" dur="2s" repeatCount="indefinite"/></circle><circle cx="80" cy="18" r="1.3" fill="'+p.glow+'"><animate attributeName="opacity" values="1;.1;1" dur="2.4s" repeatCount="indefinite"/></circle><circle cx="108" cy="28" r="1.2" fill="'+p.glow+'"><animate attributeName="opacity" values=".1;1;.1" dur="1.7s" repeatCount="indefinite"/></circle>';
 }
 if(c==='guerreiro'){
  if(v===0)s+='<rect x="88" y="52" width="5" height="48" rx="1" fill="#d7dde6"/><polygon points="88,52 90.5,43 93,52" fill="#d7dde6"/><rect x="83" y="99" width="15" height="4" rx="1" fill="'+p.trim+'"/><rect x="89" y="103" width="3" height="11" fill="#5a3a1c"/>';
  if(v===1)s+='<rect x="89" y="44" width="3.5" height="70" fill="#6b4423"/><path d="M92 48 Q114 50 114 66 Q101 67 92 64Z" fill="#cfd6df" stroke="'+p.trim+'" stroke-width="1"/>';
  if(v===2)s+='<rect x="89" y="44" width="3.5" height="70" fill="#6b4423"/><rect x="81" y="38" width="23" height="15" rx="2" fill="'+p.trim+'" stroke="#5a3a1c" stroke-width="1"/>';
  s+='<path d="M11 72 L38 72 L38 98 Q24.5 116 11 98Z" fill="'+p.cape+'" stroke="'+p.trim+'" stroke-width="2"/><circle cx="24.5" cy="88" r="4.5" fill="'+p.trim+'"/>';
 }
 return s+'</g></svg>';
}

/* ===== CRIAÇÃO ===== */
var st={g:null,r:null,c:null,v:null,combo:''};
var stepNames=['Gênero','Raça','Classe','Visual','Nome'];
function mkOpts(box,list,key){
 box.innerHTML='';
 list.forEach(function(o){var b=document.createElement('button');b.type='button';b.className='opt';b.setAttribute('aria-pressed','false');b.dataset.id=o.id;
  b.innerHTML='<span class="ico">'+o.ico+'</span><span class="lbl">'+o.label+'</span>'+(o.d?'<span class="d">'+o.d+'</span>':'');
  b.addEventListener('click',function(){st[key]=o.id;box.querySelectorAll('.opt').forEach(function(x){x.setAttribute('aria-pressed',x===b)});refresh()});
  box.appendChild(b)});
}
function initCreate(){
 st={g:null,r:null,c:null,v:null,combo:''};
 mkOpts($('#optG'),GENDERS,'g');mkOpts($('#optR'),RACES,'r');mkOpts($('#optC'),CLASSES,'c');
 $('#heroName').value='';
  $('#stepper').innerHTML=stepNames.map(function(n,i){return '<li>'+(i+1)+'. '+n+'</li>'}).join('');
 refresh();
}
function refresh(){
 var combo=st.g&&st.r&&st.c?st.g+st.r+st.c:'';
 if(combo!==st.combo){st.combo=combo;st.v=null;renderVisuals()}
 var name=$('#heroName').value.trim();
 var done=[!!st.g,!!st.r,!!st.c,st.v!==null,name.length>=2];
 ['#st1','#st2','#st3','#st4','#st5'].forEach(function(s,i){$(s).classList.toggle('complete',done[i])});
 document.querySelectorAll('#stepper li').forEach(function(li,i){li.classList.toggle('done',done[i])});
 var n=done.filter(Boolean).length;$('#progBar').style.width=(n/5*100)+'%';
 var miss=stepNames.filter(function(_,i){return !done[i]});
 $('#missing').textContent=miss.length?'Falta preencher: '+miss.join(', ')+'.':'Tudo pronto, aventureiro!';
 $('#finishBtn').disabled=miss.length>0;
}
function renderVisuals(){
 var box=$('#visuals');box.innerHTML='';
 if(!st.combo){$('#visHint').hidden=false;box.innerHTML='<div class="vlocked">🔒 Os visuais aparecem quando você escolher gênero, raça e classe.</div>';return}
 $('#visHint').hidden=true;
 visualsFor(st.g,st.r,st.c).forEach(function(o,i){
  var p=PAL[o.v];var b=document.createElement('button');b.type='button';b.className='vcard';b.setAttribute('aria-pressed','false');
  b.style.animationDelay=(i*.12)+'s';b.style.setProperty('--vglow',p.a);b.style.setProperty('--vglow2',p.b);
  b.innerHTML='<div class="fig">'+figure(st.g,st.r,st.c,o.v)+'</div><div class="vn">Visual '+(i+1)+'</div><div class="vt">'+o.name+'</div><div class="vd">'+o.desc+'</div><div class="sw"><i style="background:'+p.armor+'"></i><i style="background:'+p.trim+'"></i><i style="background:'+p.glow+'"></i><i style="background:'+p.cape+'"></i></div><span class="pick">'+'Escolher'+'</span>';
  b.addEventListener('click',function(){st.v=o.v;box.querySelectorAll('.vcard').forEach(function(x){x.setAttribute('aria-pressed',x===b);x.querySelector('.pick').textContent=x===b?'✓ Selecionado':'Escolher'});refresh()});
  box.appendChild(b)});
}
$('#heroName').addEventListener('input',refresh);
$('#heroName').addEventListener('keydown',function(e){if(e.key==='Enter'&&!$('#finishBtn').disabled)$('#finishBtn').click()});

/* Salva o personagem direto na tabela `personagens` do Supabase */
$('#finishBtn').addEventListener('click',async function(){
 var btn=$('#finishBtn');
 if(btn.disabled||!me||!sb)return;
 btn.disabled=true;btn.textContent='Salvando…';
 var row={user_id:me.id,nome:$('#heroName').value.trim(),genero:DB_G[st.g],raca:st.r,classe:st.c,visual_escolhido:st.v+1,nivel:1};
 var res;
 try{res=await sb.from('personagens').insert(row).select().single()}catch(e){res={error:e}}
 btn.textContent='⚜ Finalizar Personagem';
 if(res.error){refresh();$('#missing').textContent='Não foi possível salvar: '+(res.error.message||'tente novamente.');return}
 lastChar=fromRow(res.data);
 refresh();
 $('#okEmail').textContent=me.email;
 openModal($('#modalOk'),$('#okBtn'));
});
$('#okBtn').addEventListener('click',function(){closeModal($('#modalOk'));renderFinal(lastChar);show('final');setTimeout(openLaunch,700)});
$('#backLobby').addEventListener('click',goLobby);
$('#backLobby2').addEventListener('click',function(){closeLaunchNow();goLobby()});
$('#createNew').addEventListener('click',function(){initCreate();show('create')});
function goLobby(){show('lobby');renderLobby()}
/* Busca os heróis do usuário logado no banco (o RLS já filtra por dono) */
async function renderLobby(){
 var box=$('#lobbyList');
 function aviso(txt){box.innerHTML='';var d=document.createElement('div');d.className='lempty';d.textContent=txt;box.appendChild(d)}
 $('#lobbyCount').textContent='';aviso('Carregando seus heróis…');
 if(!sb||!me)return aviso(CFG_MSG);
 var res;
 try{res=await sb.from('personagens').select('*').eq('user_id',me.id).order('created_at',{ascending:true})}catch(e){res={error:e}}
 if(res.error)return aviso('Não foi possível carregar seus personagens: '+(res.error.message||'erro de conexão'));
 var list=res.data.map(fromRow);
 box.innerHTML='';
 $('#lobbyCount').textContent=list.length?list.length+(list.length>1?' heróis criados':' herói criado')+' nesta conta':'Nenhum herói ainda';
 if(!list.length)return aviso('⚔ Você ainda não criou nenhum personagem. Clique em “+ Criar Novo Personagem” para começar.');
 list.forEach(function(ch,i){
  var p=PAL[ch.v],b=document.createElement('button');b.type='button';b.className='hcard';b.style.setProperty('--vglow2',p.b);b.style.animationDelay=(i*.07)+'s';
  b.innerHTML='<span class="lvl"></span><div class="fig">'+figure(ch.g,ch.r,ch.c,ch.v)+'</div><div class="hn"></div><div class="hm"></div>';
  b.querySelector('.lvl').textContent='NÍVEL '+(ch.level||1);
  b.querySelector('.hn').textContent=ch.name;
  b.querySelector('.hm').textContent=lab(GENDERS,ch.g)+' · '+lab(RACES,ch.r)+' · '+lab(CLASSES,ch.c);
  b.addEventListener('click',function(){lastChar=ch;renderFinal(ch);show('final')});
  box.appendChild(b)});
}

/* ===== FINAL ===== */
function renderFinal(ch){
 if(!ch||!me)return;
 var p=PAL[ch.v];
 var fig=$('#sumFig');fig.style.setProperty('--vglow2',p.b);fig.innerHTML=figure(ch.g,ch.r,ch.c,ch.v);
 $('#sumName').textContent=ch.name;$('#sumLvl').textContent='NÍVEL '+(ch.level||1);
 $('#sumVis').textContent=ch.visualName;
 $('#sumRace').textContent=lab(RACES,ch.r);$('#sumClass').textContent=lab(CLASSES,ch.c);$('#sumGender').textContent=lab(GENDERS,ch.g);
 $('#sumVisual').textContent='Visual '+(ch.v+1)+' · '+ch.visualName;
 $('#sumDesc').textContent=ch.desc;$('#sumEmail').textContent=me.email;
}

/* ===== LANÇAMENTO + CONTAGEM ===== */
function nextLaunch(){var n=new Date(),t=new Date(n.getFullYear(),n.getMonth(),6,0,0,0);if(n>=t){if(n.getDate()===6)return null;t=new Date(n.getFullYear(),n.getMonth()+1,6,0,0,0)}return t}
function pad(x){return String(x).padStart(2,'0')}
var timer=null;
function tick(){
 var t=nextLaunch();
 if(!t){$('#cd').hidden=true;$('#lnToday').hidden=false;$('#lnWhen').textContent='Hoje · dia 6';return}
 $('#cd').hidden=false;$('#lnToday').hidden=true;
 var d=Math.max(0,t-new Date()),s=Math.floor(d/1000);
 var v={d:Math.floor(s/86400),h:Math.floor(s%86400/3600),m:Math.floor(s%3600/60),s:s%60};
 document.querySelectorAll('#cd b').forEach(function(b){var u=b.dataset.u;b.textContent=u==='d'?String(v.d).padStart(2,'0'):pad(v[u])});
 $('#lnWhen').textContent=t.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long',year:'numeric'})+' · a partir das 00h00 (horário local)';
}
function openLaunch(){tick();clearInterval(timer);timer=setInterval(tick,1000);openModal($('#modalLaunch'),$('#launchBtn'))}
function closeLaunchNow(){clearInterval(timer);var m=$('#modalLaunch');m.classList.remove('open');m.hidden=true;var o=$('#modalOk');o.classList.remove('open');o.hidden=true}
function closeLaunch(){clearInterval(timer);closeModal($('#modalLaunch'))}
$('#launchBtn').addEventListener('click',closeLaunch);
$('#modalLaunch').addEventListener('click',function(e){if(e.target===this)closeLaunch()});
$('#reopenLaunch').addEventListener('click',openLaunch);
document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!$('#modalLaunch').hidden)closeLaunch()});

/* ===== INÍCIO: restaura a sessão do Supabase, se houver ===== */
show('');
(async function(){
 if(!sb){show('auth');msg($('#lMsg'),CFG_MSG);msg($('#sMsg'),CFG_MSG);return}
 try{
  var res=await sb.auth.getSession();
  if(res.data&&res.data.session)return login(res.data.session.user);
 }catch(e){}
 show('auth');
})();
})();
