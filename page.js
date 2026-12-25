// What is personal stands in the link itself, after the #, and is not on this page. The page's server never gets that part. But when Chrome saves an app,
// it tells Google the whole address that is open, that part too: so it is taken out of the address at once, and kept for this tab alone.
//   #for=NAME&box=BOX&key=KEY    the name to greet, the parcel, and its key; a few words can lie in it, locked like the rest
//   #for=NAME&key=KEY            a link of the first days: its key opens a small file with the key of today, as long as that file is there
// The parcel lies on GitHub encrypted (AES-256-GCM), in parts. It is unlocked here, on the reader's own phone.
(function () {
  "use strict";
  let link = location.hash.slice(1);
  try { if (link) sessionStorage.setItem("link", link); else link = sessionStorage.getItem("link") || ""; } catch (e) { /* then a reload needs the link again */ }
  history.replaceState(null, "", location.pathname);
  const said = new URLSearchParams(link);
  const box = /^[a-z0-9]{1,20}$/.test(said.get("box") || "") ? said.get("box") : "";
  const AT = "https://raw.githubusercontent.com/Zanzagar/sastra-parcel-", PARCEL = AT + (box || "river") + "/main/", FIRST = AT + "first/main/key.bin";
  const name = (said.get("for") || "").trim().replace(/\s+das$/i, "").slice(0, 60);
  const key = said.get("key") || "";
  const at = id => document.getElementById(id);
  const bytes = text => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const text = words => new TextEncoder().encode(words);
  const button = at("get"), state = at("state"), bar = at("bar");
  const tell = words => { state.textContent = words; state.hidden = !words; };
  let ready = null, saved = false, busy = false, awake = null, got = null; // got: the parcel, and the parts of it that are here already

  const on = navigator.userAgent, note = at("elsewhere");
  const apple = /iPhone|iPad|iPod/.test(on) || /Macintosh/.test(on) && navigator.maxTouchPoints > 1;
  // Who has a parcel of one's own is addressed by the words in it.
  if (name && !box) at("greeting").textContent = "Hare Kṛṣmas, " + name;
  if (/^[A-Za-z0-9_-]{43}$/.test(key)) { button.hidden = apple; at("waiting").hidden = true; }
  if (apple) note.textContent = "This is an app for Android phones. It cannot be put on an iPhone or iPad.";
  else if (!/Android/.test(on)) note.textContent = "Best opened on the Android phone or tablet that is to have the app.";
  // A window inside another app keeps no file, and says nothing of it.
  const inside = /; wv\)|Instagram|FBAN|FBAV|Messenger/.test(on);
  if (inside && !apple) { button.hidden = true; note.textContent = "You are inside another app, which cannot save the file. Hold your finger on the link in the message, copy it, and paste it into Chrome or Samsung\u2019s browser."; }
  note.hidden = !note.textContent;

  // The screen stays on: a phone that falls asleep lets go of the page, and the download would begin again.
  const stayAwake = async () => { try { if (busy && navigator.wakeLock) awake = await navigator.wakeLock.request("screen"); } catch (e) { /* then not */ } };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") stayAwake(); });
  addEventListener("beforeunload", e => { if (busy || ready && !saved) e.preventDefault(); });
  // Another link in the same tab: that one too is taken out of the address before anything else.
  addEventListener("hashchange", () => {
    const next = location.hash.slice(1);
    if (!next) return;
    try { sessionStorage.setItem("link", next); } catch (e) { return location.reload(); }
    history.replaceState(null, "", location.pathname);
    location.reload();
  });

  /** Waits a while, or until the phone is on the net again. */
  const rest = long => new Promise(go => { const on = () => { clearTimeout(clock); removeEventListener("online", on); go(); }, clock = setTimeout(on, long); addEventListener("online", on); });

  async function fetched(url, heard, patience) {
    for (let tries = 0; ; tries++) {
      let answer = null;
      try {
        answer = await fetch(url, { cache: "no-store", referrerPolicy: "no-referrer" });
        if (!answer.ok) throw new Error("answer " + answer.status);
        const reader = answer.body.getReader(), all = [];
        let n = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          all.push(value); n += value.length; heard(n);
        }
        // Put together by hand: a Blob fails where the browser has no room, and that would pass for a lost connection.
        const whole = new Uint8Array(n);
        let put = 0;
        for (const some of all) { whole.set(some, put); put += some.length; }
        return whole.buffer;
      } catch (e) {
        heard(0);
        if (tries >= patience || answer && answer.status === 404) throw e; // what is not there does not come by waiting
        if (patience > 3) tell(answer && answer.status === 429 ? "GitHub asks for a little patience. It goes on by itself…" : "The connection was lost. Trying again…");
        await rest(Math.min(2000 * 2 ** tries, 30000));
      }
    }
  }
  const quietly = () => {};
  const gone = e => { throw e.message === "answer 404" ? new Error("gone") : e; };
  const keyOf = raw => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["decrypt"]);
  let lock = null;
  async function unlock() {
    if (lock) return lock;
    const mine = await keyOf(bytes(key));
    if (box) return lock = mine;
    const shut = await fetched(FIRST, quietly, 5).catch(gone);
    const today = await crypto.subtle.decrypt({ name: "AES-GCM", iv: shut.slice(0, 12), additionalData: text("key") }, mine, shut.slice(12)).catch(() => { throw new Error("key"); });
    return lock = await keyOf(today);
  }
  const opened = (lock, parcel, i, what, shut) => {
    const iv = new Uint8Array(12);
    iv.set(bytes(parcel.salt)); new DataView(iv.buffer).setUint32(8, i);
    return crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: text(what) }, lock, shut);
  };
  // Each version of a parcel has a folder of its own, so that nobody gets parts of two.
  const place = parcel => PARCEL + (/^[a-z0-9]{1,20}$/.test(parcel.folder || "") ? parcel.folder + "/" : "");
  const parcelNow = async patience => JSON.parse(new TextDecoder().decode(await fetched(PARCEL + "parcel.json", quietly, patience)));

  /** A letter to the reader takes the place of what the page says of the app. */
  function read(letter) {
    const make = (kind, words) => { const it = document.createElement(kind); it.textContent = words; return it; };
    at("words").textContent = letter.words; at("words").hidden = false;
    if (letter.line) at("line").textContent = letter.line;
    if (!letter.sections.length) return;
    at("inside").replaceWith(...letter.sections.map(one => {
      const part = document.createElement("section"), list = document.createElement("ul");
      part.className = "letter"; part.append(make("h2", one.title));
      if (one.lead) part.append(make("p", one.lead));
      for (const [first, rest] of one.items) { const item = document.createElement("li"); item.append(make("b", first), " " + rest); list.append(item); }
      part.append(list);
      return part;
    }));
  }

  // How large the app is, and what is written to the reader, if there is something.
  let shown = false;
  async function show() {
    if (shown || at("waiting").hidden === false) return;
    try {
      const parcel = await parcelNow(3);
      at("size").textContent = (parcel.size / 1e9).toFixed(1) + " GB";
      at("room").textContent = Math.ceil(parcel.size * 3 / 1e9 + 1.5) + " GB"; // in the browser, in Downloads and installed; and the books, unpacked
      if (/^l[0-9a-f]{12}\.bin$/.test(parcel.letter || "")) {
        const shut = await fetched(PARCEL + parcel.letter, quietly, 3);
        read(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: shut.slice(0, 12), additionalData: text("letter") }, await unlock(), shut.slice(12)))));
      } else if (parcel.words) {
        const clear = await opened(await unlock(), parcel, 0xffffffff, "words", await fetched(place(parcel) + "words.bin", quietly, 3));
        at("words").textContent = new TextDecoder().decode(clear).trim(); at("words").hidden = false;
      }
      shown = true;
    } catch (e) { /* once more when the download begins, which says what is wrong */ }
  }
  show();

  async function open() {
    const lock = await unlock();
    const parcel = await parcelNow(20).catch(gone);
    if (!got || got.parcel.salt !== parcel.salt) got = { parcel, parts: [], before: 0 }; // else it goes on where it was
    const whole = parcel.size / 1e6, figures = at("figures");
    let told = -1;
    const progress = now => {
      const done = Math.min((got.before + now) / parcel.size, 1);
      bar.value = done;
      figures.textContent = Math.floor(done * 100) + " % · " + Math.round(done * whole) + " of " + Math.round(whole) + " MB"; figures.hidden = false;
      // Whoever listens to the page hears it at each quarter, and not at every step.
      const quarter = Math.floor(done * 4);
      if (quarter !== told) { told = quarter; tell(quarter ? quarter * 25 + " percent. Please stay on this page." : "Please stay on this page until everything is there."); }
    };
    progress(0);
    while (got.parts.length < parcel.parts) {
      const i = got.parts.length;
      let shut = null, clear;
      try {
        shut = await fetched(place(parcel) + String(i).padStart(2, "0") + ".bin", progress, 20);
        clear = await opened(lock, parcel, i, i + "/" + parcel.parts + "/" + parcel.size, shut);
      } catch (e) {
        if ((await parcelNow(3)).salt !== parcel.salt) { got = null; throw new Error("renewed"); }
        throw shut ? new Error("key") : e;
      }
      // Whether the browser had room for it is seen only when it is read again.
      const part = new Blob([clear]);
      try { if ((await part.slice(-1).arrayBuffer()).byteLength !== 1) throw new Error("none"); } catch (e) { throw new Error("room"); }
      got.parts.push(part); got.before += clear.byteLength;
    }
    const file = new Blob(got.parts, { type: "application/vnd.android.package-archive" });
    if (file.size !== parcel.size) throw new Error("size");
    try { await file.slice(0, 1).arrayBuffer(); await file.slice(-1).arrayBuffer(); } catch (e) { throw new Error("room"); }
    return URL.createObjectURL(file);
  }

  const WRONG = {
    gone: "This link has been replaced by a newer one. Please ask for it whoever sent you this one.",
    key: "This link does not fit. Please open the full link exactly as it was sent to you.",
    renewed: "The app was renewed just now. Please tap once more: the download begins again.",
    room: "The browser has no room for the app. Make some room on the phone, do not use a private tab, and tap again: it goes on where it was. On a phone with 32 GB of storage it cannot be done this way: ask whoever sent you the link.",
  };

  button.addEventListener("click", async () => {
    // Saved by a tap of the reader's own: some browsers stop a file that comes by itself.
    if (ready) {
      const file = document.createElement("a");
      file.href = ready; file.download = "Sastra.apk";
      document.body.append(file); file.click(); file.remove();
      button.textContent = "Save again"; saved = true;
      return tell("Your phone is saving Sastra.apk in its Downloads. Keep this page open until it says that it is finished, then go on with step 2.");
    }
    if (busy) return;
    busy = true; button.disabled = true; button.textContent = "Downloading…"; bar.hidden = false; tell("Beginning…");
    stayAwake(); show();
    try {
      ready = await open();
      bar.hidden = true; at("figures").hidden = true; button.textContent = "Save the app";
      tell("Everything is here. Tap once more to save it.");
    } catch (e) {
      bar.hidden = true; at("figures").hidden = true; button.textContent = "Try again";
      tell(WRONG[e.message] || "It did not work. Check the Wi-Fi and tap again: it goes on where it was.");
    } finally {
      busy = false; button.disabled = false;
      if (awake) { awake.release().catch(() => {}); awake = null; }
    }
  });
})();
