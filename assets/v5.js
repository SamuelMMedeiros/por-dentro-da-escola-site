// Por Dentro da Escola v6.0 — busca, progresso local, quiz formativo, flashcards SRS e facade de vídeo.
// Sem requisição externa antes do clique no vídeo. Progresso só neste aparelho (localStorage com try/catch).
(function(){
'use strict';
var KEY='pde_progress_v1';
function load(){
  try{var raw=localStorage.getItem(KEY);if(raw){var d=JSON.parse(raw);if(d&&typeof d==='object')return d;}}catch(e){}
  return {v:1,last:null,quiz:{},srs:{}};
}
function save(d){
  try{localStorage.setItem(KEY,JSON.stringify(d));return true;}catch(e){return false;}
}
var progress=load();
function norm(s){return String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');}
if('serviceWorker' in navigator){window.addEventListener('load',function(){navigator.serviceWorker.register('/sw.js').catch(function(){});});}
// Salvamento por link sem login: progresso vai no #estado= do link (nada sai para servidor)
function stateToLink(){
  var raw=JSON.stringify(progress);
  var b64=btoa(unescape(encodeURIComponent(raw))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
  return location.origin+location.pathname+'#estado='+b64;
}
(function(){
  var m=location.hash.match(/estado=([A-Za-z0-9_-]+)/);
  if(m){
    try{
      var d=JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g,'+').replace(/_/g,'/')))));
      if(d&&typeof d==='object'&&typeof d.quiz==='object'&&typeof d.srs==='object'){
        progress={v:1,last:d.last||null,quiz:d.quiz||{},srs:d.srs||{},saved:d.saved||{},pontos:d.pontos||0};
        save(progress);
        history.replaceState(null,'',location.pathname+location.search);
        var fb=document.querySelector('[data-progress-feedback]');
        if(fb)fb.textContent='✓ Progresso carregado do link, sem login.';
      }
    }catch(e){}
  }
  document.querySelectorAll('[data-copy-state-link]').forEach(function(btn){
    btn.addEventListener('click',function(){
      var link=stateToLink(),fb=document.querySelector('[data-progress-feedback]');
      if(link.length>6000){if(fb)fb.textContent='Seu progresso ficou grande demais para caber num link. Use Exportar progresso em arquivo.';return;}
      function done(){if(fb)fb.textContent='✓ Link do progresso copiado. Guarde em lugar seguro: quem tiver o link vê esse progresso.';}
      if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(link).then(done,function(){prompt('Copie o link do seu progresso:',link);});
      else prompt('Copie o link do seu progresso:',link);
    });
  });
})();
// Ouvir o resumo (texto do giz no DOM) com a voz do aparelho
document.querySelectorAll('[data-listen-summary]').forEach(function(btn){
  var stop=document.querySelector('[data-stop-listen]');
  btn.addEventListener('click',function(){
    var box=document.querySelector('[data-summary-text]');
    if(!box||!('speechSynthesis' in window)){btn.textContent='🔊 Voz não disponível neste aparelho — o resumo escrito está logo abaixo.';return;}
    speechSynthesis.cancel();
    var u=new SpeechSynthesisUtterance(box.textContent.trim());
    u.lang='pt-BR';u.rate=0.98;
    u.onend=u.onerror=function(){if(stop)stop.hidden=true;};
    speechSynthesis.speak(u);
    if(stop)stop.hidden=false;
  });
  if(stop)stop.addEventListener('click',function(){speechSynthesis.cancel();stop.hidden=true;});
});

// Continuar de onde parei: registra página de matéria visitada
if(/^\/materias\/[^/]+\/$/.test(location.pathname)){
  var h1=document.querySelector('h1');
  progress.last={url:location.pathname,title:h1?h1.textContent.trim():document.title,ts:Date.now()};
  save(progress);
}
document.querySelectorAll('[data-continue]').forEach(function(a){
  if(progress.last&&progress.last.url&&progress.last.url!==location.pathname){
    a.href=progress.last.url;
    a.textContent='↩ Continuar: '+progress.last.title;
    a.hidden=false;
  }
});

// Aviso de flashcards pra revisar hoje
(function(){
  var now=Date.now(),due=0,first=null;
  Object.keys(progress.srs||{}).forEach(function(id){
    var c=progress.srs[id];
    if(c&&c.due&&c.due<=now){due++;if(!first)first=id.split(':')[0];}
  });
  document.querySelectorAll('[data-srs-notice]').forEach(function(a){
    if(due>0){
      a.textContent='🃏 '+due+(due===1?' flashcard':' flashcards')+' pra revisar hoje';
      if(first)a.href='/materias/'+first+'/';
      a.hidden=false;
    }
  });
})();

// Busca rápida local
document.querySelectorAll('[data-search]').forEach(function(input){
  var list=input.closest('.searchbox').querySelector('[data-search-results]');
  var index=[];
  try{index=JSON.parse(document.getElementById('pde-index').textContent);}catch(e){}
  input.addEventListener('input',function(){
    var q=norm(input.value.trim());
    list.innerHTML='';
    if(q.length<2)return;
    var hits=index.filter(function(e){return norm(e.t+' '+e.k).indexOf(q)>-1;}).slice(0,8);
    if(!hits.length){
      var li=document.createElement('li');li.className='noresult';
      li.textContent='Nada encontrado para "'+input.value.trim()+'". Tente o nome da matéria ou do tema.';
      list.appendChild(li);return;
    }
    hits.forEach(function(e){
      var li=document.createElement('li'),a=document.createElement('a');
      a.href=e.u;a.textContent=e.t;li.appendChild(a);list.appendChild(li);
    });
  });
});

// Exportar / importar progresso
document.querySelectorAll('[data-export]').forEach(function(btn){
  btn.addEventListener('click',function(){
    var fb=document.querySelector('[data-progress-feedback]');
    try{
      var blob=new Blob([JSON.stringify(progress,null,2)],{type:'application/json'});
      var a=document.createElement('a');
      a.href=URL.createObjectURL(blob);
      a.download='por-dentro-da-escola-progresso.json';
      document.body.appendChild(a);a.click();a.remove();
      setTimeout(function(){URL.revokeObjectURL(a.href);},2000);
      if(fb)fb.textContent='✓ Progresso exportado. Guarde o arquivo para importar em outro celular.';
    }catch(e){if(fb)fb.textContent='✗ Não deu para exportar neste navegador.';}
  });
});
document.querySelectorAll('[data-import]').forEach(function(input){
  input.addEventListener('change',function(){
    var fb=document.querySelector('[data-progress-feedback]');
    var file=input.files&&input.files[0];
    if(!file)return;
    file.text().then(function(text){
      var d=JSON.parse(text);
      if(!d||typeof d!=='object'||typeof d.srs!=='object'||typeof d.quiz!=='object')throw new Error('formato');
      progress={v:1,last:d.last||null,quiz:d.quiz||{},srs:d.srs||{}};
      if(!save(progress))throw new Error('storage');
      if(fb)fb.textContent='✓ Progresso importado. Recarregando para mostrar onde você parou…';
      setTimeout(function(){location.reload();},700);
    }).catch(function(){
      if(fb)fb.textContent='✗ Esse arquivo não é um progresso válido do Por Dentro da Escola.';
    });
    input.value='';
  });
});

// Quiz com feedback por erro conceitual; certo/errado com ícone + texto, nunca só cor
document.querySelectorAll('[data-quiz]').forEach(function(form){
  form.addEventListener('submit',function(ev){
    ev.preventDefault();
    var correct=form.getAttribute('data-correct');
    var chosen=form.querySelector('input[type=radio]:checked');
    var out=form.querySelector('.feedback');
    form.querySelectorAll('.opt').forEach(function(o){
      o.classList.remove('is-correct','is-wrong');
      var mark=o.querySelector('.mark');if(mark)mark.remove();
    });
    if(!chosen){out.textContent='Escolha uma alternativa primeiro.';return;}
    var dicas=[];
    try{dicas=JSON.parse(form.getAttribute('data-dicas')||'[]');}catch(e){}
    var label=chosen.closest('.opt');
    var mark=document.createElement('span');mark.className='mark';mark.setAttribute('aria-hidden','true');
    if(chosen.value===correct){
      label.classList.add('is-correct');mark.textContent='✓';
      out.textContent='✓ Correto! '+form.getAttribute('data-feedback');
    }else{
      label.classList.add('is-wrong');mark.textContent='✗';
      var dica=dicas[Number(chosen.value)];
      out.textContent='✗ Ainda não. '+(dica?dica+' ':'')+form.getAttribute('data-feedback')+' Tente de novo.';
    }
    label.appendChild(mark);
    var slug=form.getAttribute('data-slug');
    if(slug){
      progress.quiz[slug]={correct:chosen.value===correct,ts:Date.now()};
      save(progress);
    }
  });
});

