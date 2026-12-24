// What is personal stands in the link itself, after the #, and is not on this page. The page's server never gets that part. But when Chrome saves an app,
// it tells Google the whole address that is open, that part too: so it is taken out of the address at once, and kept for this tab alone.
//   #for=NAME&key=KEY      the name to greet, and the key of the parcel
// The parcel lies on GitHub encrypted (AES-256-GCM), in parts. It is unlocked here, on the reader's own phone.
(function () {
  "use strict";
  const PARCEL = "https://raw.githubusercontent.com/Zanzagar/sastra-parcel/main/";
  let link = location.hash.slice(1);
  try { if (link) sessionStorage.setItem("link", link); else link = sessionStorage.getItem("link") || ""; } catch (e) { /* then a reload needs the link again */ }
  history.replaceState(null, "", location.pathname);
  const said = new URLSearchParams(link);
  const name = (said.get("for") || "").trim().replace(/\s+das$/i, "").slice(0, 60);
  const key = said.get("key") || "";
  const at = id => document.getElementById(id);
  const bytes = text => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
  const button = at("get"), state = at("state"), bar = at("bar");
  const tell = text => { state.textContent = text; state.hidden = !text; };
  let ready = null, busy = false, awake = null;

  if (name) at("greeting").textContent = "Hare Kṛṣmas, " + name;
  if (/^[A-Za-z0-9_-]{43}$/.test(key)) { button.hidden = false; at("waiting").hidden = true; }

  const on = navigator.userAgent, note = at("elsewhere");
  if (/iPhone|iPad|iPod/.test(on)) note.textContent = "This is an app for Android phones. It cannot be put on an iPhone or iPad.";
  else if (!/Android/.test(on)) note.textContent = "Best opened on your Android phone: the file is installed there.";
  note.hidden = !note.textContent;

  // The screen stays on: a phone that falls asleep lets go of the page, and the download would begin again.
  const stayAwake = async () => { try { if (busy && navigator.wakeLock) awake = await navigator.wakeLock.request("screen"); } catch (e) { /* then not */ } };
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") stayAwake(); });
  addEventListener("beforeunload", e => { if (busy) e.preventDefault(); });
  addEventListener("hashchange", () => location.reload());

  async function fetched(url, heard) {
    for (let tries = 0; ; tries++) {
      try {
        const answer = await fetch(url, { cache: "no-store", referrerPolicy: "no-referrer" });
        if (!answer.ok) throw new Error("answer " + answer.status);
        const reader = answer.body.getReader(), got = [];
        let n = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          got.push(value); n += value.length; heard(n);
        }
        return await new Blob(got).arrayBuffer();
      } catch (e) {
        heard(0);
        if (tries > 7) throw e;
        tell("The connection was lost. Trying again…");
        await new Promise(go => setTimeout(go, Math.min(2000 * 2 ** tries, 30000)));
      }
    }
  }

  async function open() {
    const parcel = JSON.parse(new TextDecoder().decode(await fetched(PARCEL + "parcel.json", () => {})));
    const lock = await crypto.subtle.importKey("raw", bytes(key), "AES-GCM", false, ["decrypt"]);
    const salt = bytes(parcel.salt), parts = [];
    const whole = parcel.size / 1e6;
    let before = 0;
    const show = now => {
      const done = Math.min((before + now) / parcel.size, 1);
      bar.value = done;
      tell(Math.floor(done * 100) + " % · " + Math.round(done * whole) + " of " + Math.round(whole) + " MB");
    };
    for (let i = 0; i < parcel.parts; i++) {
      const shut = await fetched(PARCEL + String(i).padStart(2, "0") + ".bin", show);
      const iv = new Uint8Array(12);
      iv.set(salt); new DataView(iv.buffer).setUint32(8, i);
      let clear;
      try {
        clear = await crypto.subtle.decrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(i + "/" + parcel.parts + "/" + parcel.size) }, lock, shut);
      } catch (e) { throw new Error("key"); }
      before += clear.byteLength;
      parts.push(new Blob([clear]));
    }
    const file = new Blob(parts, { type: "application/vnd.android.package-archive" });
    if (file.size !== parcel.size) throw new Error("size");
    return URL.createObjectURL(file);
  }

  function save() {
    const link = document.createElement("a");
    link.href = ready; link.download = "Sastra.apk";
    document.body.append(link); link.click(); link.remove();
  }

  button.addEventListener("click", async () => {
    if (ready) return save();
    if (busy) return;
    busy = true; button.disabled = true; button.textContent = "Downloading…"; bar.hidden = false; tell("Beginning…");
    stayAwake();
    try {
      ready = await open();
      bar.hidden = true; button.textContent = "Save again";
      tell("Done. Your phone is saving Sastra.apk in its Downloads. Keep this page open until it says that it is finished, then go on with step 2.");
      save();
    } catch (e) {
      bar.hidden = true; button.textContent = "Try again";
      tell(e.message === "key" ? "This link does not fit. Please open the full link exactly as it was sent to you." : "It did not work. Check the Wi-Fi and the free room on your phone, and try again.");
    } finally {
      busy = false; button.disabled = false;
      if (awake) { awake.release().catch(() => {}); awake = null; }
    }
  });
})();
