/* Verbindung zur geschützten Familiendatenbank. */
const SB_URL="https://ytkmrejakmgxegkryrta.supabase.co";
const SB_KEY="sb_publishable_wNeoaXn6Okm5XRg9vTlYuQ_zKEcAOM4";
const assetCache=new Map();
window.siteAssetUrl=id=>assetCache.get(id)||"";
let cloudClient, cloudUser, cloudAdmin=false, quizCache=null;
const cloudReady=(async()=>{
  const panel=document.createElement("div");
  panel.style.cssText="position:fixed;inset:0;z-index:2000;background:#0c241d;color:#f3ead2;display:grid;place-items:center;padding:1.5rem";
  panel.innerHTML='<div style="max-width:400px;width:100%"><h2>Familien-Login</h2><p>Mit deiner eingeladenen E-Mail-Adresse anmelden.</p><form><input type="email" required placeholder="E-Mail-Adresse" aria-label="E-Mail-Adresse" style="width:100%;margin-bottom:1rem"><input type="password" autocomplete="current-password" aria-label="Passwort" placeholder="Passwort" hidden style="width:100%;margin-bottom:1rem"><button type="submit">Anmeldelink senden</button> <button type="button" class="leise" id="login-mode">Mit Passwort anmelden</button></form><p role="status"></p></div>';
  document.body.appendChild(panel);
  const status=panel.querySelector('[role="status"]');
  status.textContent="Verbindung wird hergestellt …";
  try{
    const {createClient}=await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    cloudClient=createClient(SB_URL,SB_KEY);
    const form=panel.querySelector("form"), email=form.querySelector('input[type="email"]'), password=form.querySelector('input[type="password"]'), mode=panel.querySelector("#login-mode"), submit=form.querySelector('button[type="submit"]');
    let passwordMode=false;
    mode.onclick=()=>{
      passwordMode=!passwordMode;password.hidden=!passwordMode;password.required=passwordMode;
      submit.textContent=passwordMode?"Anmelden":"Anmeldelink senden";
      mode.textContent=passwordMode?"Anmeldelink verwenden":"Mit Passwort anmelden";status.textContent="";
    };
    form.onsubmit=async e=>{
      e.preventDefault();submit.disabled=true;status.textContent=passwordMode?"Anmeldung läuft …":"Link wird gesendet …";
      try{
        const result=passwordMode
          ? await cloudClient.auth.signInWithPassword({email:email.value.trim(),password:password.value})
          : await cloudClient.auth.signInWithOtp({email:email.value.trim(),options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}});
        const error=result.error;
        if(!error){status.textContent=passwordMode?"Angemeldet.":"Bitte öffne den Link in deiner E-Mail.";return}
        if(error.code==="over_email_send_rate_limit"||error.code==="over_request_rate_limit"||error.status===429)
          status.textContent="Zu viele E-Mails wurden angefordert. Bitte warte etwas und versuche es später erneut.";
        else if(error.code==="email_address_not_authorized")
          status.textContent="Supabase erlaubt den E-Mail-Versand an diese Adresse noch nicht. Bitte wende dich an den Quizmaster.";
        else if(passwordMode)status.textContent="E-Mail oder Passwort stimmt nicht. Prüfe deine Eingaben.";
        else status.textContent="Der Link konnte nicht gesendet werden. Prüfe die E-Mail-Adresse oder versuche es später erneut.";
      }catch(e){status.textContent="Verbindung fehlgeschlagen. Bitte versuche es erneut."}
      finally{submit.disabled=false;password.value=""}
    };
    let resolveReady, activated=false, activationPending=false;
    const ready=new Promise(r=>resolveReady=r);
    async function activate(session){
      if(!session||activated||activationPending)return;
      activationPending=true;
      try {
      const {data:allowed,error}=await cloudClient.rpc("is_invited_family");
      if(error||!allowed){await cloudClient.auth.signOut();status.textContent="Dieses Konto ist nicht eingeladen.";return}
      cloudUser=session.user;
      const a=await cloudClient.rpc("is_site_admin");cloudAdmin=!a.error&&a.data===true;
      if(cloudAdmin){const q=await cloudClient.from("site_quiz").select("id,questions").in("id",[1,2]);if(q.error)throw q.error;quizCache=q.data.find(x=>x.id===1).questions;window.siteFinalAnswer=q.data.find(x=>x.id===2).questions}
      activated=true;panel.remove();
      const hint=document.getElementById("konto-hinweis");
      if(hint)hint.textContent="Angemeldet als "+session.user.email;
      const luan=[...document.querySelectorAll("#torwahl button")].find(b=>b.textContent==="Luan");
      if(luan&&!cloudAdmin){luan.disabled=true;luan.title="Nur für den Quizmaster"}
      if(!document.getElementById("cloud-logout")){
        const out=document.createElement("button");out.id="cloud-logout";out.textContent="Abmelden";out.className="leise";
        out.onclick=async()=>{out.disabled=true;await cloudClient.auth.signOut();localStorage.removeItem("ich");location.replace(location.pathname)};
        document.querySelector("footer").appendChild(out);
        const pw=document.createElement("button");pw.className="leise";pw.textContent="Passwort setzen";
        pw.onclick=()=>{
          if(document.getElementById("password-dialog"))return;
          const d=document.createElement("dialog");d.id="password-dialog";
          d.innerHTML='<form><h3>Passwort setzen</h3><p>Mindestens 12 Zeichen.</p><input type="password" autocomplete="new-password" required minlength="12" aria-label="Neues Passwort" placeholder="Neues Passwort"><input type="password" autocomplete="new-password" required minlength="12" aria-label="Passwort wiederholen" placeholder="Passwort wiederholen"><p role="status"></p><button type="submit">Speichern</button> <button type="button" class="leise">Schließen</button></form>';
          document.body.appendChild(d);d.querySelector('button[type="button"]').onclick=()=>d.close();
          d.onclose=()=>d.remove();
          d.querySelector("form").onsubmit=async e=>{
            e.preventDefault();const inputs=d.querySelectorAll("input"),st=d.querySelector('[role="status"]');
            if(inputs[0].value!==inputs[1].value){st.textContent="Die Passwörter stimmen nicht überein.";return}
            const {error}=await cloudClient.auth.updateUser({password:inputs[0].value});
            if(error){st.textContent="Passwort konnte nicht gesetzt werden. Bitte melde dich erneut an.";return}
            d.close();alert("Passwort gespeichert.");
          };d.showModal();
        };
        document.querySelector("footer").appendChild(pw);
      }
      resolveReady();
      } finally { activationPending=false; }
    }
    cloudClient.auth.onAuthStateChange((event,session)=>{setTimeout(()=>activate(session).catch(()=>{status.textContent="Verbindung fehlgeschlagen."}),0)});
    const {data,error}=await cloudClient.auth.getSession();
    if(error)status.textContent="Bitte erneut anmelden.";else if(data.session)await activate(data.session);else status.textContent="";
    await ready;
  }catch(e){status.textContent="Verbindung fehlgeschlagen. Bitte lade die Seite neu."}
})();
function cloudError(error){if(error)throw error}
let rows=[], subs=[], lastRows="", refreshBusy=false;
async function refreshSite(){
  if(refreshBusy)return;refreshBusy=true;
  try{
    const {data,error}=await cloudClient.from("site_documents").select("path,collection,data").order("path");cloudError(error);
    const assets=await cloudClient.from("site_assets").select("id");cloudError(assets.error);
    const missing=assets.data.map(x=>x.id).filter(id=>!assetCache.has(id));
    if(missing.length){const a=await cloudClient.from("site_assets").select("id,content").in("id",missing);cloudError(a.error);a.data.forEach(x=>assetCache.set(x.id,x.content))}
    const signature=JSON.stringify(data);
    if(signature!==lastRows){rows=data;lastRows=signature;subs.forEach(deliver)}
  }catch(e){console.warn("Familiendaten konnten nicht aktualisiert werden.",e.message)}finally{refreshBusy=false}
}
function deliver(sub){
  const found=rows.filter(r=>sub.doc?r.path===sub.path:r.collection===sub.path);
  const sig=JSON.stringify(found);if(sub.sig===sig)return;sub.sig=sig;
  if(sub.doc){const r=found[0];sub.cb({exists:!!r,metadata:{fromCache:false},data:()=>r?r.data:undefined})}
  else sub.cb({docs:found.map(r=>({id:r.path.split("/")[1],data:()=>r.data})),metadata:{fromCache:false}});
}
async function writeSite(path,value,mode){
  await cloudReady;
  let result;
  if(mode==="claim")result=await cloudClient.rpc("site_claim_wish",{p:path,claimant:value.claimedBy});
  else if(mode==="delete")result=await cloudClient.from("site_documents").delete().eq("path",path).select("path");
  else if(mode==="update"){
    const old=rows.find(r=>r.path===path);if(!old)throw Error("Eintrag fehlt");
    result=await cloudClient.from("site_documents").update({data:{...old.data,...value}}).eq("path",path).select("path");
  }else result=await cloudClient.from("site_documents").upsert({path,data:value,owner_id:cloudUser.id}).select("path");
  if(result.error){alert("Speichern fehlgeschlagen. Bitte prüfe deine Berechtigung.");throw result.error}
  if(mode!=="claim"&&Array.isArray(result.data)&&!result.data.length){alert("Keine Berechtigung für diesen Eintrag.");throw Error("Kein Zugriff")}
  await refreshSite();
}
function subscribe(path,doc,cb){const s={path,doc,cb};subs.push(s);cloudReady.then(()=>{if(lastRows)deliver(s)});return ()=>{subs=subs.filter(x=>x!==s)}}
function siteDoc(path){
  return {
    onSnapshot(cb){return subscribe(path,true,cb)},
    set(v){return writeSite(path,v,"set")},
    update(v){return writeSite(path,v,path.startsWith("wishes/")?"claim":"update")},
    delete(){return writeSite(path,null,"delete")}
  };
}
const siteDb={
  doc:siteDoc,
  collection(name){return {
    orderBy(){return this},onSnapshot(cb){return subscribe(name,false,cb)},
    doc(id){return siteDoc(name+"/"+id)},
    add(v){return writeSite(name+"/"+crypto.randomUUID(),v,"set")}
  }}
};
const siteAssets={
  async upload(blob){
    await cloudReady;
    const content=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(blob)});
    if(!content||content.length>=250000)throw Error("Foto zu groß");
    const id=crypto.randomUUID();const {error}=await cloudClient.from("site_assets").insert({id,content,owner_id:cloudUser.id});cloudError(error);
    assetCache.set(id,content);return {id};
  },
  async delete(id){await cloudReady;const {error}=await cloudClient.from("site_assets").delete().eq("id",id);cloudError(error);assetCache.delete(id)}
};
window.familien={async use(kind){
  await cloudReady;
  if(kind==="db")return siteDb;
  if(kind==="assets")return siteAssets;
  if(kind==="user")return {can:async()=>true,isOwner:async()=>cloudAdmin,id:async()=>cloudUser.id};
  return null;
}};
window.loadSiteQuiz=async()=>{await cloudReady;return quizCache||[]};
window.checkSiteCode=async code=>{await cloudReady;const {data,error}=await cloudClient.rpc("site_check_code",{candidate:code});return !error&&data===true};
cloudReady.then(async()=>{
  if(!cloudUser)return;
  await refreshSite();
  setInterval(()=>{if(!document.hidden)refreshSite()},4000);
  window.addEventListener("focus",refreshSite);
});
