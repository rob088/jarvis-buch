(() => {
  const $ = id => document.getElementById(id);
  const config = window.JARVIS_CONFIG || {aiEndpoint:""};
  const book = window.JARVIS_BOOK;
  const chat = $("chat"), launch = $("chat-launch");
  const history = [];
  let returnFocus = null;

  const stop = new Set(("der die das den dem des ein eine einer eines einem einen und oder aber ist sind war wird werden wurde wie was wer wo wann warum welche welcher welches welchen wieso weshalb ich du er sie es wir ihr mich mir dich dir mir mein meine meinen meinem meiner dein deine deinen deinem dein kann kannst können soll sollte muss muss ich möchte will bitte mir zu zum zur mit von vom für auf aus bei in im ins an am als auch noch nur so sich nicht kein keine gibt gibt's hat habe haben hab bin bist sein man etwas was denn mal ja nein über unter nach vor um durch dass da dann hier dort jetzt heute jarvis erzähl erkläre erklaere sag zeig hilfe ab the a an to").split(/\s+/));

  function normalize(s) {
    return s.toLowerCase().replace(/ß/g,"ss").replace(/ä/g,"ae").replace(/ö/g,"oe").replace(/ü/g,"ue").normalize("NFKD").replace(/[\u0300-\u036f]/g,"");
  }
  function stem(w) {
    if (w.length <= 4) return w;
    for (const suffix of ["ungen","ung","ischen","ische","heit","keit","enen","ern","en","er","es","em","e","n","s"]) {
      if (w.endsWith(suffix) && w.length-suffix.length >= 4) return w.slice(0,-suffix.length);
    }
    return w;
  }
  function tokens(s) {
    return (normalize(s).match(/[a-z0-9]+/g)||[])
      .filter(w => w.length>1 && !stop.has(w))
      .map(stem);
  }

  const groups = [
    "tag tagesrhythmus tagesablauf morgen morgens abend alltag routine routinen tagesplan zeitblock",
    "mail mails email emails posteingang postfach triagieren sortieren nachrichten",
    "briefing morning morgenbriefing lagebericht uebersicht zusammenfassung",
    "sprache sprachbefehle sprachbefehl sprechen diktieren diktat sprachmemo voice reden diktiere",
    "freigabe freigaben erlaubnis genehmigung genehmigen senden absenden veroeffentlichen luftschleuse sicherheit grenzen kontrolle human",
    "unterbot unterbots unterboten delegation delegieren spezialisten team schwarm botbots bots bot mitarbeiter",
    "start starten anfangen anfang beginn beginnen einstieg einrichten onboarding setup erste ersten sieben",
    "engpass engpaesse bottleneck problem probleme blockiert klemmt",
    "verkauf verkaufen angebot angebote kunden kunde sales einwaende",
    "termin termine kalender lead leads anfrage interessent",
    "recherche recherchieren suchen quellen fakten informationen",
    "woche wochenrueckblick rueckblick review aar debrief nachbesprechung retrospektive feedback",
    "fehler misserfolg scheitern verantwortung ownership verantwortlich",
    "gedaechtnis erinnern merken speichern wissen kontext notizen",
    "stress chaos prioritaet prioritaeten priorisieren fokussieren fokus",
    "seal seals navy military fuehrung extreme jocko willink babin",
    "prompt auftrag befehl instruktion formulieren",
    "abwesenheit weg urlaub passiert verpasst",
    "mentor mentoren rohn jim zitat zitate",
    "skalieren skalierung wachsen wachstum langfristig 90 tage flugplan",
    "werkzeug werkzeuge tools tools verbinden anbindung anbindungen drive",
    "checkliste cheat sheet kurzuebersicht spickzettel schnellreferenz"
  ].map(g => new Set(g.split(/\s+/).map(w => stem(normalize(w)))));

  const docs = book.index.map(d => ({
    ...d,
    body:tokens(d.text),
    head:tokens(d.section),
    titleTokens:tokens(d.title),
    lines:d.text.split("\n")
  }));
  const avg = docs.reduce((n,d)=>n+d.body.length,0)/docs.length;
  const df = new Map();
  for (const d of docs) for (const w of new Set([...d.body,...d.head,...d.titleTokens])) df.set(w,(df.get(w)||0)+1);

  function related(a,b) {
    if (a===b) return 1;
    if (a.length>=5 && b.length>=5 && (a.includes(b)||b.includes(a))) return .8;
    return 0;
  }
  function idf(w) { return Math.log(1+(docs.length-(df.get(w)||0)+.5)/((df.get(w)||0)+.5)); }

  function queryTerms(q) {
    const base=[...new Set(tokens(q))].filter(w=>!["bedeutet","funktioniert","funktioniere","arbeiten","arbeite","brauche","braucht","mache","machen","mache","erzahlen","erzahl","nutze","nutzen","richtig"].includes(w));
    const terms=new Map(base.map(w=>[w,1]));
    for (const w of base) for (const g of groups) if(g.has(w)) for(const x of g) if(!terms.has(x)) terms.set(x,.38);
    return {base,terms};
  }

  function scoreWords(words, terms) {
    let total=0;
    const counts=new Map();
    for(const w of words) counts.set(w,(counts.get(w)||0)+1);
    for(const [q,weight] of terms) {
      let best=0;
      for(const [w,c] of counts) {
        const sim=related(q,w);
        if(sim) best=Math.max(best,sim*(c/(c+1.2)));
      }
      total += best*weight*idf(q);
    }
    return total;
  }

  const intents = [
    {re:/(fang|angef|anfang|beginn|start|einstieg|einsteig|erste[nrs]? schritt|onboarding|einricht)/, target:"2.4 Der 7-Tage-Onboarding-Plan"},
    {re:/(e ?mail|mails?|posteingang|postfach|triage)/, target:"3.2 Die sechs", line:/Mail-Triage/},
    {re:/(freigab|darf|selbststaendig|eigenmaechtig|absenden|veroeffentlich|human.in|luftschleuse)/, target:"3.4"},
    {re:/(tagesrhythmus|struktur.*tag|tag.*struktur|meinen tag|tagesablauf|alltag)/, target:"3.1"},
    {re:/(sprachbefehl|sprachmemo|diktier|sprechen|richtig formulier)/, target:"3.3"},
    {re:/(unterbot|delegier|delegation|mehrere bots)/, target:"4.1"},
    {re:/(morgen.?briefing|morning|morgens)/, target:"3.5"},
    {re:/(wochenrueckblick|woche.*auswert|woche.*rueckblick)/, target:"3.2 Die sechs", line:/Wochenrückblick:/},
    {re:/(extreme ownership|radikale.*verantwortung)/, target:"5.2"},
    {re:/(gedaechtnis|merken|erinnern)/, target:"3.6"},
    {re:/(was ist (ein )?jarvis|wer ist jarvis|chatbot)/, target:"2.1"},
    {re:/(recherche|recherchier)/, target:"3.2 Die sechs", line:/Recherche/},
    {re:/(termin|lead)/, target:"3.2 Die sechs", line:/Lead/},
    {re:/(waehrend.*weg|verpasst|abwesenheit)/, target:"3.2 Die sechs", line:/Was ist passiert/}
  ];

  function search(q) {
    q=q.replace(/e-?mails?/gi,"Mails");
    const {base,terms}=queryTerms(q);
    const nq=normalize(q);
    const applicable=intents.filter(x=>x.re.test(nq));
    if(!base.length && !applicable.length) return [];
    const scored=docs.map((d,i)=>{
      if(!d.body.length)return {d,score:0,i};
      const norm=1.2/(0.65+0.55*d.body.length/avg);
      let score=scoreWords(d.body,terms)*Math.min(norm,1.5)*1.6;
      score += scoreWords(d.head,terms)*1.4;
      score += scoreWords(d.titleTokens,terms)*.3;
      const all=[...d.body,...d.head];
      const covered=base.filter(b=>all.some(w=>related(b,w)>0)).length;
      score *= .65+.35*(base.length?covered/base.length:0);
      if(d.kind==="glossary")score*=.55;
      if(d.kind==="exercise")score*=.45;
      if(d.kind==="transmission")score*=.65;
      if(d.chapter==="fluglogbuch")score*=.5;
      for(const intent of applicable) {
        if(intent.target.endsWith(".")||/^\d+\.\d+$/.test(intent.target)) {
          if(d.section.startsWith(intent.target+" "))score+=24;
        } else if(d.section.startsWith(intent.target)) {
          if(!intent.line || intent.line.test(d.text)) {
            const bestLine=intent.line?d.lines.findIndex(l=>intent.line.test(l)):-1;
            score += 24;
          }
        }
      }
      return {d,score,i};
    }).filter(x=>x.score>1.2).sort((a,b)=>b.score-a.score);
    return scored.slice(0,5).map(x=>({...x,terms,applicable}));
  }

  function excerpt(result) {
    const {d,terms,applicable=[]}=result;
    if(d.section.startsWith("3.4 ") && d.text.includes("menschliches OK zwingend:")) {
      const rows=d.lines.filter(l=>l.includes(" — selbstständig:"));
      const yes=[],no=[];
      for(const row of rows) {
        const [action,rest]=row.split(" — selbstständig:");
        (rest.trim().startsWith("Ja")?yes:no).push(action);
      }
      return "Jarvis darf selbstständig:\n"+yes.map(x=>"• "+x).join("\n")+"\n\nImmer mit deinem ausdrücklichen OK:\n"+no.map(x=>"• "+x).join("\n");
    }
    const ranked=d.lines.map((line,i)=>{
      let score=scoreWords(tokens(line),terms);
      for(const a of applicable)if(a.line&&a.line.test(line))score+=30;
      return {line,i,score};
    }).sort((a,b)=>b.score-a.score || a.i-b.i);
    if(!ranked.length)return d.text;
    let chosen=[];
    if(d.text.length<=700)return d.text;
    // Start at the strongest passage and include surrounding explanatory lines.
    let start=ranked[0].i;
    const hasLine=applicable.some(a=>a.line);
    if(!hasLine && ranked[0].i>0) {
      const first=ranked.find(r=>r.i===0);
      if(first && first.score>=ranked[0].score*.45)start=0;
    }
    if(hasLine) {
      // Prefer a descriptive definition over a short quoted command when available.
      return ranked[0].line;
    }
    let len=0;
    for(let i=start;i<d.lines.length;i++) {
      const line=d.lines[i];
      if(chosen.length && len+line.length>850)break;
      chosen.push(line);len+=line.length;
      if(chosen.length>=4)break;
    }
    return chosen.join("\n");
  }

  function addMessage(text, who="bot", results=[]) {
    const el=document.createElement("div");
    el.className="msg"+(who==="user"?" user":"");
    el.append(document.createTextNode(text));
    const seen=new Set();
    for(const r of results) {
      const d=r.d;
      if(seen.has(d.anchor)) continue;
      seen.add(d.anchor);
      const a=document.createElement("a");
      a.href="./#"+d.anchor;
      const section=d.section!==d.title ? " — "+d.section : "";
      a.textContent=(seen.size===1?"Weiterlesen: ":"Auch passend: ")+d.label+" · "+d.title+section+" →";
      el.append(a);
    }
    $("messages").append(el);
    $("messages").scrollTop=$("messages").scrollHeight;
    return el;
  }

  addMessage("Willkommen im Cockpit. Ich durchsuche dieses Buch direkt in deinem Browser und zeige dir die passenden Stellen. Was möchtest du wissen?");

  function selectTab(name, focus=false) {
    document.querySelectorAll("[data-tab]").forEach(tab=>{
      const active=tab.dataset.tab===name;
      tab.setAttribute("aria-selected",String(active));
      tab.tabIndex=active?0:-1;
      $("panel-"+tab.dataset.tab).classList.toggle("active",active);
      if(active && focus) tab.focus();
    });
  }
  function openChat(name="ask") {
    if(chat.hidden) returnFocus=document.activeElement;
    chat.hidden=false; launch.hidden=true;
    launch.setAttribute("aria-expanded","true");
    selectTab(name);
    if(name==="ask" && innerWidth>800) $("ask-input").focus();
    else $("tab-"+name).focus();
  }
  function closeChat() {
    chat.hidden=true; launch.hidden=false;
    launch.setAttribute("aria-expanded","false");
    if(returnFocus && document.contains(returnFocus) && returnFocus!==document.body) returnFocus.focus({preventScroll:true});
    else launch.focus({preventScroll:true});
  }
  launch.addEventListener("click",()=>openChat("ask"));
  $("chat-close").addEventListener("click",closeChat);
  document.addEventListener("keydown",e=>{if(e.key==="Escape"&&!chat.hidden)closeChat();});
  document.querySelectorAll("[data-open]").forEach(b=>b.addEventListener("click",()=>openChat(b.dataset.open)));
  const tabs=[...document.querySelectorAll("[data-tab]")];
  tabs.forEach((tab,i)=>{
    tab.addEventListener("click",()=>selectTab(tab.dataset.tab));
    tab.addEventListener("keydown",e=>{
      let n=-1;
      if(e.key==="ArrowRight")n=(i+1)%tabs.length;
      if(e.key==="ArrowLeft")n=(i+tabs.length-1)%tabs.length;
      if(e.key==="Home")n=0;
      if(e.key==="End")n=tabs.length-1;
      if(n>=0){e.preventDefault();selectTab(tabs[n].dataset.tab,true);}
    });
  });

  let busy=false;
  async function ask(question) {
    const q=question.trim();
    if(!q||busy)return;
    addMessage(q,"user");
    $("ask-input").value="";
    const normalized=normalize(q);
    if(/^(hallo|hi|hey|moin|servus|guten morgen|guten tag)[!. ]*$/.test(normalized)) {
      addMessage("Hallo! Stell mir eine Frage zum Buch, zum Beispiel nach Tagesrhythmus, Sprachbefehlen oder Freigaben.");return;
    }
    const results=search(q);
    let answer;
    if(!results.length) {
      answer="Dazu finde ich im Buch keine passende Stelle. Versuch es mit anderen Begriffen, zum Beispiel Mail-Triage, Briefing, Sprachbefehle, Unterbots oder Freigabe.";
    } else {
      answer=excerpt(results[0]);
    }
    let shown=results.slice(0,1);
    const second=results.slice(1).find(r=>r.d.chapter!==results[0]?.d.chapter && r.score>=results[0].score*.55);
    if(second)shown.push(second);

    // Optional backend adapter. The public default is empty and makes no network requests.
    if(config.aiEndpoint) {
      busy=true;
      const pending=addMessage("Einen Moment …");
      const controller=new AbortController();
      const timer=setTimeout(()=>controller.abort(),15000);
      try {
        const response=await fetch(config.aiEndpoint,{
          method:"POST",
          headers:{"Content-Type":"application/json"},
          credentials:"omit",
          signal:controller.signal,
          body:JSON.stringify({
            message:q,
            history:history.slice(-8),
            context:results.map(r=>({chapter:r.d.title,section:r.d.section,text:r.d.text}))
          })
        });
        if(!response.ok)throw new Error("Backend error");
        const data=await response.json();
        if(typeof data.answer!=="string"||!data.answer.trim())throw new Error("Invalid response");
        pending.remove();
        addMessage(data.answer,"bot",shown);
        history.push({role:"user",content:q},{role:"assistant",content:data.answer});
      } catch(_) {
        pending.remove();
        addMessage("Der KI-Dienst ist gerade nicht erreichbar. Hier ist die Antwort aus dem Buch:\n"+answer,"bot",shown);
      } finally {
        clearTimeout(timer);busy=false;
      }
      return;
    }
    addMessage(answer,"bot",shown);
  }
  if(config.aiEndpoint) {
    $("chat-mode").textContent="Jarvis-Chat · KI-Dienst verbunden";
    const footerNote=document.querySelector("footer span:last-child");
    if(footerNote)footerNote.textContent="Keine Tracker. Chatfragen werden an den verbundenen KI-Dienst gesendet. Die Checkliste wird lokal gespeichert.";
  }
  $("ask-form").addEventListener("submit",e=>{e.preventDefault();ask($("ask-input").value);});
  document.querySelectorAll("[data-q]").forEach(b=>b.addEventListener("click",()=>ask(b.dataset.q)));

  const goals=[
    ["Meine Mails sortieren","Sortiere meine Mails in Wichtig, Warten auf Rückmeldung und Info und schreibe kurze Antwort-Entwürfe.","Postfach"],
    ["Meinen Tag planen","Plane meinen Tag mit Zeitblöcken rund um eine Hauptmission.","Kalender"],
    ["Erfahren, was ich verpasst habe","Fasse zusammen, was in meiner Abwesenheit passiert ist: neue wichtige Nachrichten, geänderte Termine und offene Follow-ups.","Postfach"],
    ["Eine Anfrage in einen Termin verwandeln","Schlage zwei bis drei freie Zeitfenster für die neue Anfrage vor und schreibe einen Antwort-Entwurf.","Kalender"],
    ["Ein Thema recherchieren","Recherchiere das Thema, nenne deine Quellen und markiere offene Fragen.","Websuche"],
    ["Meine Woche auswerten","Erstelle einen Wochenrückblick mit den AAR-Fragen: Was war das Ziel, was ist passiert, was behalten wir bei und was ändern wir?","Notizdokument"],
    ["Einen Engpass finden","Prüfe mein Projekt mit dem 5-Schichten-Engpass-Scanner und benenne den größten Engpass.","Notizdokument"],
    ["Ein Angebot verbessern","Prüfe mein Angebot ohne Geschwafel nach dem Engpass-Gesetz und den vier Angebots-Hebeln.","Notizdokument"],
    ["Arbeit an Unterbots verteilen","Zerlege diese Mission in maximal drei Arbeitspakete für spezialisierte Unterbots und benenne die Übergaben.","mehrere Unterbots"],
    ["Ein Dokument erstellen","Erstelle einen strukturierten Entwurf für ein Dokument.","Cloud-Ablage"]
  ];
  goals.forEach((g,i)=>{const o=document.createElement("option");o.value=String(i);o.textContent=g[0];$("p-goal").append(o);});
  function buildPrompt() {
    const g=goals[Number($("p-goal").value)];
    const context=$("p-context").value.trim()||"[Beschreibe hier dein Projekt, die Zielgruppe und den Engpass.]";
    $("p-output").value=[
      "Jarvis, hier ist dein Auftrag.",
      "1. ZIEL: "+g[1],
      "2. KONTEXT: "+context+"\nNutze dafür folgendes Werkzeug: "+$("p-tool").value+".",
      "3. HARTE GRENZEN: Antworte klar und direkt auf Deutsch. Erfinde keine Fakten. Wenn dir Informationen fehlen, sag es. Sende, veröffentliche, buche und kaufe nichts ohne mein ausdrückliches OK.",
      "4. NÄCHSTER SCHRITT: "+$("p-next").value
    ].join("\n\n");
    $("p-output-status").textContent="";
  }
  $("p-goal").addEventListener("change",()=>{
    $("p-tool").value=goals[Number($("p-goal").value)][2];
    buildPrompt();
  });
  ["p-tool","p-context","p-next"].forEach(id=>$(id).addEventListener("input",buildPrompt));
  buildPrompt();

  const storageKey="jarvis-buch-onboarding-v1";
  let done=[];
  try {
    const saved=JSON.parse(localStorage.getItem(storageKey)||"[]");
    if(Array.isArray(saved))done=saved.filter(n=>Number.isInteger(n)&&n>=0&&n<book.onboarding.length);
  } catch(_) {$("storage-note").textContent="Der Browser erlaubt kein dauerhaftes Speichern. Die Checkliste funktioniert nur bis zum Neuladen.";}
  function save() {
    try{localStorage.setItem(storageKey,JSON.stringify(done));}
    catch(_){$("storage-note").textContent="Der Browser erlaubt kein dauerhaftes Speichern. Die Checkliste funktioniert nur bis zum Neuladen.";}
    updateOnboarding();
  }
  function updateOnboarding() {
    [...$("onboard-list").children].forEach((li,i)=>{
      li.classList.toggle("done",done.includes(i));
      li.querySelector("input").checked=done.includes(i);
    });
    $("onboard-progress").value=done.length;
    $("onboard-status").textContent=done.length===7?"Alle 7 Tage abgeschlossen. Willkommen im Orbit!":done.length+" von 7 Tagen abgeschlossen";
  }
  book.onboarding.forEach((d,i)=>{
    const li=document.createElement("li"),label=document.createElement("label");
    const input=document.createElement("input");input.type="checkbox";
    const body=document.createElement("div"),strong=document.createElement("strong"),span=document.createElement("span");
    label.className="check";strong.textContent=d.day+" · "+d.title;span.textContent=d.text;
    input.addEventListener("change",()=>{
      done=done.filter(n=>n!==i);
      if(input.checked)done.push(i);
      save();
    });
    body.append(strong,span);label.append(input,body);li.append(label);$("onboard-list").append(li);
  });
  $("onboard-reset").addEventListener("click",()=>{done=[];save();});
  addEventListener("storage",e=>{
    if(e.key!==storageKey)return;
    try{const v=JSON.parse(e.newValue||"[]");if(Array.isArray(v)){done=v.filter(n=>Number.isInteger(n)&&n>=0&&n<7);updateOnboarding();}}catch(_){}
  });
  updateOnboarding();

  const now=new Date();
  $("b-date").value=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
  function list(value,fallback) {
    const arr=value.split("\n").map(x=>x.trim()).filter(Boolean);
    return (arr.length?arr:[fallback]).map(x=>"- "+x).join("\n");
  }
  function briefing() {
    const type=$("b-type").value;
    const date=$("b-date").value? $("b-date").value.split("-").reverse().join("."):"[Datum]";
    const time=$("b-time").value||"[Uhrzeit]";
    const main=$("b-main").value.trim();
    const context=list($("b-context").value,"[Termine und Kontext ergänzen]");
    const decisions=list($("b-decisions").value,"[Offene Entscheidungen ergänzen]");
    let out;
    if(type==="morning") {
      out="JARVIS MORNING BRIEFING\n"+date+" · "+time+" Uhr\n\nJarvis, gib mir ein Morgen-Briefing, das auf einen Bildschirm passt.\n\n1. HAUPTMISSION (COMMANDER'S INTENT)\n"+(main||"[Eine Hauptmission für heute]")+"\n\n2. VORBEREITET UND PRÜFBEREIT\n[Vorbereitete Ergebnisse und Entwürfe]\n\n3. TERMINE & KONTEXT\n"+context+"\n\n4. ENTSCHEIDUNGEN — MEIN OK\n"+decisions+"\n\n5. TAGESPLAN\n- Morgen-Kommando\n- Tiefenflug am größten Engpass\n- Luftschleuse & Gespräche\n- Abend-Debrief";
    } else if(type==="evening") {
      out="JARVIS ABEND-BRIEFING\n"+date+" · "+time+" Uhr\n\nJarvis, starte unser Abend-Debrief.\n\n1. HAUPTMISSION\n"+(main||"[Heutige Hauptmission]")+"\n\n2. ERLEDIGT\n[Was wurde heute fertig?]\n\n3. ENTSCHIEDEN & KONTEXT\n"+context+"\n\n4. OFFEN\n"+decisions+"\n\n5. MORGEN\n[Eine erste Priorität für morgen]\n\nHalte die Entscheidungen im Gedächtnis fest.";
    } else {
      out="JARVIS MISSIONS-BRIEFING\n"+date+" · "+time+" Uhr\n\n1. COMMANDER'S INTENT\n"+(main||"[Sinn der Mission und Kriterium für Erfolg]")+"\n\n2. PRIMÄR-ENGPASS & KONTEXT\n"+context+"\n\n3. ROLLEN\n- Koordination: Jarvis\n- Spezialisten: [Rollen ergänzen]\n\n4. OFFENE ENTSCHEIDUNGEN\n"+decisions;
    }
    $("b-output").value=out+"\n\nGRENZEN\nKeine erfundenen Fakten. Nichts senden, veröffentlichen, buchen oder kaufen ohne mein ausdrückliches OK.";
    $("b-output-status").textContent="";
  }
  $("b-type").addEventListener("change",()=>{
    const type=$("b-type").value;
    $("b-time").value=type==="evening"?"18:00":"07:30";
    briefing();
  });
  ["b-date","b-time","b-main","b-context","b-decisions"].forEach(id=>$(id).addEventListener("input",briefing));
  $("b-generate").addEventListener("click",briefing);
  briefing();

  document.querySelectorAll("[data-copy]").forEach(b=>b.addEventListener("click",async()=>{
    const field=$(b.dataset.copy),status=$(b.dataset.copy+"-status");
    try {
      if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(field.value);
      else throw new Error("fallback");
      status.textContent="Kopiert.";
    } catch(_) {
      field.focus();field.select();
      let ok=false;
      try{ok=document.execCommand("copy");}catch(_){}
      status.textContent=ok?"Kopiert.":"Text markiert. Bitte manuell kopieren.";
    }
  }));
  $("b-download").addEventListener("click",()=>{
    const blob=new Blob([$("b-output").value],{type:"text/plain;charset=utf-8"});
    const url=URL.createObjectURL(blob);
    const a=document.createElement("a");
    a.href=url;a.download="jarvis-briefing-"+($("b-date").value||"vorlage")+".txt";
    document.body.append(a);a.click();a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
})();
