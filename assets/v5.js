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
        progress={v:1,last:d.last||null,quiz:d.quiz||{},srs:d.srs||{},saved:d.saved||{},pontos:d.pontos||0,professor:d.professor||null};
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

// Busca rápida local com sugestões: recentes + populares ao focar, ranking
// (título começando > título contendo > palavra-chave) e teclado ↑↓/Enter/Esc.
document.querySelectorAll('[data-search]').forEach(function(input){
  var list=input.closest('.searchbox').querySelector('[data-search-results]');
  var index=[],indexLoading=false,indexErro=false;
  function ensureIndex(){
    if(index.length||indexLoading)return;
    indexLoading=true;
    fetch('/assets/search-index.json?v=6.7').then(function(r){if(!r.ok)throw new Error('idx');return r.json();})
    .then(function(d){index=Array.isArray(d)?d:[];indexLoading=false;if(input.value.trim().length>=2)buscar();})
    .catch(function(){indexLoading=false;indexErro=true;
      list.innerHTML='';var li=document.createElement('li');li.className='noresult';
      li.textContent='A busca não carregou agora. Confira a internet e tente de novo.';
      var b=document.createElement('button');b.type='button';b.className='suggest-item';b.textContent='Tentar de novo';
      b.addEventListener('click',function(){indexErro=false;ensureIndex();input.focus();});
      li.appendChild(document.createElement('br'));li.appendChild(b);list.appendChild(li);});
  }
  var POPULARES=['fotossíntese','porcentagem','sujeito e predicado','tabela periódica','Profa. Júlia'];
  function recentes(){
    try{var r=JSON.parse(localStorage.getItem('pde_buscas')||'[]');return Array.isArray(r)?r.slice(0,5):[];}catch(e){return[];}
  }
  function guardar(q){
    try{
      var r=recentes().filter(function(x){return norm(x)!==norm(q);});
      r.unshift(q);localStorage.setItem('pde_buscas',JSON.stringify(r.slice(0,5)));
    }catch(e){}
  }
  function renderSugestoes(){
    list.innerHTML='';
    var rec=recentes();
    var termos=rec.concat(POPULARES.filter(function(t){
      return !rec.some(function(r){return norm(r)===norm(t);});
    })).slice(0,6);
    var head=document.createElement('li');head.className='noresult';
    head.textContent=rec.length?'Suas buscas recentes e sugestões:':'Sugestões para começar:';
    list.appendChild(head);
    termos.forEach(function(t){
      var li=document.createElement('li'),b=document.createElement('button');
      b.type='button';b.className='suggest-item';
      b.textContent=(rec.indexOf(t)>-1?'↩ ':'✦ ')+t;
      b.addEventListener('click',function(){input.value=t;buscar();input.focus();});
      li.appendChild(b);list.appendChild(li);
    });
  }
  function buscar(){
    var q=norm(input.value.trim());
    list.innerHTML='';
    if(q.length<2){renderSugestoes();return;}
    var hits=index.map(function(e){
      var t=norm(e.t),k=norm(e.k),score=-1;
      if(t.indexOf(q)===0)score=3;else if(t.indexOf(q)>-1)score=2;else if(k.indexOf(q)>-1)score=1;
      return {e:e,score:score};
    }).filter(function(h){return h.score>0;})
      .sort(function(a,b){return b.score-a.score;}).slice(0,8);
    if(!hits.length){
      // Correção de erro: distância de edição pequena numa palavra do título
      // (ex.: "fotocintese", "matematca", "biologa" acham a matéria certa).
      function dist(a,b){
        var m=a.length,n=b.length,dp=[],i,j;
        for(i=0;i<=m;i++){dp[i]=[i];}
        for(j=0;j<=n;j++){dp[0][j]=j;}
        for(i=1;i<=m;i++)for(j=1;j<=n;j++){
          dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
        }
        return dp[m][n];
      }
      var tol=q.length>6?2:1;
      var perto=index.map(function(e){
        var palavras=norm(e.t).split(/[^a-z0-9]+/).filter(Boolean);
        var melhor=99;
        palavras.forEach(function(w){
          if(Math.abs(w.length-q.length)<=tol)melhor=Math.min(melhor,dist(q,w));
        });
        return {e:e,d:melhor};
      }).filter(function(h){return h.d<=tol;})
        .sort(function(a,b){return a.d-b.d;}).slice(0,4);
      var li=document.createElement('li');li.className='noresult';
      li.textContent=perto.length
        ? 'Nada exato para "'+input.value.trim()+'". Você quis dizer:'
        : 'Nada encontrado para "'+input.value.trim()+'". Tente o nome da matéria ou do tema — ou toque numa sugestão acima.';
      list.appendChild(li);
      perto.forEach(function(h){
        var li2=document.createElement('li'),a=document.createElement('a');
        a.href=h.e.u;a.textContent='✦ '+h.e.t;
        li2.appendChild(a);list.appendChild(li2);
      });
      return;
    }
    hits.forEach(function(h){
      var li=document.createElement('li'),a=document.createElement('a');
      a.href=h.e.u;a.textContent=h.e.t;
      a.addEventListener('click',function(){guardar(input.value.trim());});
      li.appendChild(a);list.appendChild(li);
    });
  }
  input.addEventListener('input',function(){ensureIndex();buscar();});
  input.addEventListener('focus',function(){ensureIndex();if(input.value.trim().length<2)renderSugestoes();});
  input.addEventListener('keydown',function(ev){
    var links=list.querySelectorAll('a,.suggest-item');
    if(ev.key==='Escape'){list.innerHTML='';input.blur();return;}
    if(!links.length)return;
    if(ev.key==='ArrowDown'){ev.preventDefault();links[0].focus();}
    else if(ev.key==='Enter'){
      var first=list.querySelector('a');
      if(first){ev.preventDefault();guardar(input.value.trim());location.href=first.href;}
    }
  });
  list.addEventListener('keydown',function(ev){
    var items=Array.prototype.slice.call(list.querySelectorAll('a,.suggest-item'));
    var i=items.indexOf(document.activeElement);
    if(i<0)return;
    if(ev.key==='ArrowDown'&&items[i+1]){ev.preventDefault();items[i+1].focus();}
    else if(ev.key==='ArrowUp'){ev.preventDefault();(items[i-1]||input).focus();}
    else if(ev.key==='Escape'){list.innerHTML='';input.focus();}
  });
  var box=input.closest('.searchbox');
  box.querySelectorAll('[data-suggest]').forEach(function(b){
    b.addEventListener('click',function(){input.value=b.getAttribute('data-suggest');buscar();input.focus();});
  });
});

