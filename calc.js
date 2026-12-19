/* voice-calc-build:7 */
/* Safe arithmetic parser. No eval(), Function(), or remote calculation. */
(function(root){
'use strict';
const digits={'零':0,'〇':0,'一':1,'二':2,'三':3,'四':4,'五':5,'六':6,'七':7,'八':8,'九':9};
function kanjiInt(s){
 if(!/[十百千万億兆]/.test(s))return Number([...s].map(c=>digits[c]??c).join(''));
 let total=0,part=0,num='';
 for(const c of s){
  if(c in digits||/\d/.test(c)){num+=String(digits[c]??c);continue}
  const n=num===''?null:Number(num);num='';
  const small={'十':10,'百':100,'千':1000}[c],big={'万':10000,'億':100000000,'兆':1000000000000}[c];
  if(small){part+=(n??1)*small}
  else if(big){total+=(part+(n??0)||1)*big;part=0}
  else throw Error('数字を確認してください');
 }
 return total+part+(num===''?0:Number(num));
}
const spoken={
 'きゅう':'九','きゅー':'九','く':'九','はち':'八','はっ':'八','なな':'七','しち':'七',
 'ろく':'六','ろっ':'六','ご':'五','よん':'四','よ':'四','し':'四','さん':'三','に':'二','いち':'一','いっ':'一',
 'ぜろ':'〇','まる':'〇','れい':'〇','じゅう':'十','じゅー':'十','じゅっ':'十','じっ':'十',
 'ひゃく':'百','びゃく':'百','ぴゃく':'百','ひゃっ':'百','びゃっ':'百','ぴゃっ':'百',
 'せん':'千','ぜん':'千','まん':'万','おく':'億','ちょう':'兆'
};
const spokenPattern=Object.keys(spoken).sort((a,b)=>b.length-a.length).join('|');
const rawNumber='(?:'+spokenPattern+'|[一二三四五六七八九〇零十百千万億兆0-9])+(?:(?:[.点]|てん)(?:'+spokenPattern+'|[一二三四五六七八九〇零0-9])+)?';
const num='(?:\\d+(?:\\.\\d+)?)';
function numberText(s){
 const mapped=s.replace(new RegExp(spokenPattern,'g'),x=>spoken[x]);
 const parts=mapped.replace(/[点]/g,'.').split('.');
 if(parts.length===2){if(/[十百千万億兆]/.test(parts[1]))throw Error('小数部分の数字を確認してください');return String(kanjiInt(parts[0]))+'.'+[...parts[1]].map(c=>digits[c]??c).join('')}
 return String(kanjiInt(mapped));
}
function normalize(input,previous){
 let s=String(input).normalize('NFKC').trim().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
 if(s.length>6000)throw Error('式が長すぎます');
 s=s.replace(/(?<=\d)[,，](?=\d{3}(?:\D|$))/g,'').replace(/\s+/g,'');
 s=s.replace(/^(?:えーと|えっと|あの|では|じゃあ|計算して)+/,'')
 .replace(/(?:はいくら(?:ですか)?|はいくつ(?:ですか)?|は何(?:ですか)?|計算して(?:ください)?|お願いします|教えて(?:ください)?|の答えは|いこーる|ですか|です|かな|は|[？?。！!！=])+$/g,'');
 s=s.replace(/(?:ぱーせんと|ぱーせん|パーセント|％)/g,'%')
 .replace(/(?:えん)(?=に|を|から|の|足|引|掛|割|たす|ひく|かけ|わる|$)/g,'円');
 s=s.replace(/(?:かっこを開いて|かっこ開く|括弧開く|開きかっこ|開き括弧|かっこ)/g,'(')
 .replace(/(?:閉じる|閉じて|括弧閉じる|閉じかっこ|閉じ括弧)/g,')').replace(/\((?:\)|閉じる|閉じて)/g,')');
 const ops='足す|足して|たす|たして|加える|加えて|引く|引いて|ひく|ひいて|差し引く|掛ける|掛けて|掛け|かける|かけて|かけ|乗ずる|割る|割って|わる|わって|÷|×';
 const opMap=x=>/^(足|た|加)/.test(x)?'+':/^(引|ひ|差)/.test(x)?'-':/^(掛|か|乗|×)/.test(x)?'*':'/';
 // Natural object-first phrases are rewritten before number conversion so に remains a particle.
 s=s.replace(new RegExp('('+rawNumber+')(?:円)?(?:に|から|を)('+rawNumber+')(?:円)?(?:を|人で|で)?('+ops+')','g'),(_,a,b,o)=>numberText(a)+opMap(o)+numberText(b));
 s=s.replace(new RegExp('('+rawNumber+')(?:円)?を('+rawNumber+')(?:人|個|等分)(?:で)?(?:割る|割って|わる|わって|に分けて|に分ける)','g'),(_,a,b)=>numberText(a)+'/'+numberText(b));
 // Prior result references at the start. Mid-expression references are handled separately below.
 s=s.replace(/^(?:前の|さっきの|先ほどの)?(?:答え|結果)(?:に|から|を|の)?/,()=>{if(!Number.isFinite(previous))throw Error('先に計算してください');return '('+previous+')'});
 s=s.replace(new RegExp('^\\(([-+0-9.eE]+)\\)('+rawNumber+')(?:を|で|人で)?('+ops+')'),(_,p,n,o)=>'('+p+')'+opMap(o)+numberText(n));
 // Keep sequential references explicit rather than substituting the previous calculation.
 s=s.replace(/(?:、|,|。)*(?:その答え|その結果|それ)(?:に|を|から|の)?/g,'@');
 s=s.replace(/(?:円)?に(?=消費税)/g,'円').replace(/(?:まいなす|負の)/g,'-').replace(/ぷらす/g,'+');
 s=s.replace(new RegExp('(?:'+ops+')','g'),opMap).replace(/[✕×]/g,'*').replace(/÷/g,'/').replace(/[−－]/g,'-').replace(/＋/g,'+');
 s=s.replace(/半分/g,'50%');
 // Mixed Arabic/kanji decimals such as 1.5万.
 s=s.replace(/(\d+\.\d+)(万|億|兆)/g,(_,n,u)=>String(Number(n)*({万:1e4,億:1e8,兆:1e12}[u])));
 s=s.replace(new RegExp(rawNumber,'g'),m=>numberText(m.replace(/てん/g,'.')));
 s=s.replace(/(?:円|個|人)(?=[0-9])/g,'?').replace(/円|個|人/g,'');
 s=s.replace(/[、,。]/g,'');
 // Specific discount, markup, and tax expressions.
 s=s.replace(new RegExp('('+num+')の?('+num+')割(?:引き|引|おふ)','g'),'($1*(1-$2/10))');
 s=s.replace(new RegExp('('+num+')(?:の|を|から)?('+num+')%(?:引き|おふ|割引)','g'),'($1*(1-$2/100))');
 s=s.replace(new RegExp('('+num+')から('+num+')%(?:を)?-','g'),'($1*(1-$2/100))');
 s=s.replace(new RegExp('('+num+')(?:に)?消費税('+num+')%(?:を?\\+)?','g'),'($1*(1+$2/100))');
 s=s.replace(new RegExp('('+num+')の('+num+')割(?![引])','g'),'$1*$2/10');
 // The user's chosen rule: a percentage introduced by の multiplies the preceding expression.
 s=s.replace(new RegExp('の(?='+num+'%)','g'),'*');
 s=s.replace(/@(?=\d+(?:\.\d+)?%)/g,'@*');
 if(!s)throw Error('計算式を話してください');
 return s;
}
function tokenize(s){
 const ts=[];let i=0;
 while(i<s.length){const m=/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/.exec(s.slice(i));if(m){ts.push({type:'n',v:Number(m[0])});i+=m[0].length;continue}if('+-*/()%'.includes(s[i])){ts.push({type:s[i]});i++;continue}throw Error('聞き取った式を確認してください：'+s.slice(i,i+10))}
 if(ts.length>1000)throw Error('式が長すぎます');
 return ts;
}
function solve(s){
 const ts=tokenize(s);let i=0;
 const eat=t=>ts[i]?.type===t?(i++,true):false;
 function atom(){let n;if(eat('+'))n=atom();else if(eat('-'))n=-atom();else if(eat('(')){n=expr();if(!eat(')'))throw Error('閉じかっこがありません')}else if(ts[i]?.type==='n'){n=ts[i++].v}else throw Error('数字が必要です');
 while(eat('%'))n/=100;return n}
 function term(){let n=atom();while(true){if(eat('*'))n*=atom();else if(eat('/')){const v=atom();if(v===0)throw Error('0では割れません');n/=v}else return n}}
 function expr(){let n=term();while(true){if(eat('+'))n+=term();else if(eat('-'))n-=term();else return n}}
 const n=expr();if(i!==ts.length)throw Error('式を確認してください');if(!Number.isFinite(n))throw Error('結果が大きすぎます');return Number(n.toPrecision(14));
}
function display(s){return s.replace(/\*/g,' × ').replace(/\//g,' ÷ ').replace(/\+/g,' ＋ ').replace(/-/g,' − ').replace(/\s+/g,' ').trim()}
// Extract end-of-sentence tax/rounding requests before numeral normalization.
// This ensures the tax calculation applies to the entire preceding expression.
function contextualRequest(input){
 let s=String(input).normalize('NFKC').trim().replace(/[ァ-ヶ]/g,c=>String.fromCharCode(c.charCodeAt(0)-96));
 const suffix=/(?:はいくら(?:ですか)?|はいくつ(?:ですか)?|は何(?:ですか)?|いくら(?:ですか)?|計算して(?:ください)?|お願いします|教えて(?:ください)?|ですか|です|かな|は|[？?。！!=\s])+$/;
 s=s.replace(/\s+/g,'').replace(suffix,'')
  .replace(/ぜいこみ|税込み|税込/g,'税込').replace(/ぜいぬき|税抜き|税抜/g,'税抜')
  .replace(/しょうひぜい/g,'消費税').replace(/かかく/g,'価格').replace(/きんがく/g,'金額')
  .replace(/ぱーせんと|ぱーせん/g,'%')
  .replace(/しょうすうてんいか/g,'小数点以下').replace(/ししゃごにゅう/g,'四捨五入')
  .replace(/きりすて|切り捨て/g,'切捨て').replace(/きりあげ|切り上げ/g,'切上げ');
 let rounding=null;
 const rounded=s.match(/(?:[、,])?(?:を)?(?:小数点以下(?:を)?)?(四捨五入|切捨て|切上げ)(?:して|する|で)?$/);
 if(rounded){rounding=rounded[1];s=s.slice(0,rounded.index).replace(suffix,'')}
 let tax=null;
 const word='(?:税込|税抜|消費税)(?:価格|金額|額|代|分)?';
 const tail='(?:にして|にすると|にする|を出して|を求めて|を計算|を計算して)?$';
 const rate='('+rawNumber+')%';
 const forms=[
  [new RegExp('(?:の|を|に|で|、|,)?'+rate+'(?:の|での|で)?('+word+')'+tail),1,2],
  [new RegExp('(?:の|を|に|で|、|,)?('+word+')(?:率)?(?:は|の|を|で)?'+rate+'(?:で)?'+tail),2,1],
  [new RegExp('(?:の|を|に|で|、|,)?('+word+')'+tail),0,1]
 ];
 for(const [re,ri,wi] of forms){
  const m=s.match(re);if(!m)continue;
  const r=ri?Number(numberText(m[ri].replace(/てん/g,'.'))):10;
  if(!Number.isFinite(r)||r<0||r>100)throw Error('税率を0〜100%で指定してください');
  const w=m[wi],kind=w.startsWith('税込')?'gross':w.startsWith('税抜')?'net':m[0].startsWith('に消費税')?'gross':'tax';
  tax={kind,rate:r};s=s.slice(0,m.index).replace(/(?:の|を|で|、|,)+$/,'');break;
 }
 // Currency-reading suffixes before a context clause may remain as えん.
 s=s.replace(/^(?:税込|税抜)(?=[0-9一二三四五六七八九〇零十百千万億兆]|[ぁ-ん])/g,'');
 return {s,tax,rounding};
}
function calculate(input,previous){
 const context=contextualRequest(input);
 let normalized=normalize(context.s,previous);
 const stages=normalized.split('@');
 let formula=stages.shift();solve(formula);
 for(let next of stages){
  const postfix=next.match(/^([0-9.]+)([+*/-])$/);
  if(postfix)next=postfix[2]+postfix[1];
  if(!/^[+*/-]/.test(next))throw Error('続きの演算を確認してください');
  formula='('+formula+')'+next;solve(formula);
 }
 if(context.tax){
  const {kind,rate}=context.tax;
  const factor='(1+'+rate+'%)';
  formula='('+formula+')'+(kind==='gross'?'*'+factor:kind==='net'?'/'+factor:'*'+rate+'%');
 }
 let value=solve(formula),shown=display(formula);
 if(context.rounding){
  const abs=Math.abs(value),sign=Math.sign(value);
  const r=context.rounding;
  value=r==='四捨五入'?sign*Math.round(abs):r==='切捨て'?sign*Math.floor(abs):sign*Math.ceil(abs);
  // Rounding is explicitly displayed; no hidden rounding of currency.
  shown+=' → '+r+'（整数）';
 }
 return [{formula:shown,value}];
}
// Speech recognizers may repeat a completed result at session boundaries.
// Only deduplicate a complete expression (not single digits or operator fragments).
function speechKey(text){return String(text).normalize('NFKC').replace(/[\s、。！？?!]/g,'')}
function completeExpression(text,previous){
 try{
  const item=calculate(text,previous)[0];
  return /[＋−×÷]/.test(item.formula.replace(/^\s*[−＋]/,''))?item:null;
 }catch{return null}
}
function mergeSpeech(base,chunk,previous){
 base=String(base||'');chunk=String(chunk||'');
 if(!base||!chunk)return {text:base||chunk,duplicate:false};
 const a=speechKey(base),b=speechKey(chunk);
 const first=completeExpression(base,previous),second=completeExpression(chunk,previous);
 if(first&&second&&(a===b||first.formula===second.formula))return {text:base,duplicate:true};
 // Some Android recognizers return the entire preceding formula plus extra speech.
 // Accept a cumulative snapshot only when the added text starts with a continuation operator.
 if(first&&b.startsWith(a)&&b.length>a.length&&/^(?:[+\-*/÷×＋−%]|足|引|掛|割|たす|ひく|かけ|わる|の|その)/.test(b.slice(a.length))&&second)
  return {text:chunk,duplicate:true};
 // Never quietly fuse two different complete expressions without a connector.
 // If the incoming segment itself has no leading operation, the user must confirm.
 if(first&&second&&!/^(?:[+\-*/÷×＋−]|足|引|掛|割|たす|ひく|かけ|わる|の|その)/.test(b))
  return {text:base+' '+chunk,duplicate:false,conflict:true};
 return {text:base+chunk,duplicate:false};
}
// A repeat inside one opaque transcript has no result-boundary evidence.
// Offer both valid interpretations instead of silently changing the number.
function repeatedSpeechChoices(raw,previous){
 const key=speechKey(raw);
 for(let n=2;n<=4;n++){
  if(key.length%n)continue;
  const part=key.slice(0,key.length/n);
  if(part.repeat(n)!==key)continue;
  const shorter=completeExpression(part,previous);
  if(!shorter)continue;
  let full;
  try{full=calculate(raw,previous)[0]}catch{}
  if(full&&full.formula!==shorter.formula)return [shorter,full];
  if(!full)return [shorter];
 }
 return null;
}

const api={calculate,normalize,solve,kanjiInt,display,mergeSpeech,repeatedSpeechChoices};
if(typeof module!=='undefined')module.exports=api;else root.VoiceCalc=api;
})(typeof window!=='undefined'?window:globalThis);
