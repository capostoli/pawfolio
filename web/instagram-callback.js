import { post } from "./api.js";

// Instagram sends the browser here with ?code=...&state=... (or ?error=...).
const params = new URLSearchParams(location.search);
const status = document.getElementById("status");

async function finish() {
  if (params.get("error")) {
    status.textContent = "Instagram did not connect: " + (params.get("error_description") || params.get("error"));
    return;
  }
  try {
    const linked = await post("/integrations/instagram/finish", { code: params.get("code"), state: params.get("state") });
    status.textContent = `Connected @${linked.username}. Taking you back...`;
    history.replaceState(null, "", "/instagram-callback.html");
    const back = sessionStorage.getItem("pawfolio.igReturn") || "#/";
    sessionStorage.removeItem("pawfolio.igReturn");
    location.replace("/" + back);
  } catch (err) {
    status.textContent = err.message;
  }
}

finish();
