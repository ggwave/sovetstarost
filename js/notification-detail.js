(function(){
'use strict';
const $=s=>document.querySelector(s),p=new URLSearchParams(location.search),type=p.get('type')||'',id=p.get('id')||'';
const cfg={test:{title:'Проверка уведомлений',intro:'Это тестовое уведомление приложения Совета обучающихся.',kind:'ПРОВЕРКА PUSH'},task:{collection:'tasks',title:'У вас новое поручение!',intro:'Вам назначено новое поручение в Совете обучающихся.',kind:'НОВОЕ ПОРУЧЕНИЕ'},meeting:{collection:'meetings',title:'Новое собрание Совета',intro:'Вам отправлена информация о собрании Совета.',kind:'СОБРАНИЕ'},poll:{collection:'polls',title:'Новое голосование',intro:'В Совете опубликовано новое голосование.',kind:'ГОЛОСОВАНИЕ'},announcement:{collection:'announcements',title:'Новое объявление Совета',intro:'Для вас опубликовано новое объявление.',kind:'ОБЪЯВЛЕНИЕ'}};
const sectors={administrative:'Административный',information:'Информационный',culture:'Культурно-массовый',social:'Социальный',study:'Учебно-проектный',sport:'Спортивный'},wide=['chair','deputy_chair','secretary','administrative','admin'];
const safe=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const field=(k,v)=>'<div><dt>'+safe(k)+'</dt><dd>'+safe(v||'Не указано')+'</dd></div>';
const fmt=v=>{if(!v)return'Не указано';const d=v&&typeof v.toDate==='function'?v.toDate():new Date(v);return Number.isNaN(d.getTime())?String(v):d.toLocaleString('ru-RU');};
const show=(h,t)=>{$('#content').className='message';$('#content').innerHTML='<strong>'+safe(h)+'</strong>'+safe(t);};
const returnUrl=location.pathname+location.search+location.hash,login='./index.html?workspace=1&returnTo='+encodeURIComponent(returnUrl),crm='<div class="actions"><a class="button" href="./index.html?workspace=1">Открыть CRM</a><a class="button secondary" href="./index.html">На главную</a></div>';
if(type==='test'&&cfg.test){
 $('#pageTitle').textContent=cfg.test.title;$('#pageIntro').textContent=cfg.test.intro;$('#eyebrow').textContent=cfg.test.kind;
 $('#content').className='';$('#content').innerHTML='<article class="card"><div class="card-head"><span class="kind">ПРОВЕРКА PUSH</span><span class="status">Доставлено</span></div><div class="description"><h2>Уведомление работает</h2><p>Нажатие на уведомление открыло отдельную страницу приложения. Ссылки на поручения, собрания, голосования и объявления также будут открывать собственные подробности.</p></div></article><div class="actions"><a class="button" href="./index.html?workspace=1">Открыть CRM</a><a class="button secondary" href="./index.html">На главную</a></div>';
 document.title='Проверка уведомлений — Совет обучающихся';return;
}
if(!cfg[type]||!/^[A-Za-z0-9_-]{1,150}$/.test(id)){$('#pageTitle').textContent='Уведомление не найдено';$('#pageIntro').textContent='Ссылка выглядит некорректно или устарела.';show('Не удалось открыть сообщение','Проверьте ссылку из уведомления или откройте нужный раздел CRM.');return;}
$('#pageTitle').textContent=cfg[type].title;$('#pageIntro').textContent=cfg[type].intro;$('#eyebrow').textContent=cfg[type].kind;
if(!window.firebase||!window.SOVET_FIREBASE_CONFIG){show('Не удалось подключиться к Firebase','Проверьте интернет и перезагрузите страницу.');return;}
if(!firebase.apps.length)firebase.initializeApp(window.SOVET_FIREBASE_CONFIG);
const auth=firebase.auth(),db=firebase.firestore();
function render(r){
 let d='',desc='',status='';
 if(type==='task'){const pr={low:'Низкий',normal:'Обычный',high:'Высокий',urgent:'Срочный'},st={new:'Новое',in_progress:'В работе',done:'Выполнено',cancelled:'Отменено'};d=field('Поручение',r.title)+field('Ответственный сектор',sectors[r.sectorId]||r.sectorId)+field('Исполнитель',r.assigneeName)+field('Срок выполнения',r.dueDate)+field('Приоритет',pr[r.priority]||'Обычный')+field('Статус',st[r.status]||'Новое');desc=r.description||'Дополнительное описание к поручению не добавлено.';status=st[r.status]||'Новое';}
 else if(type==='meeting'){const st={planned:'Запланировано',held:'Проведено',cancelled:'Отменено'};d=field('Название',r.title)+field('Дата',r.date?fmt(r.date):'Не указана')+field('Время',r.time)+field('Место проведения',r.location)+field('Статус',st[r.status]||'Запланировано');desc=r.agenda||'Повестка собрания пока не добавлена.';status=st[r.status]||'Запланировано';}
 else if(type==='poll'){d=field('Тема',r.title)+field('Тип голосования',r.type==='multiple'?'Можно выбрать несколько вариантов':'Один вариант ответа')+field('Завершение',r.endsAt?fmt(r.endsAt):'Срок не установлен')+field('Статус',r.status==='open'?'Голосование открыто':'Голосование завершено');desc=r.description||'Описание голосования не добавлено.';const opts=Array.isArray(r.options)?r.options:[];if(opts.length)desc+='\n\nВарианты ответа:\n'+opts.map((x,i)=>(i+1)+'. '+(x.label||'Вариант')).join('\n');status=r.status==='open'?'Открыто':'Завершено';}
 else{d=field('Заголовок',r.title)+field('Направление',sectors[r.sectorId]||r.sectorId||'Все направления')+field('Дата публикации',r.createdAt?fmt(r.createdAt):'Не указана');desc=r.content||'Текст объявления отсутствует.';status='Опубликовано';}
 const h=type==='task'?'Описание поручения':type==='meeting'?'Повестка':type==='poll'?'Описание и варианты':'Текст объявления';
 $('#content').className='';$('#content').innerHTML='<article class="card"><div class="card-head"><span class="kind">'+safe(cfg[type].kind)+'</span><span class="status">'+safe(status||'Новое')+'</span></div><dl class="details">'+d+'</dl><div class="description"><h2>'+h+'</h2><p>'+safe(desc)+'</p></div></article>'+crm;document.title=cfg[type].title+' — Совет обучающихся';
}
auth.onAuthStateChanged(async user=>{
 if(!user){show('Войдите в CRM, чтобы увидеть подробности','Подробности доступны участникам Совета после входа. Нажмите кнопку ниже: после входа вы вернётесь к этому сообщению.');$('#content').innerHTML+='<div class="actions"><a class="button" href="'+safe(login)+'">Войти и открыть сообщение</a></div>';return;}
 try{const ps=await db.collection('users').doc(user.uid).get();if(!ps.exists||ps.data().active===false){show('Нет доступа к CRM','Профиль не найден или отключён. Обратитесь к председателю Совета.');return;}
 const member=ps.data(),snap=await db.collection(cfg[type].collection).doc(id).get();if(!snap.exists){show('Запись не найдена','Возможно, её удалили или ссылка устарела.');return;}const r=snap.data(),canSeeAll=wide.includes(member.role);
 if(type==='task'&&r.assigneeUid!==user.uid&&r.createdBy!==user.uid&&!canSeeAll){show('Это поручение назначено другому участнику','Откройте раздел поручений в CRM, чтобы посмотреть доступные вам задачи.');$('#content').innerHTML+=crm;return;}
 if((type==='meeting'||type==='poll'||type==='announcement')&&r.published!==true){show('Публикация недоступна','Это событие больше не опубликовано или было снято с публикации.');return;}
 if(type==='announcement'&&!canSeeAll&&r.sectorId!=='information'&&r.sectorId!==member.sectorId){show('Объявление предназначено другому сектору','Откройте CRM, чтобы просмотреть доступные вашему сектору материалы.');return;}render(r);
 }catch(e){console.error('Notification detail:',e);show('Не удалось загрузить подробности','Проверьте интернет и права доступа к записи в Firestore, затем обновите страницу.');}
});
})();