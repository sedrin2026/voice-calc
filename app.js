'use strict';
const $=id=>document.getElementById(id);
const get=(k,f)=>{try{return JSON.parse(localStorage.getItem('voice-calc-'+k))??f}catch{return f}};
const put=(k,v)=>{try{localStorage.setItem('voice-calc-'+k,JSON.stringify(v))}catch{}};
let history=get('history',[]);if(!Array.isArray(history))history=[];
let speakEnabled=get('speak',true),previous=null,pending=[],recognition=null,active=false,epoch=0,stage='idle',speechTimer=0;
const SpeechRec=window.SpeechRecognition||window.webkitSpeechRecognition;
const synth=window.speechSynthesis;
$('handsfree').checked=get('handsfree',true);$('local').checked=get('local',false);
for(let i=0;i<29;i++){const el=document.createElement('i');el.style.setProperty('--j',i);el.style.setProperty('--h',String(4+Math.round(15*Math.sin(Math.PI*(i+1)/30)**2)));$('wave').append(el)}
function setStage(next,message){
 stage=next;$('ring').classList.toggle('listening',next==='listening');$('ring').classList.toggle('speaking',next==='speaking');
 $('micLabel').textContent=active?'STOP':'MIC';$('mic').setAttribute('aria-label',active?'音声入力を停止':'音声入力を開始');
 $('mode').textContent=next==='listening'?'LISTENING':next==='speaking'?'VOICE OUTPUT':pending.length?'CONFIRM':'VOICE INPUT';
 $('status').textContent=message;
}
function stopVoice(message='音声入力を停止しました'){
 active=false;epoch++;clearTimeout(speechTimer);if(recognition){const r=recognition;recognition=null;try{r.abort()}catch{}}
 try{synth?.cancel()}catch{}
 setStage('idle',message);
}
function soundLabel(){$('sound').textContent='音声 '+(speakEnabled?'ON':'OFF');$('sound').setAttribute('aria-pressed',String(speakEnabled))}
soundLabel();
$('sound').onclick=()=>{speakEnabled=!speakEnabled;put('speak',speakEnabled);soundLabel();if(!speakEnabled&&stage==='speaking'){try{synth?.cancel()}catch{}}};
$('handsfree').onchange=()=>put('handsfree',$('handsfree').checked);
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
function clearDisplay(announce=false){pending=[];previous=null;$('confirm').replaceChildren();$('confirm').hidden=true;$('formula').textContent='';$('result').textContent='0';$('transcript').textContent='マイクに向かって話してください';$('input').value='';if(announce)say('クリアしました。');else setStage('idle','タップして音声入力')}
function showHistory(){renderHistory();$('historyDialog').showModal()}
function renderHistory(){const el=$('historyList');el.replaceChildren();if(!history.length){const p=document.createElement('p');p.className='empty';p.textContent='まだ計算履歴がありません';el.append(p)}for(const item of history){const b=document.createElement('button');b.className='history-entry';const q=document.createElement('span'),a=document.createElement('strong');q.textContent=item.formula;a.textContent=String(item.value);b.append(q,a);b.onclick=()=>{previous=item.value;$('formula').textContent=item.formula;$('result').textContent=String(item.value);$('transcript').textContent='履歴から表示';$('historyDialog').close()};el.append(b)}}
function processText(raw){
 const command=raw.normalize('NFKC').replace(/[\s、。！？?!]/g,'');
 if(!command)return;
 if(/^(?:ストップ|止めて|停止|終了|おしまい|音声入力を停止)$/.test(command)){stopVoice();return}
 if(/^(?:クリア|リセット|消して|全部消して)$/.test(command)){clearDisplay(true);return}
 if(/^(?:履歴|計算履歴|履歴を表示)$/.test(command)){stopVoice();showHistory();return}
 if(/^(?:もう一度|もう一回|答えを読んで|結果を読んで)$/.test(command)){if(previous!==null)say('答えは、'+previous+'です。');else say('計算式を話してください。');return}
 if(pending.length){if(/^(?:1|一)(?:番|つ目)?$/.test(command)){choose(0);return}if(/^(?:2|二)(?:番|つ目)?$/.test(command)){choose(1);return}}
 try{const list=VoiceCalc.calculate(raw,previous);if(list.length>1)showChoices(list,raw);else showResult(list[0],raw)}
 catch(e){$('transcript').textContent=raw;$('formula').textContent=e.message;$('result').textContent='—';pending=[];$('confirm').hidden=true;setStage('idle','式をもう一度確認してください');say('計算式を確認してください。')}
}
async function beginRecognition(){
 if(!active||document.hidden||recognition)return;
 if(!SpeechRec){stopVoice('このブラウザは音声認識に対応していません');$('tools').hidden=false;$('toggleText').setAttribute('aria-expanded','true');return}
 const token=epoch;let r;
 try{r=new SpeechRec();r.lang='ja-JP';r.interimResults=true;r.continuous=false;r.maxAlternatives=1;
  if($('local').checked){
   if(!('processLocally'in r)){stopVoice('端末内音声認識に対応していません。文字入力をお使いください');return}
   r.processLocally=true;
   if(typeof SpeechRec.available==='function'){
    const availability=await SpeechRec.available({langs:['ja-JP'],processLocally:true});
    if(token!==epoch||!active)return;
    if(availability!=='available'){stopVoice('日本語の端末内音声認識が未準備です。文字入力をお使いください');return}
   }
  }
  if(token!==epoch||!active)return;
  recognition=r;let finalText='',heard='',failed=false;
  r.onstart=()=>{if(token!==epoch)return;setStage('listening','聴いています…');$('transcript').textContent='お話しください'};
  r.onresult=e=>{if(token!==epoch)return;let interim='';for(let i=e.resultIndex;i<e.results.length;i++){const t=e.results[i][0].transcript;if(e.results[i].isFinal)finalText+=t;else interim+=t}heard=finalText+interim;if(heard)$('transcript').textContent=heard;if(finalText)try{r.stop()}catch{}};
  r.onerror=e=>{if(token!==epoch)return;failed=true;const errors={'not-allowed':'マイクの許可が必要です','service-not-allowed':'音声認識が許可されていません','audio-capture':'マイクが見つかりません','network':'音声認識の通信に失敗しました','no-speech':'声を検出できませんでした','language-not-supported':'日本語認識はこの端末では利用できません'};stopVoice(errors[e.error]||'音声入力をもう一度お試しください')};
  r.onend=()=>{if(token!==epoch)return;recognition=null;if(failed)return;if(finalText.trim()){setStage('idle','計算しています…');processText(finalText.trim())}else stopVoice('声を検出できませんでした。再度タップしてください')};
  r.start();setStage('listening','音声認識を準備中…');
 }catch{if(token===epoch)stopVoice('音声認識を開始できませんでした。文字入力も利用できます')}
}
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
