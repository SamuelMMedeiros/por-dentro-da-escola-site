// Por Dentro da Escola v5.2 — busca, progresso local, quiz formativo, flashcards SRS e facade de vídeo.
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

// Flashcards: virar por clique/toque/teclado + SRS simples (acertei/errei)
document.querySelectorAll('.flashcard').forEach(function(card){
  var btn=card.querySelector('[data-flash]'),grade=card.querySelector('.grade'),status=card.querySelector('.srs-status');
  var front=btn.querySelector('.flash-front'),back=btn.querySelector('.flash-back'),label=btn.querySelector('.flash-label');
  btn.addEventListener('click',function(){
    var showingBack=!back.hidden;
    back.hidden=showingBack;front.hidden=!showingBack;
    label.textContent=showingBack?'Frente — toque para virar':'Verso — toque para voltar';
    btn.setAttribute('aria-expanded',String(!showingBack));
    if(grade)grade.hidden=showingBack;
    if(!showingBack&&status)status.textContent='Verso: '+back.textContent;
  });
  card.querySelectorAll('[data-grade]').forEach(function(g){
    g.addEventListener('click',function(){
      var id=g.getAttribute('data-card'),now=Date.now();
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
      var s=document.createElement('script');s.src='/videos-data.js?v=5.2';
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
renderSaved();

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
    s.src='/assets/supabase.min.js?v=5.2';
    s.onload=function(){resolve(window.supabase);};
    s.onerror=reject;
    document.head.appendChild(s);
  });
}
var authArea=document.querySelector('[data-auth-area]');
if(authArea){
  var status=authArea.querySelector('[data-auth-status]');
  var forms=authArea.querySelector('[data-auth-forms]');
  var userEl=authArea.querySelector('[data-auth-user]');
  var logged=authArea.querySelector('[data-auth-logged]');
  function showUser(user){
    sbUser=user;
    if(user){
      status.textContent='✓ Você está conectado.';
      userEl.hidden=false;userEl.textContent='Conta: '+(user.email||'');
      forms.hidden=true;logged.hidden=false;
      pullRemote();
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
      sb.auth.signInWithOAuth({provider:'google',options:{redirectTo:location.origin+'/conta/'}})
        .then(function(r){if(r.error)status.textContent='✗ Não deu para abrir o Google agora: '+r.error.message;});
    });
    var form=authArea.querySelector('[data-auth-form]');
    if(form)form.addEventListener('submit',function(ev){
      ev.preventDefault();
      var action=(ev.submitter&&ev.submitter.getAttribute('data-auth-action'))||'entrar';
      var email=form.email.value.trim(),senha=form.senha.value;
      status.textContent=action==='criar'?'Criando sua conta…':'Entrando…';
      var call=action==='criar'
        ?sb.auth.signUp({email:email,password:senha,options:{emailRedirectTo:location.origin+'/conta/'}})
        :sb.auth.signInWithPassword({email:email,password:senha});
      call.then(function(r){
        if(r.error){status.textContent='✗ '+(action==='criar'?'Não deu para criar a conta: ':'Não deu para entrar: ')+r.error.message;return;}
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

})();
