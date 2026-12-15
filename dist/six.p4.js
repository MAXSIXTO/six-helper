/* SIX part 4 — cart save: one gentle email field inside the panel.
   Self-contained: it reads its own data-six-cart-api and wraps the panel
   functions, so parts 1 to 3 need no change at all. */
(function () {
  "use strict";
  var SIX = (window.SIX = window.SIX || {});
  if (!SIX.p3 || SIX.p4) return;
  SIX.p4 = 1;

  var el = SIX.el;
  var state = SIX.state;
  var GOLD = "#e8c46a";

  /* one line, one field, one button, one small link, both languages */
  var C = {
    ask: ["Want me to save this cart and email it to you?", "\u00bfQuiero guardar tu carrito y envi\u00e1rtelo?"],
    ph: ["your email", "tu correo"],
    btn: ["email it to me", "envi\u00e1rmelo"],
    no: ["no thanks", "no, gracias"],
    ok: [
      "saved. i'll send it once, and once more tomorrow. two emails, that's all.",
      "guardado. te lo mando una vez, y otra ma\u00f1ana. dos correos, nada m\u00e1s."
    ],
    err: ["that didn't go through. try again, or just type to me here.", "no pas\u00f3. intenta otra vez, o escr\u00edbeme aqu\u00ed."],
    bad: ["that doesn't look like an email. one more try?", "eso no parece un correo. \u00bfotra vez?"]
  };
  function c(key) {
    return C[key][state.lang === "es" ? 1 : 0];
  }

  var me = document.currentScript || document.querySelector("script[data-six-cart-api]");
  var api = String((me && me.dataset && me.dataset.sixCartApi) || "").replace(/\/+$/, "");
  var panel = SIX.root.querySelector(".panel");
  var composer = SIX.root.querySelector(".composer");
  if (!panel || !composer) return;

  var done = false;

  SIX.addCss([
    ".save{margin:0 14px 10px;padding:11px 12px;border:1px solid rgba(232,196,106,.45);border-radius:13px;background:#161310;}",
    ".save-q{margin:0 0 8px;font-size:15px;line-height:1.4;color:#f7f2e6;}",
    ".save-f{display:flex;gap:7px;}",
    ".save-i{flex:1;min-width:0;height:40px;padding:0 10px;border-radius:10px;border:1px solid #35322a;background:#0b0b0d;color:#f4f0e6;font-weight:400;font-size:16px;}",
    ".save-i::placeholder{color:#8d877b;}",
    ".save-b{flex:0 0 auto;height:40px;padding:0 12px;border-radius:10px;border:1px solid " + GOLD + ";background:" + GOLD + ";color:#14110a;font-weight:700;font-size:14px;line-height:1;cursor:pointer;}",
    ".save-b[disabled]{opacity:.6;}",
    ".save-no{display:block;margin:7px 0 0;padding:0;border:0;background:none;color:#b9b0a0;font-weight:400;font-size:13px;line-height:1.4;text-decoration:underline;cursor:pointer;}",
    ".save.done .save-q{color:" + GOLD + ";margin:0;}",
    ".save-i:focus-visible,.save-b:focus-visible,.save-no:focus-visible{outline:3px solid " + GOLD + ";outline-offset:2px;}"
  ].join(""));

  var save = el("section", "save");
  save.hidden = true;
  var saveQ = el("p", "save-q");
  var saveForm = el("form", "save-f");
  var saveInput = el("input", "save-i");
  saveInput.type = "email";
  saveInput.inputMode = "email";
  saveInput.autocomplete = "email";
  saveInput.required = true;
  var saveBtn = el("button", "save-b");
  saveBtn.type = "submit";
  var saveNo = el("button", "save-no");
  saveNo.type = "button";
  saveForm.appendChild(saveInput);
  saveForm.appendChild(saveBtn);
  save.appendChild(saveQ);
  save.appendChild(saveForm);
  save.appendChild(saveNo);
  panel.insertBefore(save, composer);

  function pagePrice() {
    var meta = document.querySelector('meta[property="og:price:amount"]');
    if (meta && meta.getAttribute("content")) return meta.getAttribute("content");
    var ld = document.querySelectorAll('script[type="application/ld+json"]');
    for (var i = 0; i < ld.length; i++) {
      try {
        var json = JSON.parse(ld[i].textContent || "{}");
        var list = json["@graph"] || [json];
        for (var k = 0; k < list.length; k++) {
          var offer = list[k] && list[k].offers;
          if (offer) {
            var p = offer.price || (offer[0] && offer[0].price);
            if (p) return String(p);
          }
        }
      } catch (e) {}
    }
    return "";
  }

  function cartItems() {
    var out = [];
    var price = pagePrice();
    if (SIX.cfg.product) out.push({ name: SIX.cfg.product, price: price, qty: 1 });
    var nodes = document.querySelectorAll("[data-six-item]");
    for (var i = 0; i < nodes.length && i < 6; i++) {
      out.push({
        name: nodes[i].getAttribute("data-six-item") || String(nodes[i].textContent || "").slice(0, 120),
        price: nodes[i].getAttribute("data-six-price") || "",
        qty: nodes[i].getAttribute("data-six-qty") || 1
      });
    }
    return out.slice(0, 6);
  }

  function post(path, body) {
    return fetch(api + path, {
      method: "POST",
      mode: "cors",
      credentials: "omit",
      keepalive: true,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
  }

  function offerSave() {
    // Fourthwall's native three-reminder recovery is enabled. Do not solicit
    // a second email sequence; keep the purchased-page suppression for old saves.
    if (!me || me.dataset.sixCustomRecovery !== "1") return;
    if (!api || done || SIX.sget("six.save.off") === "1" || SIX.lget("six.save.email")) return;
    save.hidden = false;
  }
  SIX.offerSave = offerSave;

  var openPanel = SIX.openPanel;
  SIX.openPanel = function (node) {
    openPanel.apply(SIX, arguments);
    if (node === "cartHelp" || SIX.page === "cart") offerSave();
  };

  var sayNode = SIX.sayNode;
  SIX.sayNode = function (id) {
    sayNode.apply(SIX, arguments);
    if (id === "cartHelp") offerSave();
  };

  /* the shopper types about the cart or the checkout */
  composer.addEventListener("submit", function () {
    var box = composer.querySelector(".input");
    if (box && /cart|carrito|checkout|pagar|buy|comprar|guard/i.test(box.value)) offerSave();
  }, true);

  saveForm.addEventListener("submit", function (e) {
    e.preventDefault();
    var email = String(saveInput.value || "").trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) {
      saveQ.textContent = c("bad");
      saveInput.focus();
      return;
    }
    saveBtn.disabled = true;
    post("/api/cart", {
      email: email,
      lang: state.lang,
      product: SIX.cfg.product,
      url: location.href,
      items: cartItems()
    })
      .then(function (r) {
        if (!r.ok) throw new Error(String(r.status));
        return r.json();
      })
      .then(function () {
        done = true;
        SIX.lset("six.save.email", email.toLowerCase());
        saveForm.hidden = true;
        saveNo.hidden = true;
        save.classList.add("done");
        saveQ.textContent = c("ok");
      })
      .catch(function () {
        saveBtn.disabled = false;
        saveQ.textContent = c("err");
      });
  });

  saveNo.addEventListener("click", function () {
    save.hidden = true;
    SIX.sset("six.save.off", "1");
  });

  SIX.chromeHooks.push(function () {
    saveInput.placeholder = c("ph");
    saveInput.setAttribute("aria-label", c("ph"));
    saveBtn.textContent = c("btn");
    saveNo.textContent = c("no");
    saveQ.textContent = c(done ? "ok" : "ask");
  });

  /* the thank-you page: one quiet ping, so no email follows a buyer */
  var known = SIX.lget("six.save.email");
  if (api && known && /thank|order|success|gracias|pedido|confirm/i.test(location.pathname)) {
    post("/api/bought", { email: known }).then(function () {
      SIX.lset("six.save.email", "");
    }, function () {});
  }

  SIX.chrome();
})();