// Busca na navbar: lupa abre o campo no celular; "/" foca no PC
(function(){
  var toggle=document.querySelector('[data-search-toggle]'),panel=document.querySelector('[data-search-panel]'),
      input=document.getElementById('busca-nav'),close=document.querySelector('[data-search-close]');
  if(!toggle||!panel||!input)return;
  function abrir(){panel.classList.add('open');toggle.setAttribute('aria-expanded','true');input.focus();}
  function fechar(){panel.classList.remove('open');toggle.setAttribute('aria-expanded','false');
    var r=panel.querySelector('[data-search-results]');if(r)r.innerHTML='';}
  toggle.addEventListener('click',function(){panel.classList.contains('open')?fechar():abrir();});
  if(close)close.addEventListener('click',function(){fechar();toggle.focus();});
  document.addEventListener('click',function(ev){
    if(panel.classList.contains('open')&&!ev.target.closest('.navsearch'))fechar();
  });
  document.addEventListener('keydown',function(ev){
    if(ev.key==='Escape'&&panel.classList.contains('open')){fechar();toggle.focus();}
    if(ev.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){
      ev.preventDefault();
      if(getComputedStyle(toggle).display!=='none')abrir();else input.focus();
    }
  });
})();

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
      progress={v:1,last:d.last||null,quiz:d.quiz||{},srs:d.srs||{},saved:d.saved||{},pontos:d.pontos||0,professor:d.professor||null};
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
      var s=document.createElement('script');s.src='/videos-data.js?v=6.4';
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
function hasData(d){return d&&((d.saved&&Object.keys(d.saved).length)||(d.srs&&Object.keys(d.srs).length)||(d.quiz&&Object.keys(d.quiz).length)||(d.professor&&(d.professor.nome||(d.professor.materias&&d.professor.materias.length)||(d.professor.flashcards&&d.professor.flashcards.length)||(d.professor.referencias&&d.professor.referencias.length))));}
function mergeProf(local,remote){
  if(!remote)return local||null;if(!local)return remote;
  var out=(local.updatedAt||0)>=(remote.updatedAt||0)?Object.assign({},remote,local):Object.assign({},local,remote);
  ['flashcards','referencias','trilhas'].forEach(function(k){
    var byId={};
    (remote[k]||[]).concat(local[k]||[]).forEach(function(item){
      if(!item||!item.id)return;
      var cur=byId[item.id];
      if(!cur||(item.updatedAt||item.ts||0)>=(cur.updatedAt||cur.ts||0))byId[item.id]=item;
    });
    out[k]=Object.keys(byId).map(function(id){return byId[id];});
  });
  var ex={};
  ['materiais','listas','planos','glossario','checklists','enquetes'].forEach(function(k){
    var byId={};
    (((remote.extras||{})[k])||[]).concat(((local.extras||{})[k])||[]).forEach(function(item){
      if(!item||!item.id)return;
      var cur=byId[item.id];
      if(!cur||(item.updatedAt||item.ts||0)>=(cur.updatedAt||cur.ts||0))byId[item.id]=item;
    });
    ex[k]=Object.keys(byId).map(function(id){return byId[id];});
  });
  out.extras=ex;
  return out;
}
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
              progress.professor=mergeProf(progress.professor,remote.professor);
            }else if(mode==='conta'){
              progress={v:1,last:remote.last||null,quiz:remote.quiz||{},srs:remote.srs||{},saved:remote.saved||{},pontos:remote.pontos||0,professor:remote.professor||null};
            }
            save(progress);renderSaved();box.hidden=true;syncNow();
          };
        });
        return;
      }
    }
    if(remote&&hasData(remote)&&!hasData(progress)){
      progress={v:1,last:remote.last||null,quiz:remote.quiz||{},srs:remote.srs||{},saved:remote.saved||{},pontos:remote.pontos||0,professor:remote.professor||null};
      save(progress);renderSaved();
    }
    syncNow();
  }).catch(function(){});
}
function loadSupabase(){
  return new Promise(function(resolve,reject){
    if(window.supabase)return resolve(window.supabase);
    var s=document.createElement('script');
    s.src='/assets/supabase.min.js?v=6.7';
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
        (function volta(){
          var mb=document.querySelector('[data-merge]');
          if(mb&&!mb.hidden){setTimeout(volta,1500);return;}
          location.href=pdeNext;
        })();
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
  var s=document.createElement('script');s.src='/assets/qrcode.min.js?v=6.7';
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
    var s=document.createElement('script');s.src='/assets/supabase.min.js?v=6.7';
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
    var s=document.createElement('script');s.src='/assets/qrcode.min.js?v=6.7';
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
      var s=document.createElement('script');s.src='/assets/qrcode.min.js?v=6.7';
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

// Perfil do professor: matérias lecionadas, painel temático, flashcards e referências próprios.
// Fica em progress.professor (sincroniza na mesma linha escola_progresso, RLS dono-só; privado).
function profGet(){
  var p=progress.professor;
  if(!p||typeof p!=='object')p={};
  p.nome=p.nome||'';p.escola=p.escola||'';p.bio=p.bio||'';p.foto=p.foto||'';
  p.materias=Array.isArray(p.materias)?p.materias:[];
  p.materiaAtiva=p.materiaAtiva||p.materias[0]||'';
  p.flashcards=Array.isArray(p.flashcards)?p.flashcards:[];
  p.referencias=Array.isArray(p.referencias)?p.referencias:[];
  progress.professor=p;return p;
}
function profSizeOk(){
  try{return JSON.stringify(progress).length<240000;}catch(e){return false;}
}
function profSave(fb,msg){
  if(!profSizeOk()){if(fb)fb.textContent='✗ Seu conteúdo ficou grande demais para sincronizar (limite da conta). Exclua cartas/referências antigas ou troque a foto por uma menor — nada foi apagado.';return false;}
  if(!save(progress)){if(fb)fb.textContent='✗ Este navegador não deixou salvar. Libere espaço e tente de novo.';return false;}
  if(fb)fb.textContent=msg||'✓ Salvo neste aparelho'+(sbUser?' e sincronizando com a conta.':'. Entre na conta para sincronizar.');
  syncSoon();return true;
}
function profId(){return 'p'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);}
var PROF_NOMES={portugues:'Português',matematica:'Matemática',ingles:'Inglês',arte:'Arte','educacao-fisica':'Educação Física',computacao:'Computação',ciencias:'Ciências',biologia:'Biologia',fisica:'Física',quimica:'Química',historia:'História',geografia:'Geografia',filosofia:'Filosofia',sociologia:'Sociologia','ensino-religioso':'Ensino Religioso'};
// Editor do perfil em /conta/
(function(){
  var form=document.querySelector('[data-prof-form]');if(!form)return;
  var p=profGet();
  var nome=document.getElementById('prof-nome'),escola=document.getElementById('prof-escola'),
      bio=document.getElementById('prof-bio'),foto=document.getElementById('prof-foto'),
      ativa=document.getElementById('prof-ativa'),fb=document.querySelector('[data-prof-feedback]');
  nome.value=p.nome;escola.value=p.escola;bio.value=p.bio;
  form.querySelectorAll('input[name=prof-materia]').forEach(function(c){c.checked=p.materias.indexOf(c.value)>-1;});
  function preview(){
    var sel=Array.prototype.filter.call(form.querySelectorAll('input[name=prof-materia]:checked'),function(c){return c.value;}).map(function(c){return c.value;});
    ativa.innerHTML='';
    sel.forEach(function(s){var o=document.createElement('option');o.value=s;o.textContent=PROF_NOMES[s]||s;ativa.appendChild(o);});
    if(sel.indexOf(p.materiaAtiva)>-1)ativa.value=p.materiaAtiva;
    var box=document.querySelector('[data-prof-preview]');
    var old=box.querySelector('img.prof-foto');if(old)old.remove();
    if(p.foto){var img=document.createElement('img');img.className='prof-foto';img.alt='';img.src=p.foto;box.insertBefore(img,box.firstChild);}
    document.querySelector('[data-prof-preview-nome]').textContent=nome.value.trim()||'Seu nome de professor(a)';
    var sub=[];
    if(sel.length)sub.push('Leciona: '+sel.map(function(s){return PROF_NOMES[s]||s;}).join(', '));
    if(escola.value.trim())sub.push(escola.value.trim());
    if(bio.value.trim())sub.push(bio.value.trim());
    document.querySelector('[data-prof-preview-sub]').textContent=sub.join(' · ')||'Escolha suas matérias abaixo para tematizar o painel.';
  }
  form.addEventListener('input',preview);
  foto.addEventListener('change',function(){
    var f=foto.files&&foto.files[0];if(!f)return;
    if(!/^image\/(jpeg|png|webp)$/.test(f.type)){fb.textContent='✗ Escolha uma foto JPG, PNG ou WebP.';foto.value='';return;}
    var url=URL.createObjectURL(f),img=new Image();
    img.onload=function(){
      URL.revokeObjectURL(url);
      var lado=Math.min(img.naturalWidth,img.naturalHeight),c=document.createElement('canvas');
      c.width=256;c.height=256;
      c.getContext('2d').drawImage(img,(img.naturalWidth-lado)/2,(img.naturalHeight-lado)/2,lado,lado,0,0,256,256);
      var data=c.toDataURL('image/jpeg',0.82);
      if(data.length>60000)data=c.toDataURL('image/jpeg',0.6);
      if(data.length>60000){fb.textContent='✗ Essa foto ficou grande demais mesmo reduzida. Tente outra.';return;}
      p.foto=data;preview();fb.textContent='Foto pronta. Toque em “Salvar meu perfil” para guardar.';
    };
    img.onerror=function(){URL.revokeObjectURL(url);fb.textContent='✗ Não deu para ler essa imagem.';};
    img.src=url;
  });
  var remover=document.querySelector('[data-prof-foto-remover]');
  if(remover)remover.addEventListener('click',function(){p.foto='';foto.value='';preview();});
  form.addEventListener('submit',function(ev){
    ev.preventDefault();
    var sel=Array.prototype.map.call(form.querySelectorAll('input[name=prof-materia]:checked'),function(c){return c.value;});
    if(!sel.length){fb.textContent='✗ Escolha pelo menos uma matéria que você leciona.';return;}
    p.nome=nome.value.trim().slice(0,80);p.escola=escola.value.trim().slice(0,100);p.bio=bio.value.trim().slice(0,280);
    p.materias=sel;p.materiaAtiva=sel.indexOf(ativa.value)>-1?ativa.value:sel[0];p.updatedAt=Date.now();
    if(profSave(fb,'✓ Perfil salvo. O painel já está temático de '+(PROF_NOMES[p.materiaAtiva]||p.materiaAtiva)+'.'))preview();
  });
  preview();
})();
// Painel temático + conteúdo próprio em /professor/
(function(){
  var header=document.querySelector('[data-prof-header]');if(!header)return;
  var p=profGet(),temas={};
  try{temas=JSON.parse(document.getElementById('prof-temas').textContent);}catch(e){}
  function aplicarTema(){
    var t=temas[p.materiaAtiva];if(!t)return;
    document.body.style.background=t.bg;
    document.documentElement.style.setProperty('--primary',t.primary);
    document.documentElement.style.setProperty('--ink2',t.ink);
    var old=document.querySelector('.decor[data-prof-decor]');if(old)old.remove();
    var decor=document.createElement('div');decor.className='decor';decor.setAttribute('data-prof-decor','');decor.setAttribute('aria-hidden','true');
    (t.decor||[]).forEach(function(s,i){
      var sp=document.createElement('span');sp.textContent=s;
      sp.style.left=((i*67)%88+2)+'%';sp.style.top=((i*113)%94+2)+'%';
      sp.style.fontSize=(24+(i%4)*13)+'px';sp.style.transform='rotate('+((i*37)%44-22)+'deg)';
      decor.appendChild(sp);
    });
    document.body.insertBefore(decor,document.body.firstChild);
  }
  function renderHeader(){
    var old=header.querySelector('img.prof-foto');if(old)old.remove();
    if(p.foto){var img=document.createElement('img');img.className='prof-foto';img.alt='';img.src=p.foto;header.insertBefore(img,header.firstChild);}
    document.querySelector('[data-prof-nome]').textContent=p.nome?(tSimbolo()+' '+p.nome):'Seu painel de professor(a)';
    var sub=[];
    if(p.materiaAtiva)sub.push('Painel temático de '+(PROF_NOMES[p.materiaAtiva]||p.materiaAtiva));
    if(p.escola)sub.push(p.escola);
    if(p.bio)sub.push(p.bio);
    document.querySelector('[data-prof-sub]').textContent=sub.join(' · ')||'Complete seu perfil na conta e escolha as matérias que você leciona: o painel fica temático da matéria em destaque.';
    var chips=document.querySelector('[data-prof-materias]');chips.innerHTML='';
    p.materias.forEach(function(s){
      var b=document.createElement('button');b.type='button';b.className='chip';
      b.textContent=((temas[s]&&temas[s].simbolo)||'')+' '+(PROF_NOMES[s]||s);
      b.setAttribute('aria-pressed',String(s===p.materiaAtiva));
      b.addEventListener('click',function(){
        p.materiaAtiva=s;p.updatedAt=Date.now();profSave(null);
        aplicarTema();renderHeader();renderCards();renderRefs();syncSelects();
      });
      chips.appendChild(b);
    });
    if(!p.materias.length){
      var a=document.createElement('a');a.className='chip';a.href='/conta/';
      a.textContent='Escolher minhas matérias na conta →';chips.appendChild(a);
    }
  }
  function tSimbolo(){return (temas[p.materiaAtiva]&&temas[p.materiaAtiva].simbolo)||'👩‍🏫';}
  function syncSelects(){
    ['pc-materia','pr-materia'].forEach(function(id){
      var sel=document.getElementById(id);
      if(sel&&p.materiaAtiva)sel.value=p.materiaAtiva;
    });
  }
  function vivos(lista){return lista.filter(function(x){return !x.deletedAt;});}
  function renderCards(){
    var box=document.querySelector('[data-prof-cards]');box.innerHTML='';
    var lista=vivos(p.flashcards).filter(function(c){return !p.materiaAtiva||c.materia===p.materiaAtiva;});
    if(!lista.length){var e=document.createElement('p');e.className='note';
      e.textContent='Nenhum flashcard seu em '+(PROF_NOMES[p.materiaAtiva]||'matéria nenhuma ainda')+'. Adicione o primeiro no formulário acima.';box.appendChild(e);return;}
    lista.slice().reverse().forEach(function(c){
      var div=document.createElement('div');div.className='ownitem';
      var tag=document.createElement('span');tag.className='chip';tag.textContent='Meu flashcard · '+(PROF_NOMES[c.materia]||c.materia);
      var b=document.createElement('b');b.textContent=c.frente;
      var verso=document.createElement('p');verso.textContent=c.verso;verso.hidden=true;
      var row=document.createElement('div');row.className='toolrow';
      var flip=document.createElement('button');flip.type='button';flip.className='toolbtn';flip.textContent='Virar';
      flip.setAttribute('aria-expanded','false');
      flip.addEventListener('click',function(){verso.hidden=!verso.hidden;flip.setAttribute('aria-expanded',String(!verso.hidden));flip.textContent=verso.hidden?'Virar':'Esconder';});
      var saveBtn=document.createElement('button');saveBtn.type='button';saveBtn.className='toolbtn';
      var sid='prof:'+c.id;
      function paintSave(){saveBtn.textContent=progress.saved[sid]?'★ Nos meus salvos':'☆ Salvar para revisar';saveBtn.setAttribute('aria-pressed',String(!!progress.saved[sid]));}
      paintSave();
      saveBtn.addEventListener('click',function(){
        if(progress.saved[sid])delete progress.saved[sid];
        else progress.saved[sid]={slug:c.materia,frente:c.frente,verso:c.verso,ts:Date.now()};
        profSave(null);renderSaved();paintSave();
      });
      var del=document.createElement('button');del.type='button';del.className='toolbtn';del.textContent='✗ Excluir';
      del.addEventListener('click',function(){c.deletedAt=Date.now();c.updatedAt=Date.now();profSave(null);renderCards();});
      var rev=document.createElement('button');rev.type='button';rev.className='toolbtn';
      function paintRev(){rev.textContent=c.revisao==='em_revisao'?'⏳ Em revisão para publicar':'Solicitar revisão para publicar';rev.setAttribute('aria-pressed',String(c.revisao==='em_revisao'));}
      paintRev();
      rev.addEventListener('click',function(){c.revisao=c.revisao==='em_revisao'?null:'em_revisao';c.updatedAt=Date.now();profSave(null);paintRev();});
      var dup=document.createElement('button');dup.type='button';dup.className='toolbtn';dup.textContent='Duplicar / adaptar';
      dup.addEventListener('click',function(){var cp=JSON.parse(JSON.stringify(c));cp.id=profId();cp.frente=(c.frente+' (cópia)').slice(0,300);cp.ts=Date.now();cp.updatedAt=Date.now();delete cp.deletedAt;delete cp.revisao;p.flashcards.push(cp);profSave(null);renderCards();});
      row.appendChild(flip);row.appendChild(saveBtn);row.appendChild(dup);row.appendChild(rev);row.appendChild(del);
      div.appendChild(tag);div.appendChild(document.createElement('br'));div.appendChild(b);div.appendChild(verso);div.appendChild(row);
      box.appendChild(div);
    });
  }
  function renderRefs(){
    var box=document.querySelector('[data-prof-refs]');box.innerHTML='';
    var lista=vivos(p.referencias).filter(function(r){return !p.materiaAtiva||r.materia===p.materiaAtiva;});
    if(!lista.length){var e=document.createElement('p');e.className='note';
      e.textContent='Nenhuma referência sua em '+(PROF_NOMES[p.materiaAtiva]||'matéria nenhuma ainda')+'. Adicione a primeira no formulário acima.';box.appendChild(e);return;}
    lista.slice().reverse().forEach(function(r){
      var div=document.createElement('div');div.className='ownitem';
      var tag=document.createElement('span');tag.className='chip';tag.textContent='Minha referência · '+(PROF_NOMES[r.materia]||r.materia);
      var b=document.createElement('b');b.textContent=r.titulo;
      var nota=document.createElement('p');nota.textContent=r.nota||'';
      var row=document.createElement('div');row.className='toolrow';
      var a=document.createElement('a');a.className='toolbtn';a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';
      var host='';try{host=new URL(r.url).hostname;}catch(e){}
      a.textContent='Abrir referência'+(host?' ('+host+')':'')+' ↗';
      var del=document.createElement('button');del.type='button';del.className='toolbtn';del.textContent='✗ Excluir';
      del.addEventListener('click',function(){r.deletedAt=Date.now();r.updatedAt=Date.now();profSave(null);renderRefs();});
      var rev2=document.createElement('button');rev2.type='button';rev2.className='toolbtn';
      function paintRev2(){rev2.textContent=r.revisao==='em_revisao'?'⏳ Em revisão para publicar':'Solicitar revisão para publicar';rev2.setAttribute('aria-pressed',String(r.revisao==='em_revisao'));}
      paintRev2();
      rev2.addEventListener('click',function(){r.revisao=r.revisao==='em_revisao'?null:'em_revisao';r.updatedAt=Date.now();profSave(null);paintRev2();});
      var dup2=document.createElement('button');dup2.type='button';dup2.className='toolbtn';dup2.textContent='Duplicar / adaptar';
      dup2.addEventListener('click',function(){var cp=JSON.parse(JSON.stringify(r));cp.id=profId();cp.titulo=(r.titulo+' (cópia)').slice(0,120);cp.ts=Date.now();cp.updatedAt=Date.now();delete cp.deletedAt;delete cp.revisao;p.referencias.push(cp);profSave(null);renderRefs();});
      row.appendChild(a);row.appendChild(dup2);row.appendChild(rev2);row.appendChild(del);
      div.appendChild(tag);div.appendChild(document.createElement('br'));div.appendChild(b);
      if(r.nota)div.appendChild(nota);
      div.appendChild(row);box.appendChild(div);
    });
  }
  var cardForm=document.querySelector('[data-prof-card-form]');
  cardForm.addEventListener('submit',function(ev){
    ev.preventDefault();
    var fb=document.querySelector('[data-prof-card-feedback]');
    var frente=document.getElementById('pc-frente').value.trim(),verso=document.getElementById('pc-verso').value.trim();
    if(!frente||!verso){fb.textContent='✗ Preencha frente e verso da carta.';return;}
    if(vivos(p.flashcards).length>=300){fb.textContent='✗ Limite de 300 flashcards próprios. Exclua os antigos para adicionar.';return;}
    p.flashcards.push({id:profId(),materia:document.getElementById('pc-materia').value,frente:frente.slice(0,300),verso:verso.slice(0,600),ts:Date.now(),updatedAt:Date.now()});
    if(profSave(fb,'✓ Flashcard adicionado. Ele aparece aqui e na página da matéria.')){
      document.getElementById('pc-frente').value='';document.getElementById('pc-verso').value='';renderCards();
    }else p.flashcards.pop();
  });
  var refForm=document.querySelector('[data-prof-ref-form]');
  refForm.addEventListener('submit',function(ev){
    ev.preventDefault();
    var fb=document.querySelector('[data-prof-ref-feedback]');
    var titulo=document.getElementById('pr-titulo').value.trim(),raw=document.getElementById('pr-url').value.trim(),
        nota=document.getElementById('pr-nota').value.trim(),u=null;
    try{u=new URL(raw);}catch(e){}
    if(!titulo){fb.textContent='✗ Dê um título para a referência.';return;}
    if(!u||u.protocol!=='https:'||u.username||u.password){fb.textContent='✗ Cole um link https válido, sem senha embutida.';return;}
    if(vivos(p.referencias).length>=200){fb.textContent='✗ Limite de 200 referências. Exclua as antigas para adicionar.';return;}
    p.referencias.push({id:profId(),materia:document.getElementById('pr-materia').value,titulo:titulo.slice(0,120),url:u.href.slice(0,500),nota:nota.slice(0,300),ts:Date.now(),updatedAt:Date.now()});
    if(profSave(fb,'✓ Referência adicionada. Ela aparece aqui e na página da matéria.')){
      document.getElementById('pr-titulo').value='';document.getElementById('pr-url').value='';document.getElementById('pr-nota').value='';renderRefs();
    }else p.referencias.pop();
  });
  aplicarTema();renderHeader();syncSelects();renderCards();renderRefs();
})();
// Conteúdo próprio do professor na página da matéria (só para ele, neste aparelho/conta)
(function(){
  var m=location.pathname.match(/^\/materias\/([^/]+)\/$/);if(!m)return;
  var slug=m[1],p=profGet();
  var cards=p.flashcards.filter(function(c){return !c.deletedAt&&c.materia===slug;});
  var refs=p.referencias.filter(function(r){return !r.deletedAt&&r.materia===slug;});
  if(!cards.length&&!refs.length)return;
  var box=document.querySelector('article.box');if(!box)return;
  var sec=document.createElement('section');
  var h=document.createElement('h2');h.textContent='👩‍🏫 Meu conteúdo de professor';sec.appendChild(h);
  var note=document.createElement('p');note.className='note';
  note.textContent='Flashcards e referências que você adicionou no painel do professor. Só aparecem para você.';sec.appendChild(note);
  cards.forEach(function(c){
    var div=document.createElement('div');div.className='ownitem';
    var tag=document.createElement('span');tag.className='chip';tag.textContent='Meu flashcard';
    var b=document.createElement('b');b.textContent=c.frente;
    var verso=document.createElement('p');verso.textContent=c.verso;verso.hidden=true;
    var row=document.createElement('div');row.className='toolrow';
    var flip=document.createElement('button');flip.type='button';flip.className='toolbtn';flip.textContent='Virar';
    flip.setAttribute('aria-expanded','false');
    flip.addEventListener('click',function(){verso.hidden=!verso.hidden;flip.setAttribute('aria-expanded',String(!verso.hidden));flip.textContent=verso.hidden?'Virar':'Esconder';});
    row.appendChild(flip);
    div.appendChild(tag);div.appendChild(document.createElement('br'));div.appendChild(b);div.appendChild(verso);div.appendChild(row);
    sec.appendChild(div);
  });
  refs.forEach(function(r){
    var div=document.createElement('div');div.className='ownitem';
    var tag=document.createElement('span');tag.className='chip';tag.textContent='Minha referência';
    var b=document.createElement('b');b.textContent=r.titulo;
    var row=document.createElement('div');row.className='toolrow';
    var a=document.createElement('a');a.className='toolbtn';a.href=r.url;a.target='_blank';a.rel='noopener noreferrer';
    var host='';try{host=new URL(r.url).hostname;}catch(e){}
    a.textContent='Abrir referência'+(host?' ('+host+')':'')+' ↗';
    row.appendChild(a);
    div.appendChild(tag);div.appendChild(document.createElement('br'));div.appendChild(b);
    if(r.nota){var nota=document.createElement('p');nota.textContent=r.nota;div.appendChild(nota);}
    div.appendChild(row);sec.appendChild(div);
  });
  box.appendChild(sec);
})();




// Trilha curada: professor separa conteúdo, gera link/QR; aluno vê só os itens escolhidos.
// O link carrega a trilha no #t= (snapshot), sem servidor: quem tiver o link vê a trilha.
function trilhaEncode(t){
  var raw=JSON.stringify(t);
  return btoa(unescape(encodeURIComponent(raw))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function trilhaLink(t){var pub=Object.assign({},t);delete pub.notaAula;return location.origin+'/trilha/#t='+trilhaEncode(pub);}
function trilhaData(){
  try{return JSON.parse(document.getElementById('trilha-data').textContent);}catch(e){return {};}
}
(function(){
  var form=document.querySelector('[data-trilha-form]');if(!form)return;
  var p=profGet(),dados=trilhaData();
  p.trilhas=Array.isArray(p.trilhas)?p.trilhas:[];
  var itensBox=document.querySelector('[data-trilha-itens]');
  function opcao(valor,rotulo){
    var lab=document.createElement('label');lab.className='opt';
    var inp=document.createElement('input');inp.type='checkbox';inp.name='trilha-item';inp.value=valor;
    lab.appendChild(inp);lab.appendChild(document.createTextNode(' '+rotulo));
    return lab;
  }
  function renderItens(){
    itensBox.innerHTML='';
    var slug=p.materiaAtiva,d=dados[slug];
    if(!slug||!d){
      var e=document.createElement('p');e.className='note';
      e.textContent='Escolha primeiro suas matérias na conta: a trilha usa a matéria em destaque do painel.';
      itensBox.appendChild(e);return;
    }
    itensBox.appendChild(opcao('aula','🎬 Aula da semana: '+d.aula.titulo));
    d.unidades.forEach(function(u,i){itensBox.appendChild(opcao('unidade:'+i,'📚 Unidade: '+u.titulo+' ('+u.tag+')'));});
    itensBox.appendChild(opcao('quiz','✏️ Teste rápido: '+d.quiz.pergunta));
    d.flash.forEach(function(f,i){itensBox.appendChild(opcao('flash-site:'+i,'🃏 Flashcard do site: '+f.frente));});
    p.flashcards.filter(function(c){return !c.deletedAt&&c.materia===slug;}).forEach(function(c){
      itensBox.appendChild(opcao('flash-proprio:'+c.id,'🃏 Meu flashcard: '+c.frente));
    });
    p.referencias.filter(function(r){return !r.deletedAt&&r.materia===slug;}).forEach(function(r){
      itensBox.appendChild(opcao('referencia:'+r.id,'🔗 Minha referência: '+r.titulo));
    });
  }
  function snapshot(slug,valor){
    var d=dados[slug],parts=valor.split(':'),tipo=parts[0],ref=parts.slice(1).join(':');
    if(tipo==='aula')return {tipo:tipo,titulo:d.aula.titulo,texto:d.aula.pergunta};
    if(tipo==='unidade'){var u=d.unidades[Number(ref)];return u?{tipo:tipo,titulo:u.titulo,tag:u.tag,texto:u.descricao}:null;}
    if(tipo==='quiz')return {tipo:tipo,quiz:d.quiz};
    if(tipo==='flash-site'){var f=d.flash[Number(ref)];return f?{tipo:'flashcard',frente:f.frente,verso:f.verso}:null;}
    if(tipo==='flash-proprio'){
      var c=p.flashcards.filter(function(x){return x.id===ref&&!x.deletedAt;})[0];
      return c?{tipo:'flashcard',frente:c.frente,verso:c.verso,proprio:true}:null;
    }
    if(tipo==='referencia'){
      var r=p.referencias.filter(function(x){return x.id===ref&&!x.deletedAt;})[0];
      return r?{tipo:tipo,titulo:r.titulo,url:r.url,nota:r.nota||''}:null;
    }
    return null;
  }
  function renderTrilhas(){
    var box=document.querySelector('[data-trilhas]');box.innerHTML='';
    var lista=p.trilhas.filter(function(t){return !t.deletedAt;});
    if(!lista.length)return;
    var h=document.createElement('h3');h.textContent='Minhas trilhas criadas';box.appendChild(h);
    lista.slice().reverse().forEach(function(t){
      var div=document.createElement('div');div.className='ownitem';
      var b=document.createElement('b');b.textContent=t.titulo;
      var info=document.createElement('p');
      info.textContent=(PROF_NOMES[t.materia]||t.materia)+' · '+t.itens.length+(t.itens.length===1?' item':' itens')+' · link para o aluno (quem tiver o link vê a trilha)';
      var link=trilhaLink(t);
      var row=document.createElement('div');row.className='toolrow';
      var copiar=document.createElement('button');copiar.type='button';copiar.className='toolbtn';copiar.textContent='Copiar link do aluno';
      copiar.addEventListener('click',function(){
        function done(){copiar.textContent='✓ Link copiado';setTimeout(function(){copiar.textContent='Copiar link do aluno';},2000);}
        if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(link).then(done,function(){prompt('Copie o link da trilha:',link);});
        else prompt('Copie o link da trilha:',link);
      });
      var abrir=document.createElement('a');abrir.className='toolbtn';abrir.href=link;abrir.textContent='Ver como aluno →';
      var del=document.createElement('button');del.type='button';del.className='toolbtn';del.textContent='✗ Excluir trilha';
      del.addEventListener('click',function(){t.deletedAt=Date.now();t.updatedAt=Date.now();profSave(null);renderTrilhas();});
      row.appendChild(copiar);row.appendChild(abrir);row.appendChild(del);
      var qrWrap=document.createElement('div');qrWrap.className='qrbox';
      var qr=document.createElement('div');qr.setAttribute('role','img');qr.setAttribute('aria-label','QR code da trilha '+t.titulo);
      qrWrap.appendChild(qr);
      div.appendChild(b);div.appendChild(info);
      if(t.notaAula){var nota=document.createElement('p');nota.className='note';nota.textContent='📝 Nota de aula (só você): '+t.notaAula;div.appendChild(nota);}
      div.appendChild(row);div.appendChild(qrWrap);
      box.appendChild(div);
      var s=document.createElement('script');s.src='/assets/qrcode.min.js?v=6.7';
      s.onload=function(){try{new QRCode(qr,{text:link,width:220,height:220});}catch(e){}};
      document.head.appendChild(s);
    });
  }
  form.addEventListener('submit',function(ev){
    ev.preventDefault();
    var fb=document.querySelector('[data-trilha-feedback]');
    var slug=p.materiaAtiva;
    if(!slug){fb.textContent='✗ Escolha suas matérias na conta primeiro.';return;}
    var titulo=document.getElementById('tr-titulo').value.trim();
    var instrucao=document.getElementById('tr-instrucao').value.trim();
    var notaAula=(document.getElementById('tr-nota')||{value:''}).value.trim();
    var marcados=Array.prototype.map.call(form.querySelectorAll('input[name=trilha-item]:checked'),function(c){return c.value;});
    if(!titulo){fb.textContent='✗ Dê um título para a trilha.';return;}
    if(!marcados.length){fb.textContent='✗ Marque pelo menos um conteúdo para o aluno estudar.';return;}
    var itens=marcados.map(function(v){return snapshot(slug,v);}).filter(Boolean);
    var t={id:profId(),titulo:titulo.slice(0,100),instrucao:instrucao.slice(0,300),notaAula:notaAula.slice(0,500),materia:slug,
           professor:p.nome||'',itens:itens,ts:Date.now(),updatedAt:Date.now()};
    if(trilhaLink(t).length>7000){fb.textContent='✗ Essa trilha ficou grande demais para caber num link. Desmarque alguns itens (principalmente unidades longas) e tente de novo.';return;}
    p.trilhas.push(t);
    if(profSave(fb,'✓ Trilha criada. Copie o link ou projete o QR abaixo para os alunos.')){
      document.getElementById('tr-titulo').value='';document.getElementById('tr-instrucao').value='';var _tn=document.getElementById('tr-nota');if(_tn)_tn.value='';
      form.querySelectorAll('input[name=trilha-item]:checked').forEach(function(c){c.checked=false;});
      renderTrilhas();
    }else p.trilhas.pop();
  });
  renderItens();renderTrilhas();
  // Trocar matéria em destaque atualiza a lista de itens
  document.querySelectorAll('[data-prof-materias]').forEach(function(chips){
    chips.addEventListener('click',function(){setTimeout(renderItens,0);});
  });
})();
// Página do aluno: só os itens da trilha do link
(function(){
  var box=document.querySelector('[data-trilha-aluno]');if(!box)return;
  var m=location.hash.match(/t=([A-Za-z0-9_-]+)/),t=null;
  if(m){try{t=JSON.parse(decodeURIComponent(escape(atob(m[1].replace(/-/g,'+').replace(/_/g,'/')))));}catch(e){}}
  if(!t||!Array.isArray(t.itens)){
    box.innerHTML='';
    var h=document.createElement('h1');h.style.fontSize='38px';h.textContent='🧭 Trilha de estudo';
    var p=document.createElement('p');p.className='lead';
    p.textContent='Este link não trouxe uma trilha válida. Confira se copiou o link inteiro do professor, ou peça o link de novo.';
    box.appendChild(h);box.appendChild(p);return;
  }
  var temas={};
  try{temas=JSON.parse(document.getElementById('prof-temas').textContent);}catch(e){}
  var tema=temas[t.materia];
  if(tema){
    document.body.style.background=tema.bg;
    document.documentElement.style.setProperty('--primary',tema.primary);
    document.documentElement.style.setProperty('--ink2',tema.ink);
    var decor=document.createElement('div');decor.className='decor';decor.setAttribute('aria-hidden','true');
    (tema.decor||[]).forEach(function(s,i){
      var sp=document.createElement('span');sp.textContent=s;
      sp.style.left=((i*67)%88+2)+'%';sp.style.top=((i*113)%94+2)+'%';
      sp.style.fontSize=(24+(i%4)*13)+'px';sp.style.transform='rotate('+((i*37)%44-22)+'deg)';
      decor.appendChild(sp);
    });
    document.body.insertBefore(decor,document.body.firstChild);
  }
  box.innerHTML='';
  var h1=document.createElement('h1');h1.style.fontSize='38px';
  h1.textContent=((tema&&tema.simbolo)||'🧭')+' '+String(t.titulo||'Trilha de estudo');
  box.appendChild(h1);
  var lead=document.createElement('p');lead.className='lead';
  lead.textContent=(t.professor?('Separado por '+t.professor+' · '):'')+(PROF_NOMES[t.materia]||t.materia||'')+' · '+t.itens.length+(t.itens.length===1?' item':' itens')+' para estudar na ordem.';
  box.appendChild(lead);
  if(t.instrucao){var rec=document.createElement('p');rec.textContent='Recado do professor: '+t.instrucao;box.appendChild(rec);}
  var feitosKey='pde_trilha_'+(t.id||'sem-id'),feitos={};
  try{feitos=JSON.parse(localStorage.getItem(feitosKey)||'{}');}catch(e){}
  var prog=document.createElement('p');prog.className='note';prog.setAttribute('role','status');prog.setAttribute('aria-live','polite');
  box.appendChild(prog);
  function paintProg(){
    var n=t.itens.filter(function(_,i){return feitos[i];}).length;
    prog.textContent=n===t.itens.length?'✓ Trilha concluída. Bom trabalho!':'Progresso: '+n+' de '+t.itens.length+' itens estudados.';
  }
  t.itens.forEach(function(item,i){
    var div=document.createElement('div');div.className='ownitem';
    var rotulos={aula:'🎬 Aula da semana',unidade:'📚 Unidade',quiz:'✏️ Teste rápido',flashcard:'🃏 Flashcard',referencia:'🔗 Referência'};
    var tag=document.createElement('span');tag.className='chip';
    tag.textContent=(i+1)+' · '+(rotulos[item.tipo]||'Item')+(item.tag?' · '+item.tag:'');
    div.appendChild(tag);div.appendChild(document.createElement('br'));
    if(item.tipo==='quiz'&&item.quiz){
      var b=document.createElement('b');b.textContent=item.quiz.pergunta;div.appendChild(b);
      var fb=document.createElement('p');fb.className='feedback';fb.setAttribute('role','status');fb.setAttribute('aria-live','polite');
      (item.quiz.alternativas||[]).forEach(function(alt,j){
        var btn=document.createElement('button');btn.type='button';btn.className='opt';btn.style.width='100%';btn.style.textAlign='left';btn.style.font='inherit';
        btn.textContent=alt;
        btn.addEventListener('click',function(){
          var ok=j===item.quiz.correta;
          fb.textContent=(ok?'✓ Correto! ':'✗ Ainda não. ')+(item.quiz.feedback||'');
          btn.classList.add(ok?'is-correct':'is-wrong');
        });
        div.appendChild(btn);
      });
      div.appendChild(fb);
    }else if(item.tipo==='flashcard'){
      var bf=document.createElement('b');bf.textContent=item.frente;div.appendChild(bf);
      var verso=document.createElement('p');verso.textContent=item.verso;verso.hidden=true;div.appendChild(verso);
      var row=document.createElement('div');row.className='toolrow';
      var flip=document.createElement('button');flip.type='button';flip.className='toolbtn';flip.textContent='Virar';
      flip.setAttribute('aria-expanded','false');
      flip.addEventListener('click',function(){verso.hidden=!verso.hidden;flip.setAttribute('aria-expanded',String(!verso.hidden));flip.textContent=verso.hidden?'Virar':'Esconder';});
      row.appendChild(flip);div.appendChild(row);
    }else if(item.tipo==='referencia'){
      var br=document.createElement('b');br.textContent=item.titulo;div.appendChild(br);
      if(item.nota){var nota=document.createElement('p');nota.textContent=item.nota;div.appendChild(nota);}
      var rowr=document.createElement('div');rowr.className='toolrow';
      var a=document.createElement('a');a.className='toolbtn';
      var u=null;try{u=new URL(item.url);}catch(e){}
      if(u&&u.protocol==='https:'&&!u.username&&!u.password){
        a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';
        a.textContent='Abrir referência ('+u.hostname+') ↗';
      }else{a.href='#';a.textContent='Link inválido nesta trilha';}
      rowr.appendChild(a);div.appendChild(rowr);
    }else{
      var bt=document.createElement('b');bt.textContent=item.titulo||'';div.appendChild(bt);
      if(item.texto){var tx=document.createElement('p');tx.textContent=item.texto;div.appendChild(tx);}
      if(item.tipo==='aula'||item.tipo==='unidade'){
        var rowm=document.createElement('div');rowm.className='toolrow';
        var am=document.createElement('a');am.className='toolbtn';
        am.href='/materias/'+t.materia+'/'+(item.tipo==='aula'?'#aula-da-semana':'#unidades');
        am.textContent=item.tipo==='aula'?'Assistir à aula na matéria →':'Ler na página da matéria →';
        rowm.appendChild(am);div.appendChild(rowm);
      }
    }
    var doneLab=document.createElement('label');doneLab.className='opt';
    var done=document.createElement('input');done.type='checkbox';done.checked=!!feitos[i];
    done.addEventListener('change',function(){
      feitos[i]=done.checked;
      try{localStorage.setItem(feitosKey,JSON.stringify(feitos));}catch(e){}
      paintProg();
    });
    doneLab.appendChild(done);doneLab.appendChild(document.createTextNode(' Já estudei este item'));
    div.appendChild(doneLab);
    box.appendChild(div);
  });
  paintProg();
})();
})();
/* banner offline + clique duplo */
(function(){function b(){var e=document.querySelector('[data-offline-banner]');if(!navigator.onLine){if(!e){e=document.createElement('p');e.setAttribute('data-offline-banner','');e.setAttribute('role','status');e.style.cssText='position:fixed;left:12px;right:12px;bottom:12px;z-index:99;background:#17211b;color:#fff;padding:14px;border-radius:14px;font-weight:700';e.textContent='Sem internet agora. O que você já abriu continua aqui; suas respostas ficam salvas neste aparelho.';document.body.appendChild(e);}}else if(e){e.remove();}}window.addEventListener('offline',b);window.addEventListener('online',b);b();document.addEventListener('click',function(ev){var t=ev.target.closest('button');if(!t||t.disabled)return;if(t.dataset.busy){ev.preventDefault();ev.stopPropagation();return;}t.dataset.busy='1';setTimeout(function(){delete t.dataset.busy;},1200);},true);})();

/* v6.5: instalar (some quando instalado), compartilhar matéria, lembrete da aula do dia */
(function(){
'use strict';
function instalado(){
  return (window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches)||
    window.navigator.standalone===true;
}
var ios=/iphone|ipad|ipod/i.test(navigator.userAgent)||
  (navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
var promptInstalar=null;
var botoes=document.querySelectorAll('[data-install]');
var ajuda=document.querySelector('[data-install-help]');
function mostrarBotao(){if(!instalado())botoes.forEach(function(b){b.hidden=false;});}
function esconderTudo(){
  botoes.forEach(function(b){b.hidden=true;});
  if(ajuda)ajuda.hidden=true;
}
if(instalado())esconderTudo();
else if(ios)mostrarBotao(); /* iPhone não dispara beforeinstallprompt */
window.addEventListener('beforeinstallprompt',function(ev){
  ev.preventDefault();promptInstalar=ev;mostrarBotao();
});
window.addEventListener('appinstalled',esconderTudo);
botoes.forEach(function(btn){
  btn.addEventListener('click',function(){
    if(promptInstalar){
      promptInstalar.prompt();
      promptInstalar.userChoice.then(function(escolha){
        if(escolha&&escolha.outcome==='accepted')esconderTudo();
        promptInstalar=null;
      }).catch(function(){promptInstalar=null;});
      return;
    }
    if(!ajuda)return;
    var passos=ajuda.querySelector('[data-install-steps]');
    passos.textContent=ios
      ? 'No iPhone/iPad: toque em Compartilhar (quadrado com seta ↑) na barra do Safari, depois em “Adicionar à Tela de Início” e confirme em “Adicionar”. O ícone da Escola aparece junto dos seus aplicativos.'
      : 'No Android/Chrome: toque no menu ⋮ do navegador e em “Instalar aplicativo” (ou “Adicionar à tela inicial”). No computador: ícone de instalar na barra de endereço.';
    ajuda.hidden=false;
    var fechar=ajuda.querySelector('[data-install-close]');
    if(fechar)fechar.focus();
  });
});
if(ajuda){
  var fecharBtn=ajuda.querySelector('[data-install-close]');
  if(fecharBtn)fecharBtn.addEventListener('click',function(){ajuda.hidden=true;});
}

/* Compartilhar matéria: folha nativa do aparelho; sem ela, copia o link. */
document.querySelectorAll('[data-share]').forEach(function(btn){
  btn.addEventListener('click',function(){
    var dados={title:btn.getAttribute('data-share-title')||document.title,
      text:btn.getAttribute('data-share-text')||'',
      url:(btn.getAttribute('data-share-url')||location.href).split(/[?#]/)[0]};
    var fb=document.querySelector('[data-share-feedback]');
    function copiado(){if(fb)fb.textContent='✓ Link da matéria copiado: '+dados.url;}
    function copiar(){
      if(navigator.clipboard&&navigator.clipboard.writeText)
        navigator.clipboard.writeText(dados.url).then(copiado,function(){prompt('Copie o link da matéria:',dados.url);});
      else prompt('Copie o link da matéria:',dados.url);
    }
    if(navigator.share){
      navigator.share(dados).then(function(){
        if(fb)fb.textContent='✓ Matéria compartilhada.';
      }).catch(function(e){if(!e||e.name!=='AbortError')copiar();});
    }else copiar();
  });
});

/* Lembrete da aula do dia: seg–sex, turno manhã/tarde ou horário próprio.
   Aviso neste aparelho (notificação com site/app aberto) + .ics p/ calendário. */
var LKEY='pde_lembrete_v1';
function lerLembrete(){
  try{var d=JSON.parse(localStorage.getItem(LKEY)||'null');if(d&&d.hora)return d;}catch(e){}
  return null;
}
function salvarLembrete(d){
  try{if(d)localStorage.setItem(LKEY,JSON.stringify(d));else localStorage.removeItem(LKEY);}catch(e){}
}
var DIAS=['domingo','segunda-feira','terça-feira','quarta-feira','quinta-feira','sexta-feira','sábado'];
var hojeEl=document.querySelector('[data-reminder-today]');
if(hojeEl){
  var agora=new Date(),dia=agora.getDay();
  hojeEl.textContent=(dia>=1&&dia<=5)
    ? 'Hoje é '+DIAS[dia]+': tem aula — Fundamental de manhã, Ensino Médio à tarde.'
    : 'Hoje é '+DIAS[dia]+': fim de semana é dia do compilado das 5 aulas. O lembrete toca de segunda a sexta.';
}
var turnoEl=document.querySelector('[data-reminder-shift]');
var horaEl=document.querySelector('[data-reminder-time]');
var statusEl=document.querySelector('[data-reminder-status]');
var onBtn=document.querySelector('[data-reminder-on]');
var offBtn=document.querySelector('[data-reminder-off]');
var icsBtn=document.querySelector('[data-reminder-ics]');
var NOMES_DIA={1:'seg',2:'ter',3:'qua',4:'qui',5:'sex'};
function diasEscolhidos(){
  var marcados=Array.prototype.slice.call(document.querySelectorAll('[data-reminder-day]:checked'))
    .map(function(c){return +c.value;});
  return marcados.length?marcados:[1,2,3,4,5];
}
function textoDias(dias){
  return (dias||[1,2,3,4,5]).map(function(d){return NOMES_DIA[d];}).join(', ');
}
function pintarLembrete(){
  var d=lerLembrete();
  if(d&&horaEl)horaEl.value=d.hora;
  if(d&&d.dias)document.querySelectorAll('[data-reminder-day]').forEach(function(c){
    c.checked=d.dias.indexOf(+c.value)>-1;
  });
  if(offBtn)offBtn.hidden=!d;
  if(onBtn)onBtn.textContent=d?'🔔 Lembrete ativo às '+d.hora+' — tocar para mudar':'🔔 Ativar lembrete neste aparelho';
  if(d&&statusEl)statusEl.textContent='✓ Lembrete ativo ('+textoDias(d.dias)+') às '+d.hora+' neste aparelho. Para avisar mesmo com tudo fechado, baixe também o lembrete no calendário.';
}
if(turnoEl&&horaEl)turnoEl.addEventListener('change',function(){horaEl.value=turnoEl.value;});
if(onBtn)onBtn.addEventListener('click',function(){
  var hora=(horaEl&&horaEl.value)||'07:30';
  salvarLembrete({hora:hora,dias:diasEscolhidos(),ativo:true});
  pintarLembrete();
  if('Notification' in window&&Notification.permission==='default'){
    Notification.requestPermission().then(function(p){
      if(statusEl)statusEl.textContent=p==='granted'
        ? '✓ Lembrete ativo às '+hora+', com permissão de notificação.'
        : 'Lembrete salvo às '+hora+'. Sem permissão de notificação, o aviso aparece só com o site aberto — o lembrete no calendário resolve fechado também.';
    }).catch(function(){});
  }
});
if(offBtn)offBtn.addEventListener('click',function(){
  salvarLembrete(null);pintarLembrete();
  if(statusEl)statusEl.textContent='Lembrete deste aparelho desativado. O do calendário, se você baixou, apaga lá no aplicativo de calendário.';
});
if(icsBtn)icsBtn.addEventListener('click',function(){
  var hora=((horaEl&&horaEl.value)||'07:30').split(':');
  var dias=diasEscolhidos();
  var d=new Date();d.setHours(+hora[0],+hora[1],0,0);
  while(dias.indexOf(d.getDay())<0||d<=new Date())d.setDate(d.getDate()+1);
  function fmt(x){function p(n){return String(n).padStart(2,'0');}
    return x.getFullYear()+p(x.getMonth()+1)+p(x.getDate())+'T'+p(x.getHours())+p(x.getMinutes())+'00';}
  var fim=new Date(d.getTime()+30*60000);
  var ics=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Por Dentro da Escola//Lembrete//PT-BR',
    'BEGIN:VEVENT','UID:lembrete-aula-'+fmt(d)+'@por-dentro-da-escola',
    'DTSTAMP:'+fmt(new Date()),'DTSTART:'+fmt(d),'DTEND:'+fmt(fim),
    'RRULE:FREQ=WEEKLY;BYDAY='+dias.map(function(x){return ['SU','MO','TU','WE','TH','FR','SA'][x];}).join(','),
    'SUMMARY:📚 Aula do dia — Por Dentro da Escola',
    'DESCRIPTION:Hora da aula de hoje. Fundamental de manhã, Ensino Médio à tarde. https://por-dentro-da-escola.netlify.app/#aulas-da-semana',
    'URL:https://por-dentro-da-escola.netlify.app/#aulas-da-semana',
    'BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY','DESCRIPTION:Hora da aula do dia','END:VALARM',
    'END:VEVENT','END:VCALENDAR'].join('\r\n');
  var a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([ics],{type:'text/calendar'}));
  a.download='lembrete-aula-por-dentro-da-escola.ics';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(function(){URL.revokeObjectURL(a.href);},2000);
  if(statusEl)statusEl.textContent='✓ Arquivo do calendário baixado ('+textoDias(dias)+' às '+hora.join(':')+'). Abra o arquivo para confirmar no seu calendário.';
});
pintarLembrete();
function checarLembrete(){
  var d=lerLembrete();if(!d||!d.ativo)return;
  var n=new Date();
  if((d.dias||[1,2,3,4,5]).indexOf(n.getDay())<0)return;
  function p(x){return String(x).padStart(2,'0');}
  if(p(n.getHours())+':'+p(n.getMinutes())!==d.hora)return;
  var hoje=n.getFullYear()+'-'+p(n.getMonth()+1)+'-'+p(n.getDate());
  try{if(localStorage.getItem('pde_lembrete_disparado')===hoje)return;
      localStorage.setItem('pde_lembrete_disparado',hoje);}catch(e){}
  var titulo='📚 Aula do dia — Por Dentro da Escola';
  var corpo='Hoje é '+DIAS[n.getDay()]+': Fundamental de manhã, Ensino Médio à tarde. Bora pra aula!';
  if('Notification' in window&&Notification.permission==='granted'&&'serviceWorker' in navigator){
    navigator.serviceWorker.ready.then(function(reg){
      reg.showNotification(titulo,{body:corpo,icon:'/assets/icon-192.png',badge:'/assets/icon-192.png',tag:'aula-do-dia'});
    }).catch(function(){});
  }else if(statusEl){
    statusEl.textContent='🔔 '+corpo;
  }
}
setInterval(checarLembrete,30000);checarLembrete();

// Área do aluno: resumo do estudo neste aparelho/conta
(function(){
  var box=document.querySelector('[data-aluno-resumo]');if(!box)return;
  var salvos=Object.keys(progress.saved||{}).length;
  var quiz=Object.keys(progress.quiz||{}).length;
  var now=Date.now(),due=0;
  Object.keys(progress.srs||{}).forEach(function(id){var c=progress.srs[id];if(c&&c.due&&c.due<=now)due++;});
  box.innerHTML='';
  var grid=document.createElement('div');grid.className='grid';
  [[String(salvos),'flashcards salvos'],[String(due),'para revisar hoje'],[String(quiz),'quiz respondidos'],[String(progress.pontos||0),'pontos de prática']].forEach(function(par){
    var d=document.createElement('div');d.className='unit';
    var b=document.createElement('b');b.style.fontSize='30px';b.textContent=par[0];
    var p=document.createElement('p');p.textContent=par[1];
    d.appendChild(b);d.appendChild(p);grid.appendChild(d);
  });
  box.appendChild(grid);
  var note=document.createElement('p');note.className='note';note.style.marginTop='10px';
  note.textContent=progress.last&&progress.last.title
    ? 'Você parou em: '+progress.last.title+'. Toque em Continuar logo abaixo para voltar.'
    : 'Nenhum estudo começado ainda. Escolha uma matéria e comece — seu ponto de parada aparece aqui.';
  box.appendChild(note);
})();

// Verificação de professor: cadastrado (autodeclarado) x verificado (selo só com aprovação manual)
// O status "verificado" nunca nasce no cliente: ele só é lido do banco, onde só a equipe
// (painel do Supabase) consegue gravar. Sem banco/SQL, fica pendente declarado neste aparelho.
function verifLocal(){var p=profGet();return p.verificacao||null;}
function paintVerif(statusRemoto){
  var v=verifLocal();
  var txt='Professor cadastrado (autodeclarado), sem selo.';
  if(statusRemoto==='verificado')txt='✔ Professor verificado — demonstrou que sabe ensinar, revisão aprovada pela equipe.';
  else if(statusRemoto==='pendente'||(v&&v.status==='pendente'))txt='⏳ Verificação solicitada — aguardando revisão da equipe (prova didática, conteúdo e conduta). Até lá, professor cadastrado (autodeclarado), sem selo.';
  else if(statusRemoto==='recusado')txt='Verificação não aprovada desta vez. Você continua como professor cadastrado e pode solicitar de novo com outra prova didática.';
  document.querySelectorAll('[data-verif-status]').forEach(function(el){el.textContent=txt;});
}
paintVerif(null);
(function(){
  var form=document.querySelector('[data-verif-form]');
  // Se logado e a tabela existir, o status oficial vem do banco
  function lerRemoto(){
    if(!sb||!sbUser)return;
    sb.from('escola_verificacao_professor').select('status').eq('user_id',sbUser.id).maybeSingle()
      .then(function(r){if(!r.error&&r.data)paintVerif(r.data.status);}).catch(function(){});
  }
  if(document.querySelector('[data-verif-status]')){
    loadSupabase().then(function(lib){
      if(!sb)sb=lib.createClient(SB_URL,SB_KEY);
      return sb.auth.getSession();
    }).then(function(r){
      if(r&&r.data&&r.data.session){sbUser=sbUser||r.data.session.user;lerRemoto();}
    }).catch(function(){});
  }
  if(!form)return;
  form.addEventListener('submit',function(ev){
    ev.preventDefault();
    var fb=document.querySelector('[data-verif-feedback]');
    var onde=document.getElementById('verif-onde').value;
    var objetivo=document.getElementById('verif-objetivo').value.trim();
    var questao=document.getElementById('verif-questao').value.trim();
    var link=document.getElementById('verif-link').value.trim();
    if(!document.getElementById('verif-declaro').checked){fb.textContent='✗ Marque a declaração para solicitar.';return;}
    if(objetivo.length<30){fb.textContent='✗ Escreva o objetivo de aprendizagem com um pouco mais de detalhe (o que o aluno vai conseguir fazer).';return;}
    if(questao.length<80){fb.textContent='✗ A questão comentada ficou curta: inclua pergunta, resposta esperada e o comentário do erro mais comum.';return;}
    if(link){
      var u=null;try{u=new URL(link);}catch(e){}
      if(!u||u.protocol!=='https:'||u.username||u.password){fb.textContent='✗ O link opcional precisa ser https válido — ou deixe em branco.';return;}
      link=u.href;
    }
    var p=profGet();
    p.verificacao={status:'pendente',ondeEnsina:onde,objetivo:objetivo.slice(0,500),questao:questao.slice(0,1200),linkPublico:link.slice(0,500),solicitadoEm:new Date().toISOString()};
    p.updatedAt=Date.now();
    profSave(null);paintVerif('pendente');
    function registrado(onde2){fb.textContent='✓ Solicitação registrada '+onde2+'. Status: pendente de revisão da equipe (prova didática, conteúdo e conduta). O selo de verificado só entra depois da aprovação — sem documento e sem precisar de escola. Seu conteúdo segue privado até lá.';}
    if(sb&&sbUser){
      sb.from('escola_verificacao_professor').upsert({user_id:sbUser.id,status:'pendente',onde_ensina:onde,objetivo:objetivo,questao_comentada:questao,link_publico:link||null,solicitado_em:new Date().toISOString()})
        .then(function(r){
          if(r.error)registrado('neste aparelho e na sua conta (a fila de verificação no banco ainda não foi ativada — falta o SQL)');
          else registrado('na fila de verificação');
        }).catch(function(){registrado('neste aparelho');});
    }else{
      registrado('neste aparelho');
      fb.textContent+=' Entre na sua conta para a solicitação acompanhar você e a equipe conseguir responder.';
    }
  });
})();

// Denúncia de conteúdo: tenta gravar no banco (insert sem leitura pública);
// sem banco/SQL, guarda neste aparelho e oferece copiar o texto — nunca finge envio.
(function(){
  var form=document.querySelector('[data-denuncia-form]');if(!form)return;
  var pag=document.getElementById('den-pagina');
  var ref=new URLSearchParams(location.search).get('pagina');
  if(ref&&pag)pag.value=ref.slice(0,500);
  form.addEventListener('submit',function(ev){
    ev.preventDefault();
    var fb=document.querySelector('[data-denuncia-feedback]');
    var dados={tipo:document.getElementById('den-tipo').value,
      pagina:pag.value.trim().slice(0,500),
      descricao:document.getElementById('den-descricao').value.trim().slice(0,1000),
      contato:document.getElementById('den-contato').value.trim().slice(0,120)};
    if(dados.descricao.length<10){fb.textContent='✗ Descreva um pouco mais o problema (pelo menos uma frase).';return;}
    function guardarLocal(){
      try{
        var lista=JSON.parse(localStorage.getItem('pde_denuncias')||'[]');
        lista.push(Object.assign({ts:new Date().toISOString()},dados));
        localStorage.setItem('pde_denuncias',JSON.stringify(lista.slice(-20)));
      }catch(e){}
      fb.textContent='Denúncia registrada neste aparelho, mas o canal de recebimento ainda não foi ativado no banco (falta o SQL escola_denuncias). Para não se perder, copie o texto e guarde: ';
      var b=document.createElement('button');b.type='button';b.className='toolbtn';b.textContent='Copiar texto da denúncia';
      b.addEventListener('click',function(){
        var texto='Denúncia Por Dentro da Escola\nTipo: '+dados.tipo+'\nPágina: '+dados.pagina+'\nDescrição: '+dados.descricao;
        if(navigator.clipboard)navigator.clipboard.writeText(texto).then(function(){b.textContent='✓ Copiado';});
        else prompt('Copie a denúncia:',texto);
      });
      fb.appendChild(b);
    }
    loadSupabase().then(function(lib){
      if(!sb)sb=lib.createClient(SB_URL,SB_KEY);
      return sb.from('escola_denuncias').insert(dados);
    }).then(function(r){
      if(r&&r.error){guardarLocal();return;}
      form.reset();
      fb.textContent='✓ Denúncia enviada. A equipe revisa e pode ocultar o conteúdo até conferir. Obrigado por avisar.';
    }).catch(guardarLocal);
  });
})();


// Ferramentas leves do professor: material, lista imprimível, plano, glossário,
// checklist e enquete — texto curto local/conta, sem upload/chat/vídeo.
(function(){
  if(!document.querySelector('[data-extra-form]'))return;
  var p=profGet();
  p.extras=p.extras&&typeof p.extras==='object'?p.extras:{};
  ['materiais','listas','planos','glossario','checklists','enquetes'].forEach(function(k){
    p.extras[k]=Array.isArray(p.extras[k])?p.extras[k]:[];
  });
  function vivos(k){return p.extras[k].filter(function(x){return !x.deletedAt;});}
  function imprimir(titulo,linhas){
    var w=window.open('','_blank');
    if(!w){alert('O navegador bloqueou a janela de impressão. Libere pop-ups para este site e tente de novo.');return;}
    var esc=function(t){return String(t).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});};
    w.document.write('<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>'+esc(titulo)+'</title>'+
      '<style>body{font-family:system-ui,sans-serif;margin:32px;line-height:1.6;color:#111}h1{font-size:24px}li{margin:14px 0}.linha{border-bottom:1px solid #bbb;height:28px}</style></head><body>'+
      '<h1>'+esc(titulo)+'</h1><p>Por Dentro da Escola'+(p.materiaAtiva?' · '+(PROF_NOMES[p.materiaAtiva]||p.materiaAtiva):'')+'</p><ol>'+
      linhas.map(function(l){return '<li>'+esc(l)+'<div class="linha"></div></li>';}).join('')+
      '</ol><script>window.print()<\/script></body></html>');
    w.document.close();
  }
  function btn(txt,fn){var b=document.createElement('button');b.type='button';b.className='toolbtn';b.textContent=txt;b.addEventListener('click',fn);return b;}
  function render(k){
    var box=document.querySelector('[data-extra-list="'+k+'"]');if(!box)return;
    box.innerHTML='';
    var lista=vivos(k);
    if(k==='glossario'){
      var q=norm((document.querySelector('[data-glossario-busca]')||{}).value||'');
      if(q)lista=lista.filter(function(x){return norm(x.titulo+' '+x.texto).indexOf(q)>-1;});
      lista=lista.slice().sort(function(a,b){return a.titulo.localeCompare(b.titulo,'pt-BR');});
    }else lista=lista.slice().reverse();
    if(!lista.length){var e=document.createElement('p');e.className='note';e.textContent='Nada aqui ainda. Salve o primeiro no formulário acima.';box.appendChild(e);return;}
    lista.forEach(function(item){
      var div=document.createElement('div');div.className='ownitem';
      var b=document.createElement('b');b.textContent=item.titulo;div.appendChild(b);
      var row=document.createElement('div');row.className='toolrow';
      if(k==='materiais'||k==='glossario'){
        var t=document.createElement('p');t.textContent=item.texto;div.appendChild(t);
        row.appendChild(btn('🖨 Imprimir',function(){imprimir(item.titulo,[item.texto]);}));
      }
      if(k==='listas'){
        var ex=item.texto.split('\n').map(function(l){return l.trim();}).filter(Boolean);
        var info=document.createElement('p');info.textContent=ex.length+' exercícios · gabarito privado (não sai na folha do aluno)';div.appendChild(info);
        row.appendChild(btn('🖨 Folha do aluno (sem gabarito)',function(){
          imprimir(item.titulo,ex.map(function(l){return l.split('|')[0].trim();}));
        }));
        row.appendChild(btn('🔑 Imprimir gabarito (só você)',function(){
          imprimir(item.titulo+' — GABARITO',ex.map(function(l){var a=l.split('|');return a[0].trim()+' → '+(a[1]?a[1].trim():'(sem resposta anotada)');}));
        }));
      }
      if(k==='planos'){
        [['Objetivo',item.objetivo],['Abertura',item.abertura],['Desenvolvimento',item.desenvolvimento],['Fechamento',item.fechamento]].forEach(function(par){
          if(!par[1])return;var t=document.createElement('p');t.textContent=par[0]+': '+par[1];div.appendChild(t);
        });
        row.appendChild(btn('🖨 Imprimir plano',function(){
          imprimir(item.titulo,['Objetivo: '+(item.objetivo||''),'Abertura: '+(item.abertura||''),'Desenvolvimento: '+(item.desenvolvimento||''),'Fechamento: '+(item.fechamento||'')]);
        }));
      }
      if(k==='checklists'){
        item.feitos=item.feitos||{};
        var itens=item.texto.split('\n').map(function(l){return l.trim();}).filter(Boolean);
        var prog=document.createElement('p');div.appendChild(prog);
        function paintProg(){
          var n=itens.filter(function(_,i){return item.feitos[i];}).length;
          prog.textContent=n+' de '+itens.length+' feitos'+(n===itens.length&&itens.length?' ✓ tudo pronto':'');
        }
        itens.forEach(function(txt,i){
          var lab=document.createElement('label');lab.className='opt';
          var cb=document.createElement('input');cb.type='checkbox';cb.checked=!!item.feitos[i];
          cb.addEventListener('change',function(){item.feitos[i]=cb.checked;item.updatedAt=Date.now();profSave(null);paintProg();});
          lab.appendChild(cb);lab.appendChild(document.createTextNode(' '+txt));div.appendChild(lab);
        });
        paintProg();
      }
      if(k==='enquetes'){
        item.votos=item.votos||{};
        var ops=item.texto.split('\n').map(function(l){return l.trim();}).filter(Boolean).slice(0,6);
        var total=function(){return ops.reduce(function(a,_,i){return a+(item.votos[i]||0);},0);};
        ops.forEach(function(op,i){
          var r=document.createElement('div');r.className='toolrow';
          var lab=document.createElement('span');
          function paint(){var t=total();lab.textContent=op+' — '+(item.votos[i]||0)+' voto(s)'+(t?' ('+Math.round((item.votos[i]||0)/t*100)+'%)':'');}
          paint();
          r.appendChild(btn('+1 voto',function(){item.votos[i]=(item.votos[i]||0)+1;item.updatedAt=Date.now();profSave(null);render(k);}));
          r.appendChild(lab);div.appendChild(r);
        });
        row.appendChild(btn('Zerar votos',function(){item.votos={};item.updatedAt=Date.now();profSave(null);render(k);}));
      }
      row.appendChild(btn('Duplicar / adaptar',function(){
        var copia=JSON.parse(JSON.stringify(item));
        copia.id=profId();copia.titulo=(item.titulo+' (cópia)').slice(0,160);
        copia.ts=Date.now();copia.updatedAt=Date.now();delete copia.deletedAt;
        if(k==='checklists')copia.feitos={};
        if(k==='enquetes')copia.votos={};
        p.extras[k].push(copia);profSave(null);render(k);
      }));
      row.appendChild(btn('✗ Excluir',function(){item.deletedAt=Date.now();item.updatedAt=Date.now();profSave(null);render(k);}));
      div.appendChild(row);box.appendChild(div);
    });
  }
  document.querySelectorAll('[data-extra-form]').forEach(function(form){
    var k=form.getAttribute('data-extra-form');
    form.addEventListener('submit',function(ev){
      ev.preventDefault();
      var fb=form.querySelector('[data-extra-feedback]');
      var get=function(n){var el=form.elements[n];return el?el.value.trim():'';};
      var titulo=get('titulo');
      if(!titulo){fb.textContent='✗ Dê um título.';return;}
      if(vivos(k).length>=200){fb.textContent='✗ Limite de 200 itens aqui. Exclua os antigos.';return;}
      var item={id:profId(),titulo:titulo.slice(0,160),materia:p.materiaAtiva||'',ts:Date.now(),updatedAt:Date.now()};
      if(k==='planos'){
        item.objetivo=get('objetivo').slice(0,400);item.abertura=get('abertura').slice(0,400);
        item.desenvolvimento=get('desenvolvimento').slice(0,800);item.fechamento=get('fechamento').slice(0,400);
        if(!item.objetivo&&!item.desenvolvimento){fb.textContent='✗ Escreva pelo menos objetivo ou desenvolvimento.';return;}
      }else{
        item.texto=get('texto');
        if(!item.texto){fb.textContent='✗ Preencha o texto.';return;}
        if(k==='enquetes'){
          var ops=item.texto.split('\n').map(function(l){return l.trim();}).filter(Boolean);
          if(ops.length<2){fb.textContent='✗ Enquete precisa de pelo menos 2 opções, uma por linha.';return;}
          item.texto=ops.slice(0,6).join('\n');item.votos={};
        }
        if(k==='checklists')item.feitos={};
      }
      p.extras[k].push(item);
      if(profSave(fb,'✓ Salvo. Fica neste aparelho e sincroniza com a sua conta.')){form.reset();render(k);}
      else p.extras[k].pop();
    });
    render(k);
  });
  var gb=document.querySelector('[data-glossario-busca]');
  if(gb)gb.addEventListener('input',function(){render('glossario');});
})();

})();