// Flashcards: virar + SRS + contador + desfazer última avaliação
var flashCards=[].slice.call(document.querySelectorAll('.flashcard'));
var flashHistory=[],flashSeen={};
if(flashCards.length){
  var fbar=document.createElement('div');fbar.className='toolrow';fbar.setAttribute('data-flash-toolbar','');
  var fcount=document.createElement('span');fcount.className='note';fcount.setAttribute('role','status');fcount.setAttribute('aria-live','polite');
  var fundo=document.createElement('button');fundo.type='button';fundo.className='toolbtn';fundo.textContent='↩ Desfazer última avaliação';fundo.disabled=true;
  fbar.appendChild(fcount);fbar.appendChild(fundo);
  var anchor=document.querySelector('.flashes')||flashCards[0];
  anchor.parentNode.insertBefore(fbar,anchor);
  window.__pdeFlashUpdate=function(current){
    var graded=flashCards.filter(function(c){var g=c.querySelector('[data-grade]');return g&&progress.srs[g.getAttribute('data-card')];}).length;
    fcount.textContent='🃏 '+(current?('Carta '+current+' de '+flashCards.length+' · '):'')+graded+' de '+flashCards.length+' avaliadas';
    fundo.disabled=!flashHistory.length;
  };
  fundo.addEventListener('click',function(){
    var last=flashHistory.pop();if(!last)return;
    if(last.prev)progress.srs[last.id]=last.prev;else delete progress.srs[last.id];
    save(progress);
    var card=flashCards[last.index];
    var grade=card&&card.querySelector('.grade'),status=card&&card.querySelector('.srs-status');
    if(grade)grade.hidden=false;
    if(status)status.textContent='↩ Avaliação desfeita. Você pode marcar de novo.';
    window.__pdeFlashUpdate(last.index+1);
  });
  window.__pdeFlashUpdate(0);
}
flashCards.forEach(function(card,cardIndex){
  var btn=card.querySelector('[data-flash]'),grade=card.querySelector('.grade'),status=card.querySelector('.srs-status');
  var front=btn.querySelector('.flash-front'),back=btn.querySelector('.flash-back'),label=btn.querySelector('.flash-label');
  btn.addEventListener('click',function(){
    var showingBack=!back.hidden;
    back.hidden=showingBack;front.hidden=!showingBack;
    label.textContent=showingBack?'Frente — toque para virar':'Verso — toque para voltar';
    btn.setAttribute('aria-expanded',String(!showingBack));
    if(window.__pdeFlashUpdate)window.__pdeFlashUpdate(cardIndex+1);
    if(grade)grade.hidden=showingBack;
    if(!showingBack&&status)status.textContent='Verso: '+back.textContent;
  });
  card.querySelectorAll('[data-grade]').forEach(function(g){
    g.addEventListener('click',function(){
      var id=g.getAttribute('data-card'),now=Date.now();
      flashHistory.push({id:id,index:cardIndex,prev:progress.srs[id]?JSON.parse(JSON.stringify(progress.srs[id])):null});
      var c=progress.srs[id]||{reps:0,interval:0};
      if(g.getAttribute('data-grade')==='good'){
        c.reps=(c.reps||0)+1;
        c.interval=[1,3,7,14,30][Math.min(c.reps-1,4)];
        c.due=now+c.interval*24*60*60*1000;
        if(status)status.textContent='✓ Registrado! Próxima revisão em '+c.interval+(c.interval===1?' dia.':' dias.');
      }else{
        c.reps=0;c.interval=0;c.due=now+10*60*1000;
        if(status)status.textContent='✗ Sem problema: esta carta volta em 10 minutos e aparece no aviso da página inicial.';
      }
      progress.srs[id]=c;
      if(!save(progress)&&status)status.textContent+=' (Este navegador não deixou salvar o progresso.)';
      if(grade)grade.hidden=true;
      if(window.__pdeFlashUpdate)window.__pdeFlashUpdate(cardIndex+1);
    });
  });
});

// Facade de vídeo: youtube-nocookie só após o clique; zero requisição externa antes
document.querySelectorAll('[data-video]').forEach(function(btn){
  btn.addEventListener('click',function(){
    var yt=btn.getAttribute('data-youtube');
    var local=btn.getAttribute('data-local');
    if(yt){
      var f=document.createElement('iframe');
      f.src='https://www.youtube-nocookie.com/embed/'+yt+'?autoplay=1&rel=0';
      f.title=btn.getAttribute('data-title')||'Vídeo da aula';
      f.allow='accelerometer; autoplay; encrypted-media; picture-in-picture';
      f.allowFullscreen=true;f.referrerPolicy='strict-origin-when-cross-origin';
      btn.replaceChildren(f);f.focus();return;
    }
    if(local){
      btn.querySelector('small').textContent='Carregando a aula…';
      var s=document.createElement('script');s.src='/videos-data.js?v=6.2';
      s.onload=function(){
        var v=document.createElement('video');
        v.controls=true;v.autoplay=true;v.playsInline=true;
        v.src=(window.VIDEOS||{})[local]||'';
        btn.replaceChildren(v);v.focus();
      };
      s.onerror=function(){btn.querySelector('small').textContent='Não carregou agora — a transcrição e a explicação escrita estão logo abaixo.';};
      document.head.appendChild(s);return;
    }
    btn.querySelector('small').textContent='Vídeo em breve no canal — a transcrição e a explicação completa estão escritas aqui embaixo.';
  });
});

// Filtro Fundamental × Médio
document.querySelectorAll('[data-level-filter]').forEach(function(btn){
  btn.addEventListener('click',function(){
    var f=btn.getAttribute('data-level-filter');
    document.querySelectorAll('[data-level-filter]').forEach(function(b){b.setAttribute('aria-pressed',String(b===btn));});
    document.querySelectorAll('[data-level]').forEach(function(sec){
      sec.hidden=!(f==='todos'||sec.getAttribute('data-level')===f);
    });
  });
});

// Flashcards salvos (local; sincroniza com a conta quando logado)
progress.saved=progress.saved||{};
function pdeSkeleton(el,label){
  if(!el)return;el.setAttribute('aria-busy','true');
  el.innerHTML='<div class="skeleton" role="status" aria-label="'+label+'"><span></span><span></span><span></span></div><p class="note">'+label+'</p>';
}
function pdeSkeletonDone(el){if(el)el.removeAttribute('aria-busy');}
function renderSaved(){
  document.querySelectorAll('[data-saved-list]').forEach(function(box){
    var ids=Object.keys(progress.saved);
    box.innerHTML='';
    if(!ids.length){box.innerHTML='<p>Você ainda não salvou nenhum flashcard. Na página da matéria, toque em “Salvar flashcard”.</p>';return;}
    ids.forEach(function(id){
      var c=progress.saved[id];
      var div=document.createElement('div');div.className='saveditem';
      var b=document.createElement('b');b.textContent=c.frente;
      var p=document.createElement('p');p.textContent=c.verso;p.hidden=true;
      var row=document.createElement('div');row.className='toolrow';
      var flip=document.createElement('button');flip.type='button';flip.className='toolbtn';flip.textContent='Virar';
      flip.setAttribute('aria-expanded','false');
      flip.addEventListener('click',function(){p.hidden=!p.hidden;flip.setAttribute('aria-expanded',String(!p.hidden));flip.textContent=p.hidden?'Virar':'Esconder';});
      var go=document.createElement('a');go.className='toolbtn';go.href='/materias/'+c.slug+'/';go.textContent='Revisar na matéria';
      var del=document.createElement('button');del.type='button';del.className='toolbtn';del.textContent='✗ Remover';
      del.addEventListener('click',function(){delete progress.saved[id];save(progress);renderSaved();syncSoon();});
      row.appendChild(flip);row.appendChild(go);row.appendChild(del);
      div.appendChild(b);div.appendChild(p);div.appendChild(row);box.appendChild(div);
    });
  });
  document.querySelectorAll('[data-save-card]').forEach(function(btn){
    var saved=!!progress.saved[btn.getAttribute('data-save-card')];
    btn.setAttribute('aria-pressed',String(saved));
    btn.textContent=saved?'★ Salvo — toque para remover':'☆ Salvar flashcard';
  });
}
document.querySelectorAll('[data-save-card]').forEach(function(btn){
  btn.addEventListener('click',function(){
    var id=btn.getAttribute('data-save-card');
    if(progress.saved[id])delete progress.saved[id];
    else progress.saved[id]={slug:btn.getAttribute('data-slug'),frente:btn.getAttribute('data-frente'),verso:btn.getAttribute('data-verso'),ts:Date.now()};
    save(progress);renderSaved();syncSoon();
  });
});
document.querySelectorAll('[data-saved-list]').forEach(function(el){pdeSkeleton(el,'Carregando seus flashcards salvos…');});
setTimeout(function(){renderSaved();document.querySelectorAll('[data-saved-list]').forEach(pdeSkeletonDone);},60);

