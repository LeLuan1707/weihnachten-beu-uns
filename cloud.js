/* Supabase-Anbindung für Weihnachten bei uns. */
const SUPABASE_URL = "https://ytkmrejakmgxegkryrta.supabase.co";
const SUPABASE_KEY = "sb_publishable_wNeoaXn6Okm5XRg9vTlYuQ_zKEcAOM4";
async function startCloud() {
  const panel = document.createElement("div");
  panel.id = "cloud-login";
  panel.style.cssText = "position:fixed;inset:0;z-index:1000;background:#0c241d;color:#f3ead2;display:grid;place-items:center;padding:1.5rem";
  panel.innerHTML = '<div style="max-width:400px;width:100%"><h2>Familien-Login</h2><p>Bitte melde dich mit deiner eingeladenen E-Mail-Adresse an.</p><form id="cloud-form"><input id="cloud-email" type="email" required placeholder="E-Mail-Adresse" style="width:100%;margin-bottom:1rem"><button type="submit">Anmeldelink senden</button></form><p id="cloud-status" role="status"></p></div>';
  document.body.appendChild(panel);
  const status = panel.querySelector("#cloud-status");
  status.textContent = "Verbindung wird hergestellt …";
  let client;
  try {
    const {createClient} = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    client = createClient(SUPABASE_URL, SUPABASE_KEY);
  } catch(e) { status.textContent = "Die Verbindung konnte nicht geladen werden. Bitte lade die Seite erneut."; return; }
  let started = false, timer;
  async function activate(session) {
    if (!session) { status.textContent = ""; return; }
    const {data:allowed,error} = await client.rpc("is_invited_family");
    if (error || !allowed) { await client.auth.signOut(); status.textContent="Dieses Konto hat noch keinen Familienzugang."; return; }
    if (started) return;
    started = true;
    const uid = session.user.id;
    const callbacks = {};
    let cache = {};
    function snapshot(name) {
      return {docs:(cache[name]||[]).map(r=>({id:r.id,data:()=>r.data}))};
    }
    function emit(name) { if(callbacks[name]) callbacks[name].forEach(cb=>cb(snapshot(name))); }
    async function refresh() {
      const {data,error} = await client.from("family_entries").select("id,collection,data").order("id");
      if(error) { document.getElementById("lokalhinweis").textContent="Daten konnten nicht geladen werden. Bitte prüfe deine Verbindung."; return; }
      const next = {wishes:[],geschenke:[],buch:[]};
      for(const row of data) if(next[row.collection]) next[row.collection].push(row);
      const changed=Object.keys(next).filter(n=>JSON.stringify(next[n])!==JSON.stringify(cache[n]||[]));
      cache=next;
      changed.forEach(emit);
      document.getElementById("lokalhinweis").textContent="Mit der Familiendatenbank verbunden.";
    }
    async function save(name,id,value,mode) {
      let result;
      if(mode==="insert") result=await client.from("family_entries").insert({id,collection:name,data:value,owner_id:uid});
      else if(mode==="delete") result=await client.from("family_entries").delete().eq("id",id).eq("owner_id",uid).select("id");
      else if(mode==="claim") result=await client.rpc("claim_family_wish",{entry_id:id,claimant:value.claimedBy});
      else result=await client.from("family_entries").upsert({id,collection:name,data:value,owner_id:uid}).select("id");
      if(result.error) { alert("Speichern fehlgeschlagen: "+result.error.message); throw result.error; }
      await refresh();
    }
    function collection(name) {
      return {
        orderBy(){return this},
        onSnapshot(cb){(callbacks[name]||(callbacks[name]=[])).push(cb);cb(snapshot(name))},
        add(value){return save(name,crypto.randomUUID(),value,"insert")},
        doc(id){return {
          set(value){return save(name,id,value,"set")},
          update(value){return save(name,id,value,"claim")},
          delete(){return save(name,id,null,"delete")}
        }}
      };
    }
    db={collection};dbWrite=true;canWrite=!!me && me!=="Gast";
    db.collection("wishes").orderBy("t").onSnapshot(sn=>{wishes=sn.docs.map(d=>({...d.data(),id:d.id})).sort((a,b)=>a.t-b.t);renderW()});
    db.collection("geschenke").orderBy("t").onSnapshot(sn=>{gifts=sn.docs.map(d=>({...d.data(),id:d.id}));renderG()});
    db.collection("buch").onSnapshot(sn=>{buchdaten={};sn.docs.forEach(d=>buchdaten[d.id]=d.data());renderB()});
    panel.remove();
    const out=document.createElement("button");out.className="leise";out.textContent="Abmelden";
    out.style.marginLeft=".5rem";out.onclick=async()=>{await client.auth.signOut();localStorage.removeItem("ich");location.href=location.pathname};
    document.querySelector("footer").appendChild(out);
    await refresh();
    timer=setInterval(()=>{if(!document.hidden)refresh()},12000);
    window.addEventListener("focus",refresh);
  }
  panel.querySelector("form").onsubmit=async e=>{
    e.preventDefault();status.textContent="Anmeldelink wird gesendet …";
    const {error}=await client.auth.signInWithOtp({email:panel.querySelector("input").value.trim(),options:{shouldCreateUser:false,emailRedirectTo:location.origin+location.pathname}});
    status.textContent=error ? "Anmeldung nicht möglich. Prüfe, ob du eingeladen wurdest." : "Bitte öffne den Anmeldelink aus deiner E-Mail.";
  };
  client.auth.onAuthStateChange((event,session)=>{setTimeout(()=>{if(session)activate(session)},0)});
  const {data,error}=await client.auth.getSession();
  if(error) status.textContent="Bitte melde dich erneut an.";
  else await activate(data.session);
}
