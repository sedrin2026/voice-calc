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
function normalize(input,previous){
 let s=String(input).normalize('NFKC').trim().replace(/、(?=\d{3}(?:\D|$))/g,',');
 // Thousands separators are removed only when followed by groups of three digits.
 s=s.replace(/(?<=\d)[,，](?=\d{3}(?:\D|$))/g,'').replace(/\s+/g,'');
 s=s.replace(/(マイナス|負の)/g,'-').replace(/プラス/g,'+');
 s=s.replace(/([一二三四五六七八九〇零十百千万億兆\d]+)(?:点|てん)([一二三四五六七八九〇零\d]+)/g,(_,a,b)=>kanjiInt(a)+'.'+[...b].map(c=>digits[c]??c).join(''));
 s=s.replace(/(\d+\.\d+)(万|億|兆)/g,(_,n,u)=>String(Number(n)*({万:1e4,億:1e8,兆:1e12}[u])));
 s=s.replace(/[一二三四五六七八九〇零十百千万億兆\d]*[一二三四五六七八九〇零十百千万億兆][一二三四五六七八九〇零十百千万億兆\d]*/g,m=>String(kanjiInt(m)));
 s=s.replace(/^(?:前の|さっきの|先ほどの)?(?:答え|結果)(?:に|から|を)(\d+(?:\.\d+)?)(足す|足して|たす|引く|引いて|ひく|掛ける|掛けて|かける|かけて|割る|割って|わる)/,(_,n,op)=>{if(!Number.isFinite(previous))throw Error('先に計算してください');return '('+previous+')'+op+n});
 s=s.replace(/(?:前の|さっきの|先ほどの)?(?:答え|結果)(?:に|から|を|の)?/g,()=>{if(!Number.isFinite(previous))throw Error('先に計算してください');return '('+previous+')'});
 s=s.replace(/かっこ開く|括弧開く|開きかっこ|開き括弧|かっこを開いて/g,'(').replace(/かっこ閉じる|括弧閉じる|閉じかっこ|閉じ括弧|かっこを閉じて/g,')');
 s=s.replace(/パーセント|パーセント|ぱーせんと|％/g,'%');
 // A percentage reduction is unambiguous when phrased as a discount.
 s=s.replace(/(\d+(?:\.\d+)?)(?:円)?(?:の|を|から)(\d+(?:\.\d+)?)%(?:引き|オフ|割引)/g,'($1*(1-$2/100))');
 s=s.replace(/(\d+(?:\.\d+)?)(?:円)?(?:の|を|から)(\d+(?:\.\d+)?)割(?:引き|引|オフ)/g,'($1*(1-$2/10))');
 s=s.replace(/(\d+(?:\.\d+)?)(?:円)?から(\d+(?:\.\d+)?)%(?:を)?(?:引く|引いて)/g,'($1*(1-$2/100))');
 s=s.replace(/(?:割り算|割る|割って|わる|除く|÷|\/)/g,'/').replace(/(?:掛ける|掛けて|かける|かけて|乗ずる|×|✕|\*)/g,'*').replace(/(?:足す|足して|たす|加える|＋)/g,'+').replace(/(?:引く|引いて|ひく|差し引く|−|－)/g,'-');
 s=s.replace(/^(?:計算して|計算|えっと|では)/,'').replace(/(?:はいくら(?:ですか)?|はいくつ(?:ですか)?|は何(?:ですか)?|計算して(?:ください)?|お願いします|教えて(?:ください)?|の答えは|イコール|ですか|です|かな|は|？|\?|。|！|!|=)+$/g,'');
 s=s.replace(/円|個|点|を|に|から/g,'');
 if(!s)throw Error('計算式を話してください');
 return s;
}
function tokenize(s){
 const ts=[];let i=0;
 while(i<s.length){const m=/^(?:\d+(?:\.\d*)?|\.\d+)/.exec(s.slice(i));if(m){ts.push({type:'n',v:Number(m[0])});i+=m[0].length;continue}if('+-*/()%'.includes(s[i])){ts.push({type:s[i]});i++;continue}throw Error('聞き取った式を確認してください：'+s.slice(i,i+10))}
 if(ts.length>200)throw Error('式が長すぎます');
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
function calculate(input,previous){
 const normalized=normalize(input,previous);
 const base=normalized.replace(/(\d+(?:\.\d+)?)の(\d+(?:\.\d+)?)%/g,'($1*$2%)');
 const alternatives=[];
 function add(s){const value=solve(s);if(!alternatives.some(a=>a.value===value&&a.formula===display(s)))alternatives.push({formula:display(s),value})}
 // A division directly followed by “XのY%” can reasonably attach the percentage to X
 // or to the preceding quotient; ask instead of guessing.
 const ambiguous=normalized.match(/(\d+(?:\.\d+)?)[/]([0-9]+(?:\.\d+)?)の(\d+(?:\.\d+)?)%/);
 if(ambiguous){add(base);add(normalized.replace(ambiguous[0],'('+ambiguous[1]+'/'+ambiguous[2]+')*'+ambiguous[3]+'%').replace(/(\d+(?:\.\d+)?)の(\d+(?:\.\d+)?)%/g,'($1*$2%)'))}
 else add(base);
 return alternatives;
}
const api={calculate,normalize,solve,kanjiInt,display};
if(typeof module!=='undefined')module.exports=api;else root.VoiceCalc=api;
})(typeof window!=='undefined'?window:globalThis);
