(() => {
  const views = [...document.querySelectorAll(".view")];
  const links = [...document.querySelectorAll(".nav a")];
  const sidebar = document.getElementById("sidebar");
  const menu = document.getElementById("menu-toggle");

  function closeMenu() {
    sidebar.classList.remove("open");
    menu.setAttribute("aria-expanded", "false");
  }
  menu.addEventListener("click", () => {
    const open = sidebar.classList.toggle("open");
    menu.setAttribute("aria-expanded", String(open));
  });

  function route() {
    let hash = location.hash.slice(1);
    try { hash = decodeURIComponent(hash); } catch (_) {}
    const [routeId, anchor] = (hash || "start").split("--");
    const view = views.find(v => v.dataset.view === routeId) || views[0];
    const id = view.dataset.view;
    views.forEach(v => { v.hidden = v !== view; });
    links.forEach(a => {
      if (a.dataset.route === id) a.setAttribute("aria-current", "page");
      else a.removeAttribute("aria-current");
    });
    const title = view.querySelector("h1");
    document.title = id === "start" ? "WORK 3031 – Jarvis für alle" : title.textContent + " · WORK 3031 – Jarvis für alle";
    closeMenu();
    const target = anchor && document.getElementById(anchor);
    if (target) {
      target.scrollIntoView({behavior:"instant", block:"start"});
    } else {
      window.scrollTo({top:0, behavior:"instant"});
    }
    updateProgress();
  }

  function updateProgress() {
    const max = document.documentElement.scrollHeight - innerHeight;
    document.getElementById("progress").style.width = (max > 0 ? Math.min(100, scrollY / max * 100) : 0) + "%";
  }
  addEventListener("hashchange", route);
  addEventListener("scroll", updateProgress, {passive:true});
  document.querySelector(".nav").addEventListener("click", e => {
    if (e.target.closest("a")) closeMenu();
  });
  // Close the mobile chat when following a chapter citation so the reader can see the passage.
  document.getElementById("messages").addEventListener("click", e => {
    const a = e.target.closest("a");
    if (a && innerWidth <= 800) document.getElementById("chat-close").click();
  });

  const canvas = document.getElementById("stars");
  const ctx = canvas.getContext("2d");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0, height = 0, stars = [], frame = 0, last = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    width = innerWidth; height = innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const count = Math.min(150, Math.round(width * height / 9000));
    stars = Array.from({length:count}, () => ({
      x:Math.random()*width, y:Math.random()*height,
      r:Math.random()*1.1+.25, p:Math.random()*Math.PI*2,
      gold:Math.random()<.18
    }));
    draw(0);
  }
  function draw(time) {
    ctx.clearRect(0,0,width,height);
    for (const s of stars) {
      const alpha = .3 + .45 * (1 + Math.sin(time/1800+s.p))/2;
      ctx.globalAlpha = alpha;
      ctx.fillStyle = s.gold ? "#ffd88a" : "#dcecff";
      ctx.beginPath(); ctx.arc(s.x,s.y,s.r,0,Math.PI*2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  function loop(time) {
    frame = 0;
    if (document.hidden || reduced.matches) return;
    if (time-last > 40) { draw(time); last=time; }
    frame = requestAnimationFrame(loop);
  }
  function sync() {
    document.body.classList.toggle("paused", document.hidden);
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    if (!document.hidden) {
      if (reduced.matches) draw(0);
      else frame = requestAnimationFrame(loop);
    }
  }
  addEventListener("resize", resize);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", sync);
  resize(); sync(); route();
})();
