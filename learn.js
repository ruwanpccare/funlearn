(() => {
  const $ = (s) => document.querySelector(s);
  const cfg = window.FUNLEARN_CONFIG || {};
  const sb = cfg.supabaseUrl && cfg.supabaseKey && window.supabase
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey) : null;
  const home = () => location.replace("index.html");
  if (!sb) return home();

  let lang = "si";
  try { lang = localStorage.getItem("funlearn-lang") || "si"; } catch {}
  if (!window.FUNLEARN_I18N[lang]) lang = "si";
  const t = (k) => window.FUNLEARN_I18N[lang][k] || k;
  let profile = null;

  const SUBJECTS = [["📖", "subSinhala"], ["🔢", "subMath"], ["🔤", "subEnglish"], ["🔬", "subScience"]];

  function render() {
    document.documentElement.lang = lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
    document.querySelectorAll("[data-i18n-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
    $("#lang").value = lang;
    if (!profile) return;
    $("#welcome").textContent = t("welcome").replace("{name}", profile.child_name);
    const grid = $("#subjects");
    grid.replaceChildren();
    for (const [icon, key] of SUBJECTS) {
      const card = document.createElement("div");
      card.className = "card";
      const i = document.createElement("span"); i.className = "ico"; i.textContent = icon;
      const b = document.createElement("b"); b.textContent = t(key);
      const s = document.createElement("small"); s.textContent = t("comingSoon");
      card.append(i, b, s);
      grid.append(card);
    }
  }

  $("#lang").addEventListener("change", (e) => {
    lang = e.target.value;
    try { localStorage.setItem("funlearn-lang", lang); } catch {}
    render();
  });
  $("#logout").addEventListener("click", async () => { await sb.auth.signOut(); home(); });

  (async () => {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) return home();
    const { data, error } = await sb.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
    if (error || !data) return home(); // index.html asks for the missing child details
    profile = data;
    $("main").hidden = false;
    render();
    sb.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") home(); });
  })();
  render();
})();
