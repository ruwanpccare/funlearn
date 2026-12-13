(() => {
  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s) => [...document.querySelectorAll(s)];
  const cfg = window.FUNLEARN_CONFIG || {};
  const sb = cfg.supabaseUrl && cfg.supabaseKey && window.supabase
    ? window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseKey)
    : null;

  const goLearn = () => location.assign("learn.html");

  let lang = "si";
  try { lang = localStorage.getItem("funlearn-lang") || "si"; } catch {}
  if (!window.FUNLEARN_I18N[lang]) lang = "si";

  let user = null;      // Supabase auth user
  let profile = null;   // public.profiles row
  let loadedFor = null; // user id already processed

  const t = (key) => window.FUNLEARN_I18N[lang][key] || key;

  /* ---------- language ---------- */
  function applyLanguage() {
    document.documentElement.lang = lang;
    $$("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
    $$("[data-i18n-alt]").forEach((el) => (el.alt = t(el.dataset.i18nAlt)));
    $$("[data-i18n-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
    $$(".msg").forEach((m) => (m.textContent = m.dataset.key ? t(m.dataset.key) : ""));
    $("#lang").value = lang;
    render();
  }
  $("#lang").addEventListener("change", (e) => {
    lang = e.target.value;
    try { localStorage.setItem("funlearn-lang", lang); } catch {}
    applyLanguage();
  });

  /* ---------- UI helpers ---------- */
  function message(dialog, key, ok = false) {
    const m = $(".msg", dialog);
    if (!m) return;
    m.dataset.key = key || "";
    m.textContent = key ? t(key) : "";
    m.classList.toggle("ok", ok);
  }
  let toastTimer;
  function toast(text) {
    const el = $("#toast");
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => (el.hidden = true), 5000);
  }
  function open(id) {
    $$("dialog[open]").forEach((d) => d.close());
    const d = $(id);
    message(d, "");
    d.showModal();
  }
  function errorKey(error) {
    const s = `${error?.code || ""} ${error?.message || ""}`.toLowerCase();
    if (s.includes("invalid_credentials") || s.includes("invalid login")) return "errCredentials";
    if (s.includes("already registered") || s.includes("user_already_exists")) return "errExists";
    if (s.includes("not confirmed") || s.includes("email_not_confirmed")) return "errUnconfirmed";
    if (s.includes("rate limit") || s.includes("over_")) return "errRate";
    if (s.includes("age_range")) return "errAge";
    console.error(error);
    return "errGeneric";
  }
  // Disables the button while a request runs and shows any failure inside the dialog.
  async function run(dialog, button, task) {
    if (!sb) return message(dialog, "errConfig");
    message(dialog, "");
    button.disabled = true;
    try { await task(); }
    catch (error) { message(dialog, errorKey(error)); }
    finally { button.disabled = false; }
  }
  const check = ({ data, error }) => { if (error) throw error; return data; };

  function render() {
    const signedIn = !!user;
    $("#openLogin").hidden = $("#openRegister").hidden = signedIn;
    $("#openAccount").hidden = $("#logout").hidden = !signedIn;
    const name = profile?.child_name;
    $("#openAccount").textContent = name || t("myAccount");
    $("#headline").textContent = name ? t("welcome").replace("{name}", name) : t("headline");

    const dl = $("#details");
    dl.replaceChildren();
    if (!profile) return;
    for (const [label, value] of [
      ["childName", profile.child_name],
      ["age", ageFrom(profile.date_of_birth)],
      ["dob", profile.date_of_birth],
      ["guardianName", profile.guardian_name],
      ["email", profile.email],
    ]) {
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = t(label);
      dd.textContent = value;
      dl.append(dt, dd);
    }
  }

  /* ---------- registration form ---------- */
  const regForm = $("#registerForm");
  const isoDate = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  function ageFrom(dob) {
    if (!dob) return "";
    const [y, m, d] = dob.split("-").map(Number);
    const now = new Date();
    let age = now.getFullYear() - y;
    if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age--;
    return age;
  }
  regForm.date_of_birth.max = isoDate(new Date());
  regForm.date_of_birth.addEventListener("input", (e) => (regForm.age.value = ageFrom(e.target.value)));

  // completing = already signed in (e.g. with Google) but no child details yet.
  function openRegister(completing) {
    regForm.reset();
    $("#completeNote").hidden = !completing;
    $("#regGoogle").hidden = completing;
    $("#pwField").hidden = completing;
    regForm.password.disabled = completing;
    regForm.email.readOnly = completing;
    if (completing) {
      regForm.email.value = user.email;
      regForm.guardian_name.value = user.user_metadata?.full_name || "";
    }
    open("#registerDlg");
  }

  const profileFields = (source) => ({
    child_name: source.child_name.trim(),
    date_of_birth: source.date_of_birth,
    guardian_name: source.guardian_name.trim(),
  });

  async function saveProfile(fields) {
    return check(await sb.from("profiles").insert({ id: user.id, ...fields }).select().single());
  }

  regForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const dialog = $("#registerDlg");
    run(dialog, e.submitter, async () => {
      const values = Object.fromEntries(new FormData(regForm));
      const age = ageFrom(values.date_of_birth);
      if (!(age >= 2 && age <= 18)) return message(dialog, "errAge");
      const fields = profileFields(values);

      if (user) {
        profile = await saveProfile(fields);
        render();
        dialog.close();
        return goLearn();
      }

      // Child details travel with the sign-up, so they survive the e-mail confirmation step.
      const data = check(await sb.auth.signUp({
        email: values.email.trim(),
        password: values.password,
        options: { data: fields, emailRedirectTo: location.origin + location.pathname },
      }));
      if (data.user && data.user.identities?.length === 0) return message(dialog, "errExists");
      if (!data.session) {
        regForm.reset();
        message(dialog, "checkEmail", true);
      }
      // With a session, onAuthStateChange saves the profile.
    });
  });

  /* ---------- login ---------- */
  $("#loginForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target;
    run($("#loginDlg"), e.submitter, async () => {
      check(await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.password.value }));
      f.reset();
      $("#loginDlg").close();
    });
  });

  $$("[data-google]").forEach((button) =>
    button.addEventListener("click", () =>
      run(button.closest("dialog"), button, async () => {
        check(await sb.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo: location.origin + location.pathname },
        }));
      })
    )
  );

  $("#forgot").addEventListener("click", (e) => {
    const dialog = $("#loginDlg");
    const email = $("#loginForm").email.value.trim();
    if (!email) return message(dialog, "needEmail");
    run(dialog, e.target, async () => {
      check(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }));
      message(dialog, "resetSent", true);
    });
  });

  $("#passwordForm").addEventListener("submit", (e) => {
    e.preventDefault();
    run($("#passwordDlg"), e.submitter, async () => {
      check(await sb.auth.updateUser({ password: e.target.password.value }));
      $("#passwordDlg").close();
      toast(t("passwordSaved"));
    });
  });

  $("#logout").addEventListener("click", async () => {
    window.google?.accounts.id.disableAutoSelect();
    await sb.auth.signOut();
  });

  $("#openLogin").addEventListener("click", () => open("#loginDlg"));
  $("#toRegister").addEventListener("click", () => openRegister(false));
  $("#openRegister").addEventListener("click", () => openRegister(false));
  $("#openAccount").addEventListener("click", () => (profile ? open("#accountDlg") : openRegister(true)));
  $("#enter").addEventListener("click", () => {
    if (!user) return open("#loginDlg");
    profile ? goLearn() : openRegister(true);
  });
  $$("[data-close]").forEach((b) => b.addEventListener("click", () => b.closest("dialog").close()));

  /* ---------- session ---------- */
  async function onSignedIn(sessionUser, event) {
    if (loadedFor === sessionUser.id) return;
    loadedFor = sessionUser.id;
    try {
      // Stores user id + e-mail in login_events (once per login session).
      const { error } = await sb.rpc("record_login");
      if (error) console.error("record_login failed", error);

      profile = check(await sb.from("profiles").select("*").eq("id", user.id).maybeSingle());
      const meta = user.user_metadata || {};
      if (!profile && meta.child_name) profile = await saveProfile(profileFields(meta));
      render();

      if (profile) {
        $$("#loginDlg[open], #registerDlg[open]").forEach((d) => d.close());
        // A fresh login goes straight to the learning page; a page reload keeps the gate.
        if (event === "SIGNED_IN") return goLearn();
      } else {
        openRegister(true);
      }
    } catch (error) {
      loadedFor = null;
      toast(t(errorKey(error)));
    }
  }

  // Google One Tap: signs in directly when the browser already has a Google session.
  function startOneTap() {
    if (!cfg.googleClientId) return;
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.onload = async () => {
      const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
      const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce));
      const hashed = [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, "0")).join("");
      if (user) return;
      window.google.accounts.id.initialize({
        client_id: cfg.googleClientId,
        nonce: hashed,
        auto_select: true,
        use_fedcm_for_prompt: true,
        callback: async ({ credential }) => {
          const { error } = await sb.auth.signInWithIdToken({ provider: "google", token: credential, nonce });
          if (error) toast(t(errorKey(error)));
        },
      });
      window.google.accounts.id.prompt();
    };
    document.head.append(script);
  }

  applyLanguage();

  if (sb) {
    sb.auth.onAuthStateChange((event, session) => {
      user = session?.user || null;
      if (!user) { profile = null; loadedFor = null; }
      render();
      // Supabase calls must run outside this callback to avoid a deadlock.
      setTimeout(() => {
        if (event === "PASSWORD_RECOVERY") open("#passwordDlg");
        if (user) onSignedIn(user, event);
        else if (event === "INITIAL_SESSION") startOneTap();
      }, 0);
    });
  }
})();
