'use strict';
const $=id=>document.getElementById(id);
const get=(k,f)=>{try{return JSON.parse(localStorage.getItem('voice-calc-'+k))??f}catch{return f}};
const put=(k,v)=>{try{localStorage.setItem('voice-calc-'+k,JSON.stringify(v))}catch{}};
let history=get('history',[]);if(!Array.isArray(history))history=[];
let lastRaw='';
let speakEnabled=get('speak',true),previous=null,pending=[],recognition=null,active=false,epoch=0,stage='idle',speechTimer=0,capture=null;
const SpeechRec=window.SpeechRecognition||window.webkitSpeechRecognition;
const synth=window.speechSynthesis;
$('handsfree').checked=get('handsfree',true);$('local').checked=get('local',false);
$('pauseSeconds').value=String([0,3,5,8,12].includes(get('pause-seconds',8))?get('pause-seconds',8):8);
for(let i=0;i<29;i++){const el=document.createElement('i');el.style.setProperty('--j',i);el.style.setProperty('--h',String(4+Math.round(15*Math.sin(Math.PI*(i+1)/30)**2)));$('wave').append(el)}
function setStage(next,message){
 stage=next;$('ring').classList.toggle('listening',next==='listening');$('ring').classList.toggle('speaking',next==='speaking');
 $('micLabel').textContent=active?'STOP':'MIC';$('mic').setAttribute('aria-label',active?'音声入力を停止':'音声入力を開始');
 $('mode').textContent=next==='listening'?'LISTENING':next==='speaking'?'VOICE OUTPUT':pending.length?'CONFIRM':'VOICE INPUT';
 $('status').textContent=message;
 $('finishVoice').hidden=!(active&&next==='listening'&&capture&&(capture.buffer||capture.preview));
}
function stopVoice(message='音声入力を停止しました'){
 active=false;epoch++;clearTimeout(speechTimer);clearCapture();if(recognition){const r=recognition;recognition=null;try{r.abort()}catch{}}
 try{synth?.cancel()}catch{}
 setStage('idle',message);
}
function soundLabel(){$('sound').textContent='音声 '+(speakEnabled?'ON':'OFF');$('sound').setAttribute('aria-pressed',String(speakEnabled))}
soundLabel();
$('sound').onclick=()=>{speakEnabled=!speakEnabled;put('speak',speakEnabled);soundLabel();if(!speakEnabled&&stage==='speaking'){try{synth?.cancel()}catch{}}};
$('handsfree').onchange=()=>put('handsfree',$('handsfree').checked);
$('pauseSeconds').onchange=()=>put('pause-seconds',Number($('pauseSeconds').value));
$('local').onchange=()=>{put('local',$('local').checked);if(active)stopVoice('設定を変更しました。マイクをタップしてください')};
function restartIfActive(token){if(token!==epoch)return;if(active&&$('handsfree').checked&&!document.hidden)setTimeout(()=>{if(token===epoch&&active)beginRecognition()},220);else{active=false;setStage('idle',pending.length?'番号を選んでください':'タップして音声入力')}}
function say(text,continueListening=true){
 const token=epoch;clearTimeout(speechTimer);
 if(!speakEnabled||!synth||!('SpeechSynthesisUtterance'in window)){if(continueListening)restartIfActive(token);return}
 try{
  const utterance=new SpeechSynthesisUtterance(text);utterance.lang='ja-JP';utterance.rate=1;
  const voices=synth.getVoices().filter(v=>/^ja(?:-|$)/i.test(v.lang));
  const voice=voices.find(v=>v.localService)||voices[0];if(voice)utterance.voice=voice;
  let done=false;const finish=()=>{if(done||token!==epoch)return;done=true;clearTimeout(speechTimer);if(continueListening)restartIfActive(token);else setStage('idle','タップして音声入力')};
  utterance.onend=finish;utterance.onerror=finish;setStage('speaking','読み上げ中…');
  synth.speak(utterance);speechTimer=setTimeout(()=>{if(token===epoch){synth.cancel();finish()}},15000);
 }catch{if(continueListening)restartIfActive(token)}
}
function showResult(item,raw){
 previous=item.value;pending=[];$('confirm').replaceChildren();$('confirm').hidden=true;
 $('transcript').textContent=raw||'計算完了';$('formula').textContent=item.formula;
 const formatted=Intl.NumberFormat('ja-JP',{maximumSignificantDigits:14}).format(item.value);
 $('result').textContent=formatted;$('result').classList.remove('pop');void $('result').offsetWidth;$('result').classList.add('pop');
 history.unshift({formula:item.formula,value:item.value,time:Date.now()});history=history.slice(0,100);put('history',history);
 setStage('idle','計算完了');say('答えは、'+String(item.value)+'です。');
}
function choose(n){if(!pending[n])return;const item=pending[n];showResult(item,$('transcript').textContent)}
function showChoices(list,raw){
 pending=list;$('transcript').textContent=raw;$('formula').textContent='式を選択してください';$('result').textContent='?';const box=$('confirm');box.replaceChildren();box.hidden=false;
 const label=document.createElement('p');label.textContent='どちらの計算ですか？';box.append(label);
 list.forEach((item,i)=>{const b=document.createElement('button');b.className='glass';b.textContent=(i+1)+'．'+item.formula+' ＝ '+item.value;b.onclick=()=>{if(active)stopVoice();choose(i)};box.append(b)});
 setStage('idle','1番、または2番と話してください');say('どちらの計算ですか？ 1番か2番を選んでください。');
}
function clearDisplay(announce=false){lastRaw='';$('editVoice').hidden=true;pending=[];previous=null;$('confirm').replaceChildren();$('confirm').hidden=true;$('formula').textContent='';$('result').textContent='0';$('transcript').textContent='マイクに向かって話してください';$('input').value='';if(announce)say('クリアしました。');else setStage('idle','タップして音声入力')}
function showHistory(){renderHistory();$('historyDialog').showModal()}
function renderHistory(){const el=$('historyList');el.replaceChildren();if(!history.length){const p=document.createElement('p');p.className='empty';p.textContent='まだ計算履歴がありません';el.append(p)}for(const item of history){const b=document.createElement('button');b.className='history-entry';const q=document.createElement('span'),a=document.createElement('strong');q.textContent=item.formula;a.textContent=String(item.value);b.append(q,a);b.onclick=()=>{previous=item.value;$('formula').textContent=item.formula;$('result').textContent=String(item.value);$('transcript').textContent='履歴から表示';$('historyDialog').close()};el.append(b)}}
function processText(raw){
 lastRaw=raw;$('editVoice').hidden=false;
 const command=raw.normalize('NFKC').replace(/[\s、。！？?!]/g,'');
 if(!command)return;
 if(/^(?:ストップ|止めて|停止|終了|おしまい|音声入力を停止)$/.test(command)){stopVoice();return}
 if(/^(?:クリア|リセット|消して|全部消して)$/.test(command)){clearDisplay(true);return}
 if(/^(?:履歴|計算履歴|履歴を表示)$/.test(command)){stopVoice();showHistory();return}
 if(/^(?:もう一度|もう一回|答えを読んで|結果を読んで)$/.test(command)){if(previous!==null)say('答えは、'+previous+'です。');else say('計算式を話してください。');return}
 if(pending.length){if(/^(?:1|一)(?:番|つ目)?$/.test(command)){choose(0);return}if(/^(?:2|二)(?:番|つ目)?$/.test(command)){choose(1);return}}
 try{const list=VoiceCalc.calculate(raw,previous);if(list.length>1)showChoices(list,raw);else showResult(list[0],raw)}
 catch(e){$('input').value=raw;$('tools').hidden=false;$('toggleText').setAttribute('aria-expanded','true');$('transcript').textContent=raw;$('formula').textContent=e.message;$('result').textContent='—';pending=[];$('confirm').hidden=true;setStage('idle','式をもう一度確認してください');say('計算式を確認してください。')}
}
const MAX_CAPTURE_MS=120000,MAX_EMPTY_RETRIES=3;
function pauseMs(){const n=Number($('pauseSeconds').value);return n===0?Infinity:n*1000}
function clearCapture(){
 if(!capture)return;for(const timer of ['quiet','deadline','retry','watchdog'])clearTimeout(capture[timer]);capture=null;
}
function validCapture(c){return active&&!document.hidden&&capture===c&&c.token===epoch}
function newCapture(){
 const c={token:epoch,buffer:'',preview:'',started:Date.now(),lastVoice:Date.now(),retries:0,id:0,quiet:0,deadline:0,retry:0,watchdog:0,wantFinish:false};capture=c;
 c.deadline=setTimeout(()=>requestFinish(c),MAX_CAPTURE_MS);return c;
}
function finishCapture(c){
 if(!validCapture(c))return;
 const raw=c.buffer.trim(),interim=c.preview.trim();clearCapture();
 // An interim guess must never be automatically calculated as if it were a confirmed transcript.
 if(!raw||(interim&&interim!==raw)){stopVoice('音声の一部が確定しませんでした。文字入力で確認してください');if(interim||raw){$('input').value=interim||raw;$('tools').hidden=false;$('toggleText').setAttribute('aria-expanded','true')}return}
 setStage('idle','計算しています…');processText(raw);
}
function requestFinish(c){
 if(!validCapture(c))return;c.wantFinish=true;clearTimeout(c.quiet);clearTimeout(c.retry);
 if(recognition){
  const r=recognition;
  try{r.stop()}catch{}
  if(!validCapture(c))return;
  // Some Android recognition services fail to dispatch end after stop.
  clearTimeout(c.watchdog);c.watchdog=setTimeout(()=>{
   if(!validCapture(c))return;
   if(recognition===r){recognition=null;try{r.abort()}catch{}}
   // Only use confirmed segments. Preserve the incomplete text for manual correction otherwise.
   if(c.segment){c.buffer+=c.segment;c.segment=''}
   finishCapture(c);
  },2400)
 }else finishCapture(c);
}
function scheduleQuiet(c){
 if(!validCapture(c)||c.wantFinish)return;
 clearTimeout(c.quiet);
 if(!Number.isFinite(pauseMs()))return;
 c.quiet=setTimeout(()=>{if(validCapture(c))requestFinish(c)},pauseMs());
}
function scheduleRetry(c){
 if(!validCapture(c)||c.wantFinish)return;
 clearTimeout(c.retry);c.retry=setTimeout(()=>{if(validCapture(c)&&!recognition)beginRecognition(c)},150);
}
async function beginRecognition(c=capture||newCapture()){
 if(!validCapture(c)||recognition)return;
 if(!SpeechRec){stopVoice('このブラウザは音声認識に対応していません');$('tools').hidden=false;$('toggleText').setAttribute('aria-expanded','true');return}
 const token=epoch;let r;
 try{
  r=new SpeechRec();r.lang='ja-JP';r.interimResults=true;r.continuous=true;r.maxAlternatives=3;
  if($('local').checked){
   if(!('processLocally'in r)){stopVoice('端末内音声認識に対応していません。文字入力をお使いください');return}
   r.processLocally=true;
   if(typeof SpeechRec.available==='function'){
    const availability=await SpeechRec.available({langs:['ja-JP'],processLocally:true});
    if(!validCapture(c))return;
    if(availability!=='available'){stopVoice('日本語の端末内音声認識が未準備です。文字入力をお使いください');return}
   }
  }
  if(!validCapture(c))return;
  recognition=r;const id=++c.id;let ended=false,segmentFinal='',segmentInterim='';
  c.segment='';
  const current=()=>validCapture(c)&&c.id===id&&!ended&&token===epoch;
  function endSession(){
   if(!current())return;ended=true;clearTimeout(c.watchdog);recognition=null;
   if(segmentFinal){c.buffer+=segmentFinal;c.segment='';c.retries=0}
   c.preview=c.buffer+segmentInterim;
   if(c.wantFinish||segmentInterim){finishCapture(c);return}
   if(Date.now()-c.started>=MAX_CAPTURE_MS){finishCapture(c);return}
   if(!segmentFinal&&!segmentInterim){
    if(++c.retries>MAX_EMPTY_RETRIES){if(c.buffer){if(Number.isFinite(pauseMs())){finishCapture(c);return}c.retries=0}else{stopVoice('声を検出できませんでした。マイクに少し近づいてお試しください');return}}
   }
   if(c.buffer&&Date.now()-c.lastVoice>=pauseMs()){finishCapture(c);return}
   if(c.buffer||c.preview){$('transcript').textContent=c.preview||c.buffer;scheduleQuiet(c)}
   setStage('listening',c.buffer?'続きもお話しください…':'聞き取りを再試行中…');
   scheduleRetry(c);
  }
  r.onstart=()=>{if(current()){setStage('listening','聴いています…');$('transcript').textContent=c.buffer||'お話しください'}};
  r.onspeechstart=()=>{if(current()){c.lastVoice=Date.now();clearTimeout(c.quiet)}};
  r.onspeechend=()=>{if(current()&&(c.buffer||c.preview))scheduleQuiet(c)};
  r.onresult=e=>{
   if(!current())return;
   segmentFinal='';segmentInterim='';
   for(let i=0;i<e.results.length;i++){const item=e.results[i];if(item.isFinal)segmentFinal+=item[0].transcript;else segmentInterim+=item[0].transcript}
   c.segment=segmentFinal;c.preview=c.buffer+segmentFinal+segmentInterim;
   if(c.preview){c.lastVoice=Date.now();c.retries=0;$('transcript').textContent=c.preview;$('finishVoice').hidden=false;scheduleQuiet(c)}
   // Explicit end-of-command/cancel phrases need no extra pause; otherwise wait for more speech.
   if(!segmentInterim&&segmentFinal&&/(?:計算して(?:ください)?|イコール|^停止|^ストップ)[。！？!?\s]*$/.test(c.buffer+segmentFinal))requestFinish(c);
  };
  r.onerror=e=>{
   if(!current())return;
   if(e.error==='no-speech'){clearTimeout(c.watchdog);c.watchdog=setTimeout(()=>{if(current()){try{r.abort()}catch{}endSession()}},900);return}
   if(e.error==='aborted'&&c.wantFinish){endSession();return}
   const errors={'not-allowed':'マイクの許可が必要です','service-not-allowed':'音声認識が許可されていません','audio-capture':'マイクが見つかりません','network':'音声認識の通信に失敗しました','language-not-supported':'日本語認識はこの端末では利用できません'};
   stopVoice(errors[e.error]||'音声入力をもう一度お試しください');
  };
  r.onend=endSession;
  r.start();setStage('listening','音声認識を準備中…');
 }catch{if(validCapture(c))stopVoice('音声認識を開始できませんでした。文字入力も利用できます')}
}
$('editVoice').onclick=()=>{stopVoice();$('tools').hidden=false;$('toggleText').setAttribute('aria-expanded','true');$('input').value=lastRaw;$('input').focus()};
$('finishVoice').onclick=()=>{if(capture)requestFinish(capture)};
$('mic').onclick=()=>{
 if(active||stage==='speaking'){stopVoice();return}
 if(!SpeechRec){stopVoice('音声認識に非対応です。文字入力をお使いください');$('tools').hidden=false;$('toggleText').setAttribute('aria-expanded','true');return}
 active=true;epoch++;beginRecognition();
};
$('clear').onclick=()=>{stopVoice();clearDisplay()};
$('history').onclick=()=>{stopVoice();showHistory()};
$('closeHistory').onclick=()=>$('historyDialog').close();
$('deleteHistory').onclick=()=>{if(confirm('計算履歴をすべて削除しますか？')){history=[];put('history',history);renderHistory()}};
$('toggleText').onclick=()=>{const open=$('tools').hidden;$('tools').hidden=!open;$('toggleText').setAttribute('aria-expanded',String(open));if(open)$('input').focus()};
$('form').onsubmit=e=>{e.preventDefault();stopVoice();const text=$('input').value.trim();if(text)processText(text)};
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopVoice('タップして音声入力')});window.addEventListener('pagehide',()=>stopVoice());
if('serviceWorker'in navigator){navigator.serviceWorker.register('./sw.js').then(()=>navigator.serviceWorker.ready).then(()=>{$('offline').textContent='文字入力の計算はオフラインでも使えます'}).catch(()=>{})}
if(!SpeechRec)$('status').textContent='このブラウザでは文字入力をご利用ください';