// Conta (Supabase universal; chave publishable é pública, proteção é RLS na tabela escola_progresso)
var SB_URL='https://kkuvvekrkkmmidrapdsc.supabase.co';
var SB_KEY='sb_publishable_vahbZoIFMgGFxdaX2R4kHA_ivhjIdLs';
var sb=null,sbUser=null,syncTimer=null;
function syncSoon(){if(sbUser){clearTimeout(syncTimer);syncTimer=setTimeout(syncNow,800);}}
function setSync(msg){document.querySelectorAll('[data-sync-status]').forEach(function(el){el.textContent=msg;});}
function syncNow(){
  if(!sb||!sbUser)return Promise.resolve(false);
  return sb.from('escola_progresso').upsert({user_id:sbUser.id,dados:progress,updated_at:new Date().toISOString()})
    .then(function(r){
      if(r.error){setSync('Conta conectada, mas a sincronização ainda não foi ativada no banco (falta rodar o SQL escola_progresso). Seu progresso segue salvo neste aparelho.');return false;}
      setSync('✓ Progresso sincronizado com a sua conta.');return true;
    }).catch(function(){setSync('Sem conexão agora: progresso salvo neste aparelho e sincroniza depois.');return false;});
}
function hasData(d){return d&&((d.saved&&Object.keys(d.saved).length)||(d.srs&&Object.keys(d.srs).length)||(d.quiz&&Object.keys(d.quiz).length));}
function pullRemote(){
  if(!sb||!sbUser)return;
  sb.from('escola_progresso').select('dados').eq('user_id',sbUser.id).maybeSingle().then(function(r){
    if(r.error){setSync('Conta conectada, mas a sincronização ainda não foi ativada no banco (falta rodar o SQL escola_progresso). Seu progresso segue salvo neste aparelho.');return;}
    var remote=r.data&&r.data.dados;
    if(remote&&hasData(remote)&&hasData(progress)){
      var box=document.querySelector('[data-merge]');
      if(box){
        box.hidden=false;
        setSync('Escolha como juntar o progresso deste aparelho com o da conta — nada é sobrescrito sem você decidir.');
        box.querySelectorAll('[data-merge]').forEach(function(btn){
          btn.onclick=function(){
            var mode=btn.getAttribute('data-merge');
            if(mode==='ambos'){
              progress.saved=Object.assign({},remote.saved||{},progress.saved||{});
              progress.srs=Object.assign({},remote.srs||{},progress.srs||{});
              progress.quiz=Object.assign({},remote.quiz||{},progress.quiz||{});
              if(!progress.last&&remote.last)progress.last=remote.last;
            }else if(mode==='conta'){
              progress={v:1,last:remote.last||null,quiz:remote.quiz||{},srs:remote.srs||{},saved:remote.saved||{}};
            }
            save(progress);renderSaved();box.hidden=true;syncNow();
          };
        });
        return;
      }
    }
    if(remote&&hasData(remote)&&!hasData(progress)){
      progress={v:1,last:remote.last||null,quiz:remote.quiz||{},srs:remote.srs||{},saved:remote.saved||{}};
      save(progress);renderSaved();
    }
    syncNow();
  }).catch(function(){});
}
function loadSupabase(){
  return new Promise(function(resolve,reject){
    if(window.supabase)return resolve(window.supabase);
    var s=document.createElement('script');
    s.src='/assets/supabase.min.js?v=6.2';
    s.onload=function(){resolve(window.supabase);};
    s.onerror=reject;
    document.head.appendChild(s);
  });
}
// Retorno à ação após login: links para /conta/ carregam ?next=<caminho atual> (só caminho interno)
function pdeNextValido(n){return (typeof n==='string'&&/^\/[A-Za-z0-9\/_\-]*\/?(#[A-Za-z0-9\-_]+)?$/.test(n)&&n.indexOf('/conta')!==0)?n:null;}
if(location.pathname!=='/conta/'){
  document.querySelectorAll('a[href="/conta/"],a[href="/conta"]').forEach(function(a){
    a.href='/conta/?next='+encodeURIComponent(location.pathname+location.hash);
  });
}
var pdeNext=pdeNextValido(new URLSearchParams(location.search).get('next'));
try{if(pdeNext)sessionStorage.setItem('pde_next',pdeNext);}catch(e){}
if(!pdeNext){try{pdeNext=pdeNextValido(sessionStorage.getItem('pde_next'));}catch(e){}}
// Olho da senha
document.querySelectorAll('input[type="password"]').forEach(function(inp){
  var row=document.createElement('div');row.className='toolrow';
  var eye=document.createElement('button');eye.type='button';eye.className='toolbtn';
  eye.textContent='👁 Mostrar senha';eye.setAttribute('aria-pressed','false');
  eye.setAttribute('aria-label','Mostrar ou ocultar a senha digitada');
  eye.addEventListener('click',function(){
    var show=inp.type==='password';inp.type=show?'text':'password';
    eye.textContent=show?'🙈 Ocultar senha':'👁 Mostrar senha';
    eye.setAttribute('aria-pressed',String(show));inp.focus();
  });
  inp.parentNode.insertBefore(row,inp.nextSibling);row.appendChild(eye);
});
var authArea=document.querySelector('[data-auth-area]');
if(authArea){
  var status=authArea.querySelector('[data-auth-status]');
  if(status){var sk=document.createElement('div');sk.className='skeleton';sk.setAttribute('data-auth-skeleton','');sk.innerHTML='<span></span><span></span>';status.parentNode.insertBefore(sk,status);authArea.setAttribute('aria-busy','true');}
  var forms=authArea.querySelector('[data-auth-forms]');
  var userEl=authArea.querySelector('[data-auth-user]');
  var logged=authArea.querySelector('[data-auth-logged]');
  function showUser(user){
    sbUser=user;
    var skel=authArea.querySelector('[data-auth-skeleton]');if(skel)skel.remove();authArea.removeAttribute('aria-busy');
    if(user){
      status.textContent='✓ Você está conectado.';
      userEl.hidden=false;userEl.textContent='Conta: '+(user.email||'');
      forms.hidden=true;logged.hidden=false;
      pullRemote();
      if(pdeNext){
        status.textContent='✓ Você está conectado. Voltando para onde você estava…';
        var back=document.createElement('a');back.className='toolbtn';back.href=pdeNext;back.textContent='↩ Voltar agora para a página anterior';
        status.parentNode.insertBefore(back,status.nextSibling);
        try{sessionStorage.removeItem('pde_next');}catch(e){}
        setTimeout(function(){location.href=pdeNext;},900);
      }
    }else{
      status.textContent='Você não está conectado. Entre ou crie conta — ou continue sem conta, tudo funciona neste aparelho.';
      userEl.hidden=true;forms.hidden=false;logged.hidden=true;
    }
  }
  loadSupabase().then(function(lib){
    sb=lib.createClient(SB_URL,SB_KEY);
    sb.auth.getSession().then(function(r){showUser(r.data&&r.data.session?r.data.session.user:null);});
    sb.auth.onAuthStateChange(function(_e,session){showUser(session?session.user:null);});
    var g=authArea.querySelector('[data-login-google]');
    if(g)g.addEventListener('click',function(){
      status.textContent='Abrindo o login do Google…';
      sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/conta/'+(pdeNext?'?next='+encodeURIComponent(pdeNext):'')}})
        .then(function(r){if(r.error)status.textContent='✗ Não deu para abrir o Google agora. Confira a internet e tente de novo.';});
    });
    var form=authArea.querySelector('[data-auth-form]');
    if(form)form.addEventListener('submit',function(ev){
      ev.preventDefault();
      var action=(ev.submitter&&ev.submitter.getAttribute('data-auth-action'))||'entrar';
      var email=form.email.value.trim(),senha=form.senha.value;
      status.textContent=action==='criar'?'Criando sua conta…':'Entrando…';
      var call=action==='criar'
        ?sb.auth.signUp({email:email,password:senha,options:{emailRedirectTo:location.origin+'/conta/'+(pdeNext?'?next='+encodeURIComponent(pdeNext):'')}})
        :sb.auth.signInWithPassword({email:email,password:senha});
      call.then(function(r){
        if(r.error){status.textContent='✗ '+(action==='criar'?'Não deu para criar a conta. O e-mail pode já ter conta, ou a senha é curta demais (mínimo 6).':'E-mail ou senha incorretos, ou o e-mail ainda não foi confirmado. Confira e tente de novo.');return;}
        if(action==='criar'&&!(r.data&&r.data.session))status.textContent='✓ Conta criada! Confirme pelo e-mail que enviamos e depois volte aqui para entrar.';
        else status.textContent='✓ Pronto, você entrou.';
      }).catch(function(){status.textContent='✗ Sem conexão agora. Tente de novo em instantes.';});
    });
    var out=authArea.querySelector('[data-logout]');
    if(out)out.addEventListener('click',function(){sb.auth.signOut().then(function(){showUser(null);setSync('Você saiu. O progresso deste aparelho continua aqui.');});});
    var syn=authArea.querySelector('[data-sync-now]');
    if(syn)syn.addEventListener('click',function(){setSync('Sincronizando…');syncNow();});
  }).catch(function(){
    status.textContent='Não carregou o serviço de conta agora. Sem conta, tudo continua funcionando neste aparelho.';
    forms.hidden=false;
  });
}


// Chips de ano/série
document.querySelectorAll('[data-year-chip]').forEach(function(chip){
  chip.addEventListener('click',function(){
    document.querySelectorAll('[data-year-chip]').forEach(function(c){c.setAttribute('aria-pressed',String(c===chip));});
    var note=document.querySelector('[data-year-note]');
    var y=chip.getAttribute('data-year-chip');
    var units=document.querySelectorAll('#unidades .unit');
    var idx=Array.prototype.indexOf.call(document.querySelectorAll('[data-year-chip]'),chip);
    var unit=units.length?units[Math.min(units.length-1,Math.floor(idx/Math.max(1,document.querySelectorAll('[data-year-chip]').length/units.length)))]:null;
    if(note)note.textContent='No '+y+', o foco aqui é: '+(unit?unit.querySelector('b').textContent+' — '+unit.querySelector('p').textContent:'as unidades abaixo')+' Etapa → matéria → ano → unidade, sem ano vazio.';
    if(unit)unit.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'nearest'});
  });
});

// Excluir dados (aparelho + conta, se logado)
document.querySelectorAll('[data-delete-data]').forEach(function(btn){
  btn.addEventListener('click',function(){
    if(!confirm('Excluir seu progresso deste aparelho'+(sbUser?' e da conta':'')+'? Isso não tem volta.'))return;
    progress={v:1,last:null,quiz:{},srs:{},saved:{}};
    try{localStorage.removeItem(KEY);}catch(e){}
    renderSaved();
    if(sb&&sbUser){
      sb.from('escola_progresso').delete().eq('user_id',sbUser.id).then(function(r){
        setSync(r.error?'Progresso deste aparelho excluído. O da conta não pôde ser excluído agora (sincronização ainda não ativada no banco).':'✓ Dados excluídos deste aparelho e da conta.');
      });
    }else setSync('✓ Dados excluídos deste aparelho.');
  });
});


// Modo sala de aula / projeção + impressão + QR
document.querySelectorAll('[data-projection]').forEach(function(btn){
  btn.addEventListener('click',function(){
    var on=document.body.classList.toggle('projection');
    btn.textContent=on?'🖥 Sair do modo sala de aula':'🖥 Modo sala de aula';
    if(on&&document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(function(){});
  });
});
document.addEventListener('keydown',function(e){
  if(!document.body.classList.contains('projection'))return;
  if(e.key==='ArrowDown'||e.key==='PageDown')window.scrollBy({top:innerHeight*0.85,behavior:(matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth')});
  if(e.key==='ArrowUp'||e.key==='PageUp')window.scrollBy({top:-innerHeight*0.85,behavior:(matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth')});
});
document.querySelectorAll('[data-print]').forEach(function(btn){
  btn.addEventListener('click',function(){
    document.body.classList.remove('print-aluno','print-professor');
    document.body.classList.add('print-'+btn.getAttribute('data-print'));if(btn.getAttribute('data-print')==='professor')document.querySelectorAll('details.roteiro,details.gabarito').forEach(function(d){d.open=true;});
    window.print();
  });
});
document.querySelectorAll('[data-qr]').forEach(function(el){
  var s=document.createElement('script');s.src='/assets/qrcode.min.js?v=6.2';
  s.onload=function(){try{new QRCode(el,{text:el.getAttribute('data-qr'),width:132,height:132});}catch(e){}};
  document.head.appendChild(s);
});

// Gamificação individual: pontos e conquistas sem punição
progress.pontos=progress.pontos||0;
document.querySelectorAll('[data-quiz]').forEach(function(form){
  form.addEventListener('submit',function(){
    var chosen=form.querySelector('input[type=radio]:checked');
    if(chosen&&chosen.value===form.getAttribute('data-correct')&&!form.dataset.scored){
      form.dataset.scored='1';progress.pontos+=10;save(progress);
    }
  });
});

// Links antigos de /sala/: código vai pra tela do aluno, matéria pra tela do professor
(function(){try{var p=new URLSearchParams(location.search);
if(location.pathname==='/sala/'&&p.get('sala'))location.replace('/sala/aluno/'+location.search);
else if(location.pathname==='/sala/'&&p.get('materia'))location.replace('/sala/professor/'+location.search);}catch(e){}})();
// Jogo de equipes no projetor + sala com link para alunos
var game=document.querySelector('[data-game]');
if(game){
  var DATA={};try{DATA=JSON.parse(document.getElementById('sala-data').textContent);}catch(e){}
  var params=new URLSearchParams(location.search);
  var selM=document.getElementById('gmateria'),selMode=document.getElementById('gmode'),selT=document.getElementById('gteams');
  if(params.get('materia')&&DATA[params.get('materia')])selM.value=params.get('materia');
  if(params.get('mode'))selMode.value=params.get('mode');
  var stage=game.querySelector('[data-stage]'),board=game.querySelector('[data-scoreboard]'),collective=game.querySelector('[data-collective]');
  var SYMS=['🔵 A','🟠 B','🟣 C','🟢 D','🔴 E','🟡 F'];
  var teams=[],turn=0,round=0,timerInt=null;
  function renderBoard(){
    board.innerHTML='';
    teams.forEach(function(t,i){
      var d=document.createElement('div');d.className='team';
      d.innerHTML=SYMS[i]+' — Equipe '+(i+1)+'<b>'+t+'</b>'+(i===turn?'vez agora':'');
      board.appendChild(d);
    });
    var total=teams.reduce(function(a,b){return a+b;},0);
    collective.textContent=teams.length?('Meta coletiva da turma: '+total+' de '+(teams.length*50)+' pontos. Todo mundo ganha junto — ninguém perde ponto.'):'';
  }
  function award(points){
    teams[turn]+=points;renderBoard();
  }
  function nextTurn(){turn=(turn+1)%teams.length;renderBoard();}
  function startQuiz(mode){
    var d=DATA[selM.value],q=d.quiz,attempts=0,t0=Date.now();
    stage.innerHTML='<h3>Rodada '+(++round)+' — '+d.nome+'</h3><p><b>'+q.pergunta+'</b></p>';
    q.opcoes.forEach(function(o,i){
      var b=document.createElement('button');b.type='button';b.className='opt';
      b.textContent=(i+1)+'. '+o;
      b.onclick=function(){
        if(i===q.correta){
          var secs=Math.max(0,(Date.now()-t0)/1000);
          var pts=attempts===0?10:5;
          award(pts);
          stage.innerHTML='<h3>✓ Correto! +'+pts+' pontos para a Equipe '+(turn+1)+'</h3><p>'+q.feedback+'</p><p class="note">Tempo de discussão: '+secs.toFixed(0)+'s. Fórmula: acerto direto +10; após dica/segunda chance +5; erro nunca tira ponto.</p>';
          var nb=document.createElement('button');nb.className='toolbtn';nb.textContent='Próxima equipe';
          nb.onclick=function(){nextTurn();startQuiz(mode);};stage.appendChild(nb);
        }else{
          attempts++;
          b.disabled=true;b.textContent='✗ '+o+' — tentem de novo, sem perder ponto.';
        }
      };
      stage.appendChild(b);
    });
    var hint=document.createElement('button');hint.className='toolbtn';hint.textContent='💡 Dica (vale +5)';
    hint.onclick=function(){attempts=Math.max(attempts,1);hint.disabled=true;hint.textContent='💡 '+(q.feedback.split('.')[0])+'.';};
    stage.appendChild(hint);
  }
  function startMatch(virada){
    var d=DATA[selM.value],cards=d.flash.slice(0,4);
    var items=[];
    cards.forEach(function(c,i){items.push({t:c.frente,id:i,kind:'frente'});items.push({t:c.verso,id:i,kind:'verso'});});
    items.sort(function(){return Math.random()-0.5;});
    var picked=null,done=0;
    stage.innerHTML='<h3>'+(virada?'Virada de cartas':'Match')+' — '+d.nome+'</h3><p>Ligue cada frente ao seu verso. Equipe '+(turn+1)+' joga; erro não tira ponto.</p>';
    var grid=document.createElement('div');grid.className='matchgrid';
    items.forEach(function(it){
      var b=document.createElement('button');b.type='button';
      b.textContent=virada?'🃏 Virar':it.t;
      b.setAttribute('aria-pressed','false');
      b.onclick=function(){
        if(b.classList.contains('done'))return;
        if(virada)b.textContent=it.t;
        if(!picked){picked={it:it,btn:b};b.setAttribute('aria-pressed','true');return;}
        if(picked.it.id===it.id&&picked.it.kind!==it.kind){
          picked.btn.classList.add('done');b.classList.add('done');
          picked.btn.textContent=picked.it.t;b.textContent=it.t;
          award(10);done++;picked=null;
          if(done===cards.length){
            stage.insertAdjacentHTML('beforeend','<h3>✓ Todas ligadas! Meta coletiva avançou.</h3>');
            var nb=document.createElement('button');nb.className='toolbtn';nb.textContent='Próxima equipe';
            nb.onclick=function(){nextTurn();startMatch(virada);};stage.appendChild(nb);
          }
        }else{
          picked.btn.setAttribute('aria-pressed','false');
          if(virada){var pb=picked.btn;setTimeout(function(){pb.textContent='🃏 Virar';b.textContent='🃏 Virar';},900);}
          picked=null;
        }
      };
      grid.appendChild(b);
    });
    stage.appendChild(grid);
  }
  game.querySelector('[data-game-start]').addEventListener('click',function(){
    var n=Number(selT.value);
    if(teams.length!==n){teams=Array(n).fill(0);turn=0;round=0;}
    renderBoard();
    var mode=selMode.value;
    if(mode==='match')startMatch(false);
    else if(mode==='virada')startMatch(true);
    else startQuiz(mode);
  });
  game.querySelector('[data-game-timer]').addEventListener('click',function(){
    var btn=this;
    if(timerInt){clearInterval(timerInt);timerInt=null;btn.textContent='⏱ Cronômetro 30s';return;}
    var left=30;btn.textContent='⏱ '+left+'s — toque para pausar';
    timerInt=setInterval(function(){
      left--;btn.textContent='⏱ '+left+'s — toque para pausar';
      if(left<=0){clearInterval(timerInt);timerInt=null;btn.textContent='⏱ Tempo! Discutam e respondam';}
    },1000);
  });
  document.addEventListener('keydown',function(e){
    if(/^[1-4]$/.test(e.key)){var opts=stage.querySelectorAll('.opt');var o=opts[Number(e.key)-1];if(o)o.click();}
  });
  renderBoard();
}


// Sala com link: estado real no cliente/broadcast (professor comanda, aluno responde).
// Autoridade no servidor continua dependendo do SQL/função da sala (Samuel) — aqui é prática supervisionada, declarado na tela.
(function(){
  var createBtn=document.querySelector('[data-create-room]');
  if(!createBtn&&!document.querySelector('[data-join-room]'))return;
  var DATA={};try{DATA=JSON.parse(document.getElementById('sala-data').textContent);}catch(e){}
  var params=new URLSearchParams(location.search);
  var status=document.querySelector('[data-room-status]');
  var lobby=document.querySelector('[data-lobby]');
  var players={},results=[],channel=null,sbClient=null;
  var roomCode=params.get('sala')||'',myRole='',myNick='',myId='p'+Math.random().toString(36).slice(2,9),kickedFrom={},joinedAt=0;
  var reconnects=0,reconnectTimer=null,knownBeforeLock={},pausedAt=0;
  var state={status:'aguardando',locked:false,lockedAt:0,round:0,materia:params.get('materia')||'biologia',mode:params.get('mode')||'quiz',startedAt:0,prazo:60};
  try{Object.keys(localStorage).forEach(function(k){if(k.indexOf('pde_sala_')===0){var v=JSON.parse(localStorage.getItem(k)||'{}');if(!v.expira||v.expira<Date.now())localStorage.removeItem(k);}});}catch(e){}
  var BAD=['merda','bosta','caralho','porra','puta','puto','foda','foder','cuzao','cuzão','viado','bicha','piranha','vagabunda','otario','otário','idiota','imbecil','babaca','arrombado','desgracado','desgraçado','fdp','pqp','vsf','krl','xoxota','pinto','rola','buceta','cacete','corno','escroto','nazi','hitler'];
  function nickOk(nick){
    var n=String(nick||'').trim();
    if(n.length<2||n.length>24)return 'Apelido precisa ter de 2 a 24 letras.';
    if(/https?:|www\.|@|\d{3}[.\s]?\d{3}[.\s]?\d{3}[-\s]?\d{2}|\d{4,}[-\s]?\d{4}/.test(n))return 'Sem link, e-mail, telefone ou documento no apelido. Use só um apelido curto.';
    var flat=norm(n).replace(/[@4]/g,'a').replace(/0/g,'o').replace(/1/g,'i').replace(/3/g,'e').replace(/[^a-z]/g,'');
    for(var i=0;i<BAD.length;i++){var w=norm(BAD[i]).replace(/[^a-z]/g,'');if(w&&flat.indexOf(w)>-1)return 'Esse apelido não pode ser usado na sala. Escolha outro, por exemplo seu primeiro nome ou nome de equipe.';}
    return '';
  }
  function setStatus(m){if(status)status.textContent=m;}
  // Palco do aluno (injetado após a caixa de entrar)
  var stage=document.createElement('div');stage.className='progresso';stage.setAttribute('data-student-stage','');stage.setAttribute('aria-live','polite');stage.hidden=true;
  var joinBtnEl=document.querySelector('[data-join-room]');
  if(joinBtnEl){var box=joinBtnEl.closest('.progresso');if(box&&box.parentNode)box.parentNode.insertBefore(stage,box.nextSibling);}
  function myAnswer(){
    try{return JSON.parse(localStorage.getItem('pde_resp_'+roomCode)||'null');}catch(e){return null;}
  }
  function shuffledOptions(q){
    var idx=q.opcoes.map(function(o,i){return i;});
    var seed=0,str=myId+state.round;for(var i=0;i<str.length;i++)seed=(seed*31+str.charCodeAt(i))>>>0;
    for(var j=idx.length-1;j>0;j--){seed=(seed*1103515245+12345)>>>0;var k=seed%(j+1);var t=idx[j];idx[j]=idx[k];idx[k]=t;}
    return idx;
  }
  function renderStudent(){
    if(myRole!=='aluno')return;
    stage.hidden=false;stage.innerHTML='';
    var h=document.createElement('b');stage.appendChild(h);
    var p=document.createElement('p');stage.appendChild(p);
    if(state.status==='aguardando'){h.textContent='⏳ Você entrou na sala '+roomCode;p.textContent='Aguarde o professor iniciar a rodada. A pergunta aparece aqui, sem recarregar.';return;}
    if(state.status==='encerrado'){h.textContent='⏹ Sala encerrada';p.textContent='O professor encerrou a sala. Obrigado por participar!';return;}
    var d=DATA[state.materia];
    if(!d||!d.quiz){h.textContent='Rodada '+state.round;p.textContent='Matéria da rodada não encontrada neste aparelho. Avise o professor.';return;}
    var q=d.quiz,ans=myAnswer(),answered=ans&&ans.round===state.round;
    h.textContent=(state.status==='pausado'?'⏸ Pausado — ':'')+'Rodada '+state.round+' · '+d.nome;
    p.textContent=q.pergunta;
    shuffledOptions(q).forEach(function(orig,pos){
      var b=document.createElement('button');b.type='button';b.className='opt';
      b.textContent=(pos+1)+'. '+q.opcoes[orig];
      if(answered&&ans.choice===orig)b.textContent+=' ← sua resposta';
      b.disabled=answered||state.status!=='rodando';
      b.addEventListener('click',function(){
        if(myAnswer()&&myAnswer().round===state.round)return;
        var secs=state.startedAt?Math.max(0,(Date.now()-state.startedAt)/1000):state.prazo;
        var frac=Math.min(1,secs/state.prazo);
        var pontos=orig===q.correta?Math.round(1000*(0.70+0.30*(1-frac))):0;
        var rec={round:state.round,choice:orig,pontos:pontos,ts:Date.now()};
        try{localStorage.setItem('pde_resp_'+roomCode,JSON.stringify(rec));}catch(e){}
        if(channel)channel.send({type:'broadcast',event:'resposta',payload:{id:myId,apelido:myNick,rodada:state.round,materia:state.materia,pontos:pontos,correta:orig===q.correta,ts:rec.ts}});
        renderStudent();
        setStatus(orig===q.correta?'✓ Resposta enviada: '+pontos+' pontos.':'Resposta enviada. Erro vale 0 e nunca tira ponto.');
      });
      stage.appendChild(b);
    });
    var note=document.createElement('p');note.className='note';
    note.textContent=answered?('✓ Resposta da rodada '+state.round+' registrada ('+ans.pontos+' pontos). Uma resposta por rodada; aguarde o professor avançar.')
      :(state.status==='pausado'?'⏸ O professor pausou: as alternativas estão travadas até ele retomar.':'Toque numa alternativa para responder. Acerto vale até 1000 pontos pelo tempo; erro vale 0.');
    stage.appendChild(note);
  }
  function renderLobby(){
    lobby.innerHTML='';
    var ids=Object.keys(players).filter(function(id){return players[id].role!=='professor';});
    var p=document.createElement('p');
    if(!ids.length){p.textContent='Ninguém entrou ainda. Projete o link/QR.';lobby.appendChild(p);return;}
    var b=document.createElement('b');b.textContent='Na sala ('+ids.length+'): ';p.appendChild(b);lobby.appendChild(p);
    ids.forEach(function(id){
      var row=document.createElement('div');row.className='toolrow';
      var span=document.createElement('span');span.textContent=players[id].nick;row.appendChild(span);
      if(myRole==='professor'){
        var btn=document.createElement('button');btn.type='button';btn.className='toolbtn danger';
        btn.textContent='Remover';btn.setAttribute('aria-label','Remover '+players[id].nick+' da sala');
        btn.addEventListener('click',function(){
          if(channel)channel.send({type:'broadcast',event:'kick',payload:{id:id,reason:'removido'}});
          delete players[id];renderLobby();setStatus('Aluno removido da sala pelo professor.');
        });
        row.appendChild(btn);
      }
      lobby.appendChild(row);
    });
  }
  function renderRoomReport(){
    var box=document.querySelector('[data-room-report]');if(!box)return;
    box.innerHTML='';
    if(!results.length){var e=document.createElement('p');e.className='note';e.textContent='Relatório da sala: ainda sem respostas. Inicie a rodada e as respostas dos alunos aparecem aqui.';box.appendChild(e);return;}
    var total=results.reduce(function(s,r){return s+(Number(r.pontos)||0);},0);
    var max=results.length*1000;
    var p=document.createElement('p');
    p.textContent='Relatório pós-aula: '+results.length+' resposta(s), '+total+' pontos no total, média '+Math.round(total/results.length)+' por resposta, nota da turma '+(max?(total/max*10).toFixed(1).replace('.',','):'0')+'/10. Exporte o CSV anonimizado para guardar sem apelidos.';
    box.appendChild(p);
    var byRound={};results.forEach(function(r){byRound[r.rodada||1]=(byRound[r.rodada||1]||0)+1;});
    var p2=document.createElement('p');p2.className='note';
    p2.textContent='Respostas por rodada: '+Object.keys(byRound).sort().map(function(k){return 'rodada '+k+': '+byRound[k];}).join(' · ');
    box.appendChild(p2);
  }
  function broadcastState(){
    if(channel)channel.send({type:'broadcast',event:'estado',payload:state});
  }
  function applyState(next){
    if(!next)return;
    state=Object.assign({},state,next);
    var lockBtn=document.querySelector('[data-room-control="travar"]');
    if(lockBtn){lockBtn.setAttribute('aria-pressed',String(!!state.locked));lockBtn.textContent=state.locked?'🔓 Destravar entrada':'🔒 Travar entrada';}
    var pauseBtn=document.querySelector('[data-room-control="pausar"]');
    if(pauseBtn)pauseBtn.textContent=state.status==='pausado'?'▶ Retomar':'⏸ Pausar';
    // Efeito real no projetor local: trava/destrava alternativas da rodada
    document.querySelectorAll('[data-stage] .opt').forEach(function(o){
      if(state.status==='pausado'||state.status==='encerrado')o.disabled=true;
      else if(state.status==='rodando'&&o.textContent.indexOf('✗')!==0)o.disabled=false;
    });
    renderStudent();
  }
  function connect(code,role,nick){
    roomCode=code;myRole=role;myNick=nick;
    if(!joinedAt)joinedAt=Date.now();
    pdeSkeleton(lobby,'Conectando à sala '+code+'…');
    if(role==='aluno'){stage.hidden=false;pdeSkeleton(stage,'Entrando na sala '+code+'…');}
    var s=document.createElement('script');s.src='/assets/supabase.min.js?v=6.2';
    s.onload=function(){
      try{
        sbClient=sbClient||window.supabase.createClient(SB_URL,SB_KEY);
        if(channel){try{sbClient.removeChannel(channel);}catch(e){}}
        channel=sbClient.channel('escola-sala-'+code,{config:{presence:{key:myId},broadcast:{self:false}}});
        channel.on('presence',{event:'sync'},function(){
          var st=channel.presenceState();players={};
          Object.keys(st).forEach(function(k){var m=st[k][0]||{};players[k]={nick:m.nick||k,role:m.role||'aluno',joinedAt:m.joinedAt||0};});
          pdeSkeletonDone(lobby);renderLobby();
          if(myRole==='professor'){
            if(state.locked){
              Object.keys(players).forEach(function(id){
                if(players[id].role!=='professor'&&!knownBeforeLock[id]&&players[id].joinedAt>state.lockedAt){
                  channel.send({type:'broadcast',event:'kick',payload:{id:id,reason:'travada'}});
                  delete players[id];renderLobby();
                  setStatus('🔒 Entrada travada: um aluno que tentou entrar agora foi barrado. Destrave para liberar.');
                }
              });
            }else{
              Object.keys(players).forEach(function(id){knownBeforeLock[id]=true;});
            }
            broadcastState();
          }
        });
        channel.on('broadcast',{event:'resposta'},function(msg){
          var p=msg.payload||{};
          if(results.some(function(r){return r.id===p.id&&r.rodada===p.rodada;}))return;
          results.push(p);renderRoomReport();
          setStatus('Resposta recebida de '+(p.apelido||'aluno')+' (rodada '+(p.rodada||1)+'): '+(p.pontos||0)+' pontos.');
        });
        channel.on('broadcast',{event:'kick'},function(msg){
          if(myRole==='aluno'&&msg.payload&&msg.payload.id===myId){
            kickedFrom[code]=true;
            try{channel.untrack();sbClient.removeChannel(channel);}catch(e){}
            channel=null;players={};renderLobby();stage.hidden=true;
            setStatus(msg.payload.reason==='travada'?'🔒 A entrada desta sala está travada pelo professor. Peça para ele destravar e tente de novo.':'Você foi removido desta sala pelo professor.');
            if(msg.payload.reason==='travada')delete kickedFrom[code];
          }
        });
        channel.on('broadcast',{event:'estado'},function(msg){
          if(myRole==='aluno'){
            applyState(msg.payload);
            setStatus({aguardando:'Você está na sala '+code+'. Aguarde o professor iniciar.',rodando:'▶ Rodada '+state.round+' aberta: responda no seu celular.',pausado:'⏸ O professor pausou a rodada.',encerrado:'⏹ Sala encerrada pelo professor. Obrigado por participar!'}[state.status]||'');
          }
        });
        channel.on('broadcast',{event:'pedido-estado'},function(){
          if(myRole==='professor')broadcastState();
        });
        channel.subscribe(function(st){
          if(st==='SUBSCRIBED'){
            reconnects=0;pdeSkeletonDone(lobby);pdeSkeletonDone(stage);
            channel.track({nick:nick||role,role:role,joinedAt:joinedAt,expira:Date.now()+2*60*60*1000});
            if(role==='professor'){setStatus('Sala aberta em tempo real. Alunos podem entrar pelo link.');renderRoomReport();}
            else{setStatus('Você entrou na sala '+code+'. Aguarde o professor começar.');renderStudent();
              channel.send({type:'broadcast',event:'pedido-estado',payload:{id:myId}});}
          }else if(st==='CHANNEL_ERROR'||st==='TIMED_OUT'||st==='CLOSED'){
            scheduleReconnect(code,role,nick);
          }
        });
      }catch(e){scheduleReconnect(code,role,nick);}
    };
    s.onerror=function(){scheduleReconnect(code,role,nick);};
    document.head.appendChild(s);
  }
  function scheduleReconnect(code,role,nick){
    if(kickedFrom[code])return;
    reconnects++;
    if(reconnects>6){
      setStatus('Tempo real não conectou depois de várias tentativas: use o modo projetor/local abaixo, que funciona sem celular de aluno. Toque em entrar/criar de novo para tentar outra vez.');
      pdeSkeletonDone(lobby);pdeSkeletonDone(stage);renderLobby();return;
    }
    var wait=[1000,2000,4000,8000,15000,30000][reconnects-1];
    setStatus('🔄 Conexão da sala caiu. Reconectando… tentativa '+reconnects+' de 6 (sua resposta e seu lugar ficam guardados neste aparelho).');
    clearTimeout(reconnectTimer);
    reconnectTimer=setTimeout(function(){connect(code,role,nick);},wait);
  }
  window.addEventListener('online',function(){
    if(channel&&roomCode&&myRole){setStatus('Internet voltou. Reconectando à sala…');reconnects=0;connect(roomCode,myRole,myNick);}
  });
  window.addEventListener('offline',function(){
    if(roomCode)setStatus('📴 Sem internet agora. Quando voltar, a sala reconecta sozinha e sua resposta continua guardada.');
  });
  if(createBtn)createBtn.addEventListener('click',function(){
    var code=Math.random().toString(36).slice(2,8).toUpperCase();
    var materia=document.getElementById('gmateria').value,mode=document.getElementById('gmode').value;
    state.materia=materia;state.mode=mode;state.status='aguardando';state.round=0;state.locked=false;results=[];knownBeforeLock={};joinedAt=Date.now();
    var link=location.origin+'/sala/aluno/?sala='+code+'&materia='+materia+'&mode='+mode;
    var info=document.querySelector('[data-room-info]');info.hidden=false;
    document.querySelector('[data-room-code]').textContent=code;
    var a=document.querySelector('[data-room-link]');a.href=link;a.textContent=link;
    var qr=document.querySelector('[data-room-qr]');qr.innerHTML='';
    var s=document.createElement('script');s.src='/assets/qrcode.min.js?v=6.2';
    s.onload=function(){try{new QRCode(qr,{text:link,width:320,height:320});}catch(e){}};
    document.head.appendChild(s);
    try{localStorage.setItem('pde_sala_'+code,JSON.stringify({materia:materia,mode:mode,expira:Date.now()+2*60*60*1000}));}catch(e){}
    connect(code,'professor','Professor');
  });
  var copy=document.querySelector('[data-copy-room]');
  if(copy)copy.addEventListener('click',function(){
    var link=document.querySelector('[data-room-link]').href;
    if(navigator.clipboard)navigator.clipboard.writeText(link).then(function(){setStatus('✓ Link copiado.');});
  });
  function downloadCsv(name,rows){
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.map(function(r){return r.join(';');}).join('\n')],{type:'text/csv'}));
    a.download=name;document.body.appendChild(a);a.click();a.remove();
  }
  var exp=document.querySelector('[data-export-results]');
  if(exp)exp.addEventListener('click',function(){
    downloadCsv('resultado-sala.csv',[['apelido','rodada','materia','pontos','correta','quando']].concat(results.map(function(r){return [r.apelido||'',r.rodada||'',r.materia||'',r.pontos||0,r.correta?'sim':'nao',new Date(r.ts||Date.now()).toISOString()];})));
    setStatus(results.length?'✓ Resultado exportado em CSV ('+results.length+' respostas).':'Ainda não há respostas de alunos; exportei a planilha vazia com o cabeçalho.');
  });
  var expAnon=document.querySelector('[data-export-anon]');
  if(expAnon)expAnon.addEventListener('click',function(){
    downloadCsv('resultado-sala-anonimizado.csv',[['participante','rodada','materia','pontos','correta','quando']].concat(results.map(function(r,i){return ['Aluno '+(i+1),r.rodada||'',r.materia||'',r.pontos||0,r.correta?'sim':'nao',new Date(r.ts||Date.now()).toISOString()];})));
    setStatus('✓ Resultado anonimizado exportado: sem apelidos, só Aluno 1, Aluno 2…');
  });
  // Controles do professor com efeito real (cliente + broadcast)
  document.querySelectorAll('[data-room-control]').forEach(function(btn){
    btn.addEventListener('click',function(){
      var action=btn.getAttribute('data-room-control');
      if(myRole!=='professor'&&action!=='travar'){
        setStatus('Crie a sala primeiro: os controles valem para a sala que você abriu neste aparelho.');
        if(!roomCode||myRole==='aluno')return;
      }
      if(action==='iniciar'){
        state.materia=document.getElementById('gmateria').value;state.mode=document.getElementById('gmode').value;
        if(state.status==='encerrado'||state.round===0)state.round=1;
        state.status='rodando';state.startedAt=Date.now();
        var start=document.querySelector('[data-game-start]');if(start)start.click();
        setStatus('▶ Rodada '+state.round+' iniciada: a pergunta abriu no celular dos alunos.');
      }else if(action==='avancar'){
        state.round=(state.round||0)+1;state.status='rodando';state.startedAt=Date.now();
        var start2=document.querySelector('[data-game-start]');if(start2)start2.click();
        setStatus('⏭ Rodada '+state.round+' aberta para os alunos.');
      }else if(action==='pausar'){
        if(state.status==='pausado'){
          state.status='rodando';
          if(pausedAt&&state.startedAt)state.startedAt+=Date.now()-pausedAt;
          pausedAt=0;setStatus('▶ Rodada retomada: alternativas liberadas de novo.');
        }else{
          state.status='pausado';pausedAt=Date.now();
          setStatus('⏸ Pausado: alternativas travadas no projetor e no celular dos alunos.');
        }
      }else if(action==='travar'){
        state.locked=!state.locked;state.lockedAt=state.locked?Date.now():0;
        if(state.locked){knownBeforeLock={};Object.keys(players).forEach(function(id){knownBeforeLock[id]=true;});}
        setStatus(state.locked?'🔒 Entrada travada: quem já está dentro continua; aluno novo é barrado.':'🔓 Entrada liberada para novos alunos.');
      }else if(action==='encerrar'){
        state.status='encerrado';
        results=results.map(function(r,i){return {id:r.id,apelido:'Aluno '+(i+1),rodada:r.rodada,materia:r.materia,pontos:r.pontos,correta:r.correta,ts:r.ts};});
        renderRoomReport();
        setStatus('⏹ Sala encerrada: alunos foram avisados e o resultado foi anonimizado. Exporte o CSV.');
      }
      applyState(state);broadcastState();
    });
  });
  var full=document.querySelector('[data-score-full]');
  if(full)full.addEventListener('click',function(){
    document.body.classList.add('projection');
    if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(function(){});
    var board=document.querySelector('[data-scoreboard]');if(board)board.scrollIntoView();
  });
  var join=document.querySelector('[data-join-room]');
  if(join){
    if(roomCode)document.getElementById('join-code').value=roomCode;
    join.addEventListener('click',function(){
      var code=document.getElementById('join-code').value.trim().toUpperCase();
      var nick=document.getElementById('join-nick').value.trim();
      if(code.length!==6||!nick){setStatus('Confira: o código tem 6 letras e números, e falta um apelido.');return;}
      var err=nickOk(nick);if(err){setStatus(err);return;}
      if(kickedFrom[code]){setStatus('Você foi removido desta sala e não pode voltar a ela.');return;}
      joinedAt=Date.now();reconnects=0;
      connect(code,'aluno',nick);
    });
  }
  renderLobby();renderRoomReport();
})();


// Painel do professor: desempenho, diagnóstico, banco, missões, planejador
(function(){
  var panel=document.querySelector('[data-teacher-panel]');
  if(!panel)return;
  var quiz=progress.quiz||{},saved=progress.saved||{},srs=progress.srs||{};
  var done=Object.keys(quiz),right=done.filter(function(k){return quiz[k].correct;});
  var wrong=done.filter(function(k){return !quiz[k].correct;});
  var due=Object.keys(srs).filter(function(k){return srs[k].due&&srs[k].due<=Date.now();}).length;
  panel.innerHTML='<div class="practice">'
    +'<article><span class="ic">📝</span><b>'+done.length+' quizzes feitos</b><p>'+right.length+' certos neste aparelho.</p></article>'
    +'<article><span class="ic">🎯</span><b>'+(done.length?Math.round(right.length/done.length*100):0)+'% de acerto</b><p>Diagnóstico rápido do aparelho/projetor.</p></article>'
    +'<article><span class="ic">🃏</span><b>'+Object.keys(saved).length+' flashcards salvos</b><p>'+due+' pra revisar hoje.</p></article>'
    +'<article><span class="ic">⭐</span><b>'+(progress.pontos||0)+' pontos</b><p>Gamificação sem punição.</p></article></div>'
    +(wrong.length?'<p style="margin-top:14px"><b>Ensinar de novo:</b> '+wrong.join(', ')+' — volte à explicação e ao exemplo resolvido dessas matérias.</p>'
      :'<p style="margin-top:14px">Nenhum erro registrado ainda. Faça um diagnóstico com o quiz de cada matéria ou uma rodada do jogo de equipes.</p>');
  var missions=document.querySelector('[data-missions]');
  if(missions){
    var ms=[['Primeiro quiz',done.length>=1],['5 flashcards salvos',Object.keys(saved).length>=5],
      ['Revisão em dia',due===0&&Object.keys(srs).length>0],['50 pontos',(progress.pontos||0)>=50]];
    missions.innerHTML=ms.map(function(m){return '<p>'+(m[1]?'✓':'○')+' <b>'+m[0]+'</b>'+(m[1]?' — conquista desbloqueada':' — missão aberta')+'</p>';}).join('');
  }
  var bankEl=document.querySelector('[data-bank]'),bank=[];
  try{bank=JSON.parse(document.getElementById('bank-data').textContent);}catch(e){}
  function renderBank(f){
    var items=bank.filter(function(b){return !f||b.dificuldade===f;}).slice(0,30);
    bankEl.innerHTML='<p class="note">'+bank.length+' itens no banco (mostrando '+items.length+').</p>'
      +items.map(function(b){return '<article class="unit"><span class="tag">'+b.dificuldade+'</span><b>'+b.materia+'</b> <span class="codebadge">'+b.bncc+'</span><p>'+b.pergunta+'</p></article>';}).join('');
  }
  var bf=document.getElementById('bank-filter');
  if(bf){bf.addEventListener('change',function(){renderBank(bf.value);});renderBank('');}
  var plan=document.querySelector('[data-plan]'),ps=document.getElementById('plan-subject');
  function renderPlan(){
    var name=ps.options[ps.selectedIndex].textContent;
    plan.innerHTML='<ol style="margin:12px 0 0 20px;display:grid;gap:8px">'
      +'<li><b>Abertura:</b> pergunta inicial da aula da semana de '+name+'.</li>'
      +'<li><b>Vídeo + pausa</b> para previsão da turma.</li>'
      +'<li><b>Resumo → exemplo resolvido → erro comum</b> na página da matéria.</li>'
      +'<li><b>Prática:</b> quiz com feedback e flashcards salvos.</li>'
      +'<li><b>Equipes:</b> rodada no <a href="/sala/professor/?materia='+ps.value+'">jogo de equipes</a> com meta coletiva.</li>'
      +'<li><b>Fechamento:</b> check de saída e QR para rever em casa.</li></ol>';
  }
  if(ps){ps.addEventListener('change',renderPlan);renderPlan();}
  var exp=document.querySelector('[data-export-report]');
  if(exp)exp.addEventListener('click',function(){
    var rows=[['materia','quiz_correto','quando']].concat(done.map(function(k){return [k,quiz[k].correct?'sim':'nao',new Date(quiz[k].ts).toISOString()];}));
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.map(function(r){return r.join(';');}).join('\n')],{type:'text/csv'}));
    a.download='relatorio-professor.csv';document.body.appendChild(a);a.click();a.remove();
  });
})();


// Seletor aluno/professor/responsável na home
document.querySelectorAll('[data-audience]').forEach(function(btn){
  btn.addEventListener('click',function(){
    document.querySelectorAll('[data-audience]').forEach(function(b){b.setAttribute('aria-pressed',String(b===btn));});
    var note=document.querySelector('[data-audience-note]');
    var msgs={
      aluno:'Aluno: escolha a matéria, assista à aula em giz e pratique com quiz e flashcards — sem precisar de conta.',
      professor:'Professor: abra o painel, projete a aula em modo sala, crie a sala ao vivo com QR e exporte o relatório.',
      responsavel:'Responsável: acompanhe as matérias por etapa, a aula da semana e o progresso salvo — privacidade mínima, sem ranking público.'};
    if(note)note.textContent=msgs[btn.getAttribute('data-audience')];
  });
});


// Relatório pós-aula por habilidade BNCC + tarefa assíncrona + página da tarefa
(function(){
  function csvDownload(name,rows){
    var a=document.createElement('a');a.href=URL.createObjectURL(new Blob([rows.map(function(r){return r.join(';');}).join('\n')],{type:'text/csv'}));
    a.download=name;document.body.appendChild(a);a.click();a.remove();
  }
  var report=document.querySelector('[data-bncc-report]');
  if(report){
    var bank=[];try{bank=JSON.parse(document.getElementById('bank-data').textContent);}catch(e){}
    var bnccBy={};bank.forEach(function(b){bnccBy[b.materia]=b.bncc;});
    var quiz=progress.quiz||{},slugs=Object.keys(quiz);
    if(!slugs.length){
      report.innerHTML='<p>Ainda sem respostas neste aparelho. Rode um diagnóstico ou uma rodada em sala e volte aqui: o relatório mostra, por matéria e código BNCC, onde a turma acerta e o que ensinar de novo.</p>';
    }else{
      report.innerHTML='';
      slugs.forEach(function(s){
        var art=document.createElement('article');art.className='unit';
        var nome=s.charAt(0).toUpperCase()+s.slice(1);
        art.innerHTML='';
        var tag=document.createElement('span');tag.className='tag';tag.textContent=bnccBy[nome]||'BNCC';
        var b=document.createElement('b');b.textContent=' '+nome;
        var p=document.createElement('p');
        p.textContent=quiz[s].correct?'✓ Quiz correto neste aparelho. Habilidade em dia; avance para o próximo tópico.':'✗ Erro registrado. Ensinar de novo: volte ao resumo, ao exemplo resolvido e ao erro comum da página da matéria.';
        art.appendChild(tag);art.appendChild(b);art.appendChild(p);report.appendChild(art);
      });
    }
    var expB=document.querySelector('[data-export-bncc]');
    if(expB)expB.addEventListener('click',function(){
      var rows=[['materia','bncc','resultado','quando','proxima_acao']].concat(slugs.map(function(s){
        var nome=s.charAt(0).toUpperCase()+s.slice(1);
        return [nome,bnccBy[nome]||'',quiz[s].correct?'correto':'erro',new Date(quiz[s].ts).toISOString(),quiz[s].correct?'avancar':'ensinar de novo'];
      }));
      csvDownload('relatorio-pos-aula-bncc.csv',rows);
    });
  }
  var hwBtn=document.querySelector('[data-create-homework]');
  if(hwBtn){
    hwBtn.addEventListener('click',function(){
      var materia=document.getElementById('hw-subject').value;
      var hours=Number(document.getElementById('hw-hours').value);
      var exp=Date.now()+hours*60*60*1000;
      var code=Math.random().toString(36).slice(2,8).toUpperCase();
      var link=location.origin+'/tarefa/?materia='+materia+'&exp='+exp+'&code='+code;
      var info=document.querySelector('[data-homework-info]');info.hidden=false;
      var a=document.querySelector('[data-homework-link]');a.href=link;a.textContent=link;
      var qr=document.querySelector('[data-homework-qr]');qr.innerHTML='';
      var s=document.createElement('script');s.src='/assets/qrcode.min.js?v=6.2';
      s.onload=function(){try{new QRCode(qr,{text:link,width:320,height:320});}catch(e){}};
      document.head.appendChild(s);
      var st=document.querySelector('[data-homework-status]');
      if(st)st.textContent='✓ Tarefa criada. Vale até '+new Date(exp).toLocaleString('pt-BR')+'; depois disso o link expira. Aluno faz sem login e mostra o código de conclusão.';
      var copy=document.querySelector('[data-copy-homework]');
      if(copy)copy.onclick=function(){if(navigator.clipboard)navigator.clipboard.writeText(link).then(function(){if(st)st.textContent='✓ Link da tarefa copiado.';});};
    });
  }
  var hw=document.querySelector('[data-homework]');
  if(hw){
    var params=new URLSearchParams(location.search);
    var materia=params.get('materia')||'',exp=Number(params.get('exp')||0),code=params.get('code')||'';
    var data={};try{data=JSON.parse(document.getElementById('sala-data').textContent);}catch(e){}
    var m=data[materia];
    hw.innerHTML='';
    function para(t){var p=document.createElement('p');p.textContent=t;hw.appendChild(p);return p;}
    if(!m){para('Este link de tarefa não traz uma matéria válida. Peça um link novo ao professor.');return;}
    if(exp&&Date.now()>exp){para('⏰ Esta tarefa expirou em '+new Date(exp).toLocaleString('pt-BR')+'. Peça um link novo ao professor.');return;}
    var h=document.createElement('h2');h.textContent=m.nome+(m.bncc?' · '+m.bncc:'');hw.appendChild(h);
    para('Sem login: responda o quiz, vire os flashcards e mostre o código de conclusão ao professor.'+(exp?' Prazo: '+new Date(exp).toLocaleString('pt-BR')+'.':''));
    var form=document.createElement('form');form.className='quiz';
    var fs=document.createElement('fieldset');
    var lg=document.createElement('legend');lg.textContent='🧪 '+m.quiz.pergunta;fs.appendChild(lg);
    m.quiz.opcoes.forEach(function(op,i){
      var lab=document.createElement('label');lab.className='opt';
      var inp=document.createElement('input');inp.type='radio';inp.name='hw-q';inp.value=i;
      lab.appendChild(inp);lab.appendChild(document.createTextNode(' '+op));fs.appendChild(lab);
    });
    var btn=document.createElement('button');btn.className='btn';btn.type='submit';btn.textContent='Concluir tarefa';fs.appendChild(btn);
    var out=document.createElement('p');out.className='feedback';out.setAttribute('role','status');out.setAttribute('aria-live','polite');fs.appendChild(out);
    form.appendChild(fs);hw.appendChild(form);
    var fh=document.createElement('h2');fh.textContent='Flashcards para revisar';hw.appendChild(fh);
    (m.flash||[]).forEach(function(f){
      var d=document.createElement('details');d.className='roteiro';
      var sm=document.createElement('summary');sm.textContent=f.frente;
      var p=document.createElement('p');p.textContent=f.verso;
      d.appendChild(sm);d.appendChild(p);hw.appendChild(d);
    });
    form.addEventListener('submit',function(ev){
      ev.preventDefault();
      var chosen=form.querySelector('input[name=hw-q]:checked');
      if(!chosen){out.textContent='Escolha uma alternativa primeiro.';return;}
      var ok=Number(chosen.value)===m.quiz.correta;
      var done='PDE-'+(code||'TAREFA')+'-'+(ok?'OK':'REVISAR');
      out.textContent=(ok?'✓ Correto! ':'✗ Ainda não. ')+m.quiz.feedback+' Código de conclusão: '+done;
      progress.quiz[materia]={correct:ok,ts:Date.now()};save(progress);
    });
  }
})();

})();

/* banner offline + clique duplo */
(function(){function b(){var e=document.querySelector('[data-offline-banner]');if(!navigator.onLine){if(!e){e=document.createElement('p');e.setAttribute('data-offline-banner','');e.setAttribute('role','status');e.style.cssText='position:fixed;left:12px;right:12px;bottom:12px;z-index:99;background:#17211b;color:#fff;padding:14px;border-radius:14px;font-weight:700';e.textContent='Sem internet agora. O que você já abriu continua aqui; suas respostas ficam salvas neste aparelho.';document.body.appendChild(e);}}else if(e){e.remove();}}window.addEventListener('offline',b);window.addEventListener('online',b);b();document.addEventListener('click',function(ev){var t=ev.target.closest('button');if(!t||t.disabled)return;if(t.dataset.busy){ev.preventDefault();ev.stopPropagation();return;}t.dataset.busy='1';setTimeout(function(){delete t.dataset.busy;},1200);},true);})();
