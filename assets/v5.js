// Por Dentro da Escola v5 — práticas e facade de vídeo (sem requisição ao YouTube antes do clique)
document.querySelectorAll('[data-quiz]').forEach(function(form){
  form.addEventListener('submit',function(ev){
    ev.preventDefault();
    var correct=form.getAttribute('data-correct');
    var chosen=form.querySelector('input[type=radio]:checked');
    var out=form.querySelector('.feedback');
    if(!chosen){out.textContent='Escolha uma alternativa primeiro.';return;}
    if(chosen.value===correct){out.textContent='✓ Certo! '+form.getAttribute('data-feedback');}
    else{out.textContent='Ainda não. '+form.getAttribute('data-feedback')+' Tente de novo.';}
  });
});
document.querySelectorAll('[data-flash]').forEach(function(btn){
  var front=btn.querySelector('.flash-front'),back=btn.querySelector('.flash-back'),label=btn.querySelector('.flash-label');
  btn.addEventListener('click',function(){
    var showingBack=!back.hidden;
    back.hidden=showingBack;front.hidden=!showingBack;
    label.textContent=showingBack?'Frente — toque para virar':'Verso — toque para voltar';
    btn.setAttribute('aria-expanded',String(!showingBack));
  });
});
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
      var s=document.createElement('script');s.src='/videos-data.js?v=5';
      s.onload=function(){
        var v=document.createElement('video');
        v.controls=true;v.autoplay=true;v.playsInline=true;
        v.src=(window.VIDEOS||{})[local]||'';
        btn.replaceChildren(v);v.focus();
      };
      s.onerror=function(){btn.querySelector('small').textContent='Não carregou agora — a explicação escrita está logo abaixo.';};
      document.head.appendChild(s);return;
    }
    btn.querySelector('small').textContent='Vídeo em breve no canal — a explicação completa está escrita aqui embaixo.';
  });
});
