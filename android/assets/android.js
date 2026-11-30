(()=>{
 const a=window.YaadAndroid; if(!a)return;
 let serial=0;const pending=new Map();
 const call=(fn,...args)=>new Promise((resolve,reject)=>{const id=String(++serial);pending.set(id,{resolve,reject});a[fn](id,...args)});
 window.yaadNative=call;
 window.yaadResult=(id,ok,value)=>{const item=pending.get(id);if(!item)return;pending.delete(id);ok?item.resolve(value):item.reject(new Error(value))};
 const network=window.fetch.bind(window);
 window.fetch=async(input,options)=>{const u=new URL(input instanceof Request?input.url:input,location.href);if(u.origin===location.origin&&u.pathname==='/api/gemini'){try{const value=await call('request',options.body);return new Response(value,{headers:{'Content-Type':'application/json'}})}catch{return new Response('{}',{status:503})}}return network(input,options)};
 class Recognition{start(){this.stopped=false;call('listen',this.lang||'hi-IN').then(text=>{if(!this.stopped)this.onresult?.({results:[[{transcript:text}]]})},()=>{if(!this.stopped)this.onerror?.()}).finally(()=>this.onend?.())}abort(){this.stopped=true}}
 window.SpeechRecognition=Recognition;
 class Utterance{constructor(text){this.text=text}}
 Object.defineProperty(window,'SpeechSynthesisUtterance',{value:Utterance,configurable:true});
 Object.defineProperty(window,'speechSynthesis',{value:{cancel:()=>a.silence(),speak:u=>{u.onstart?.();call('speak',u.text,u.lang||'hi-IN').then(()=>u.onend?.(),()=>u.onerror?.())}},configurable:true});
 class Notification{static get permission(){return a.notificationState()}static async requestPermission(){return call('permission')}constructor(title,opts){a.notify(title,opts.body,opts.tag)}}
 Object.defineProperty(window,'Notification',{value:Notification,configurable:true});
 Object.defineProperty(navigator,'serviceWorker',{value:{register:async()=>null,getRegistration:async()=>null},configurable:true});
 window.open=url=>{a.openLink(String(url));return null};
 const observer=new MutationObserver(()=>{const parent=document.querySelector('.settingspanel');if(parent&&!parent.querySelector('[data-backend]')){const b=document.createElement('button');b.dataset.backend='1';b.textContent='Gemini server';b.onclick=()=>a.configure();parent.append(b)}});observer.observe(document.documentElement,{subtree:true,childList:true});
})();

