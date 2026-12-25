import express from 'express';
import crypto from 'node:crypto';
import PptxGenJS from 'pptxgenjs';
import PDFDocument from 'pdfkit';
const app=express();
app.use(express.json({limit:'200kb'}));
app.use(express.static('public'));
const token=process.env.BOT_TOKEN;
const base=process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL;
const secret=crypto.createHash('sha256').update(token||crypto.randomUUID()).digest('hex');
function auth(req,res,next){
 const p=new URLSearchParams(req.get('X-Telegram-Init-Data')||'');
 const hash=p.get('hash')||'';p.delete('hash');
 const data=[...p.entries()].sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>k+'='+v).join('\n');
 if(!token || !/^[a-f0-9]{64}$/.test(hash) || Math.abs(Date.now()/1000-Number(p.get('auth_date')||0))>86400) return res.status(401).json({error:'Open the app inside Telegram.'});
 const key=crypto.createHmac('sha256','WebAppData').update(token).digest();
 const expected=crypto.createHmac('sha256',key).update(data).digest();
 if(!crypto.timingSafeEqual(expected,Buffer.from(hash,'hex')))return res.status(401).json({error:'Invalid Telegram session'});
 try{req.user=JSON.parse(p.get('user'));if(!req.user.id)throw Error();next()}catch{res.sendStatus(401)}
}
const themes=[['101322','FFFFFF','A78BFA'],['F1F5F9','172554','2563EB'],['073B3A','FFFFFF','5EEAD4'],['282014','FFF7ED','F59E0B'],['FDF2F8','831843','DB2777'],['111827','F9FAFB','38BDF8']];
function theme(n){return themes[Number(n)%themes.length]||themes[0]}
function validate(slides){if(!Array.isArray(slides)||slides.length<1||slides.length>20)throw Error('Invalid slides');return slides.map(s=>({title:String(s.title||'').slice(0,150),bullets:(Array.isArray(s.bullets)?s.bullets:[]).slice(0,6).map(x=>String(x).slice(0,250))}))}
const usage=new Map();
app.post('/api/generate',auth,async(req,res)=>{
 const {topic,language,count}=req.body;const n=Number(count);
 if(typeof topic!=='string'||!topic.trim()||topic.length>500||!Number.isInteger(n)||n<3||n>20||!['uz','ru','en'].includes(language))return res.status(400).json({error:'Invalid input'});
 if(!process.env.GEMINI_API_KEY)return res.status(503).json({error:'AI key not configured'});
 const id=req.user.id;const day=new Date().toISOString().slice(0,10);const key=id+':'+day;
 if((usage.get(key)||0)>=5)return res.status(429).json({error:'Daily limit reached'});
 usage.set(key,(usage.get(key)||0)+1);
 try{
 const model=process.env.GEMINI_MODEL||'gemini-3.5-flash-lite';
 const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',{method:'POST',headers:{'x-goog-api-key':process.env.GEMINI_API_KEY,'Content-Type':'application/json'},body:JSON.stringify({contents:[{parts:[{text:'Create a factual presentation. Return a JSON object with slides array, each slide has title and bullets (3 to 5 short strings). Do not invent statistics. Follow requested language and slide count. '+JSON.stringify({topic,language,count:n})}]}],generationConfig:{responseMimeType:'application/json'}}),signal:AbortSignal.timeout(90000)});
 if(!r.ok)throw Error('Gemini provider error');
 const j=await r.json();const raw=j.candidates[0].content.parts.filter(p=>!p.thought).map(p=>p.text||'').join('');const slides=validate(JSON.parse(raw).slides);
 res.json({slides});
 }catch(e){usage.set(key,Math.max(0,(usage.get(key)||1)-1));res.status(502).json({error:'AI generation failed; try again.'})}
});
app.post('/api/export',auth,async(req,res)=>{
 try{
 const slides=validate(req.body.slides);const [bg,fg,accent]=theme(req.body.theme);
 if(req.body.format==='pptx'){
 const ppt=new PptxGenJS();ppt.layout='LAYOUT_WIDE';
 slides.forEach((s,i)=>{const p=ppt.addSlide();p.background={color:bg};p.addText('slideX AI  /  '+String(i+1).padStart(2,'0'),{x:.6,y:.3,w:12,h:.4,fontSize:12,color:accent});p.addText(s.title,{x:.7,y:1,w:12,h:1.3,fontSize:30,bold:true,color:fg,fit:'shrink'});p.addText(s.bullets.join('\n\n'),{x:.8,y:2.5,w:11.7,h:4.4,fontSize:21,color:fg,fit:'shrink'});});
 const buf=await ppt.write({outputType:'nodebuffer'});res.attachment('slideX.pptx').send(buf);
 }else if(req.body.format==='pdf'){
 const doc=new PDFDocument({autoFirstPage:false,size:[960,540],margin:40});res.attachment('slideX.pdf');doc.pipe(res);
 const font=process.env.PDF_FONT||'/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';
 try{doc.font(font)}catch{doc.font('Helvetica')}
 slides.forEach((s,i)=>{doc.addPage();doc.rect(0,0,960,540).fill('#'+bg);doc.fillColor('#'+accent).fontSize(13).text('slideX AI / '+(i+1),40,25);doc.fillColor('#'+fg).fontSize(28).text(s.title,40,70,{width:880,height:100});doc.fontSize(17).text(s.bullets.map(b=>'• '+b).join('\n\n'),40,185,{width:880,height:320});});doc.end();
 }else res.sendStatus(400);
 }catch(e){if(!res.headersSent)res.status(400).json({error:'Export failed'});else res.end()}
});
async function telegram(method,body){const r=await fetch('https://api.telegram.org/bot'+token+'/'+method,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const j=await r.json();if(!j.ok)throw Error(method+' failed');return j}
app.post('/telegram',async(req,res)=>{
 if(req.get('X-Telegram-Bot-Api-Secret-Token')!==secret)return res.sendStatus(403);
 res.sendStatus(200);const m=req.body.message;if(m?.chat?.type==='private'&&m.text?.startsWith('/start')&&base){try{await telegram('sendMessage',{chat_id:m.chat.id,text:'slideX AI — prezentatsiya yarating!',reply_markup:{inline_keyboard:[[{text:'Mini App',web_app:{url:base}}]]}})}catch(e){console.error(e.message)}}
});
app.get('/health',(_,res)=>res.json({ok:true}));
app.listen(process.env.PORT||3000,async()=>{if(token&&base){try{await telegram('setWebhook',{url:base+'/telegram',secret_token:secret});await telegram('setChatMenuButton',{menu_button:{type:'web_app',text:'slideX AI',web_app:{url:base}}});console.log('Telegram connected')}catch(e){console.error(e.message)}}});
