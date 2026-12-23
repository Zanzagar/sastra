// What is personal stands in the link itself, after the #: browsers send that part to nobody, and it is not on this page.
//   #for=NAME&file=ID      the name to greet, and the file's ID in Google Drive, where only the invited account can open it
(function () {
  const said = new URLSearchParams(location.hash.slice(1));
  const name = (said.get("for") || "").trim().slice(0, 60);
  const file = said.get("file") || "";
  const at = id => document.getElementById(id);
  if (name) at("greeting").textContent = "Hare Kṛṣṇa, " + name;
  if (/^[A-Za-z0-9_-]{20,80}$/.test(file)) {
    at("get").href = "https://drive.google.com/file/d/" + file + "/view";
    at("get").hidden = false;
    at("waiting").hidden = true;
  }
  const on = navigator.userAgent, note = at("elsewhere");
  if (/iPhone|iPad|iPod/.test(on)) note.textContent = "This is an app for Android phones. It cannot be put on an iPhone or iPad.";
  else if (!/Android/.test(on)) note.textContent = "Best opened on your Android phone: the file is installed there.";
  note.hidden = !note.textContent;
  addEventListener("hashchange", () => location.reload());
})();
