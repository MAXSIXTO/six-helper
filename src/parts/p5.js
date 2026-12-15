
/* SIX Sales Concierge: live catalog discovery, not a generative model.
   Product/price data never leaves the storefront. No extra service or API key. */
(function () {
  "use strict";
  var S = window.SIX;
  if (!S || !S.p3 || S.salesCore) return;
  var norm = function (s) { return S.norm(String(s || "")); };
  function intent(q, previous) {
    var n = norm(q), p = previous || {};
    var garment = /\b(hoodies?|sudaderas?)\b/.test(n) ? "hoodie" :
      /\b(tees?|t[- ]?shirts?|camisetas?|playeras?)\b/.test(n) ? "tee" :
      /\b(planner|agenda|hustle bot|digital)\b/.test(n) ? "digital" : "";
    var b = n.match(/(?:under|below|less than|up to|at most|budget(?: of)?|max(?:imum)?|i have|i can spend|tengo|menos de|hasta|presupuesto(?: de)?)\s*\$?\s*(\d+(?:\.\d{1,2})?)\b/) ||
      n.match(/\$\s*(\d+(?:\.\d{1,2})?)\b/);
    var pair = /\b(match(?:ing)?|pair|outfit|complete the look|combina(?:r|cion)?|conjunto)\b/.test(n);
    var cheap = /\b(cheaper|less expensive|more affordable|mas barato|economico)\b/.test(n);
    var find = /\b(recommend(?:ation|ations)?|suggest|show(?: me)?|shopping|shop for|find|looking for|gift|present|which|pick|regalo|recomienda|recomendacion|busco|buscar|muestra|cual|elige|opciones|options)\b/.test(n);
    var black = /\b(black|negro|negra)\b/.test(n);
    var gold = /\b(gold|golden|dorado|dorada|oro)\b/.test(n);
    var theme = /\b(reina|queen|her|wife|girlfriend|esposa|novia)\b/.test(n) ? "reina" :
      /\b(familia|family)\b/.test(n) ? "familia" :
      /\b(barrio|street)\b/.test(n) ? "barrio" :
      /\b(crown|corona|royal|royalty)\b/.test(n) ? "crown" :
      /\b(hustle|grind)\b/.test(n) ? "hustle" :
      /\b(mexican|mexico|mexicano|mexicana)\b/.test(n) ? "mexican" : "";
    var support = /\b(order status|tracking|refund|return policy|exchange|shipping status|rastrear|reembolso|devolucion|pedido)\b/.test(n);
    var fitOnly = /\b(size|fit|talla|medida)\b/.test(n) && !find && !b && !pair && !cheap && !black && !gold && !theme;
    if (support || fitOnly || !(find || b || pair || cheap || black || gold || theme || (garment && p.active))) return null;
    var follow = p.active && (cheap || /^(more|another|other|mas|otra|otro|only|just|solo|solamente|make it|how about|what about)\b/.test(n) || b && !garment || (black || gold) && !find && !garment);
    return {active:true, garment:garment || (follow ? p.garment : ""), budget:b ? Number(b[1]) : follow ? p.budget : null,
      black:black || !!(follow && p.black), gold:gold || !!(follow && p.gold), theme:theme || (follow ? p.theme : ""),
      pair:pair, cheap:cheap, fit:/\b(size|fit|talla|medida)\b/.test(n)};
  }
  function select(items, i, current) {
    var out = [], currentName = norm(current && current.name), currentPath = current && current.path;
    var wanted = i.garment || (i.pair && currentName ? (/hoodie/.test(currentName) ? "tee" : /tee|t-shirt/.test(currentName) ? "hoodie" : "") : "");
    var themeWords = {reina:/reina|queen|boss babe/, familia:/familia|family/, barrio:/barrio|street/, crown:/crown|corona|royal/,hustle:/hustle|grind/,mexican:/mexican|mexico/};
    for (var x = 0; x < items.length; x++) {
      var a = items[x], n = norm(a.name), colors = norm(a.colors);
      if (!a.path || a.path === currentPath && i.pair || a.sold || !Number.isFinite(a.price)) continue;
      var type = /hoodie|sudadera/.test(n) ? "hoodie" : /\btee\b|t-shirt|camiseta/.test(n) ? "tee" : /planner|hustle bot/.test(n) ? "digital" : "";
      if (wanted && type !== wanted || i.budget != null && a.price > i.budget) continue;
      if (i.black && !/\bblack\b/.test(n+" "+colors)) continue;
      if (i.gold && !/\bgold\b/.test(n+" "+colors)) continue;
      var score = i.theme && themeWords[i.theme].test(n) ? 10 : 0;
      if (i.pair && currentName) {
        var words = currentName.match(/familia|barrio|reina|crown|hustle|blessed|mexican|spiral/g) || [];
        words.forEach(function(w){ if(n.indexOf(w)!==-1)score+=5; });
      }
      if (i.black && i.gold && /black.*gold|gold.*black/.test(n)) score+=4;
      out.push({item:a, score:score});
    }
    if(i.pair && out.some(function(a){return a.score>0;}))out=out.filter(function(a){return a.score>0;});
    out.sort(function(a,b){return i.cheap ? a.item.price-b.item.price || b.score-a.score : b.score-a.score || a.item.price-b.item.price;});
    return out.slice(0,3).map(function(r){return r.item;});
  }
  S.salesCore = {intent:intent, select:select};
  var panel = S.root && S.root.querySelector(".panel");
  if (!panel) return;
  var log = panel.querySelector(".log"), composer = panel.querySelector(".composer"), el = S.el;
  if (!log || !composer) return;
  var tr = function(en,es){return S.state.lang==="es"?es:en;};
  var previous = null, cached = null, last = 0, running = null, requestId = 0, lastPick = null;
  function catalogue(doc) {
    var seen = {}, out = [];
    Array.from(doc.querySelectorAll('a.tile[href^="/products/"]')).forEach(function(a){
      var path = a.getAttribute("href"), title = a.querySelector(".tile__heading"), prices = a.querySelector(".tile__prices");
      if (!/^\/products\/[a-z0-9-]+$/.test(path) || seen[path] || !title || !prices) return;
      var nums = (prices.textContent.match(/\$\s*[\d,]+(?:\.\d{2})?/g)||[]).map(function(v){return Number(v.replace(/[^\d.]/g,""));});
      if (!nums.length || !nums.every(Number.isFinite)) return;
      var image = a.querySelector("img.tile__item");
      var img = image && image.getAttribute("src") || "";
      if (!/^https:\/\//i.test(img)) img="";
      var colors = Array.from(a.querySelectorAll('[data-product-option-type="COLOR"]')).map(function(c){return c.value||"";}).join(" ");
      var sold = /sold out|agotado|out of stock/i.test((a.querySelector(".image__badges")||{}).textContent||"");
      seen[path]=true;
      out.push({name:title.textContent.trim(),path:path,price:Math.min.apply(Math,nums),colors:colors,img:img,sold:sold});
    });
    return out;
  }
  S.salesCore.catalogue=catalogue;
  function inventory() {
    if(cached && Date.now()-last<180000) return Promise.resolve(cached);
    if(running) return running;
    running=fetch("/collections/all",{credentials:"omit",cache:"no-cache"}).then(function(r){
      if(!r.ok)throw Error("catalogue");
      return r.text();
    }).then(function(html){
      var items=catalogue(new DOMParser().parseFromString(html,"text/html"));
      if(!items.length)throw Error("no products");
      cached=items;last=Date.now();return items;
    }).finally(function(){running=null;});
    return running;
  }
  function reveal(node) { log.scrollTop=Math.max(0,log.scrollTop+node.getBoundingClientRect().top-log.getBoundingClientRect().top-8); }
  function message(text) {
    var n=el("div","msg six",text);
    log.appendChild(n);log.scrollTop=log.scrollHeight;return n;
  }
  function action(parent,label,fn) {
    var b=el("button","opt",label);b.type="button";b.addEventListener("click",fn);parent.appendChild(b);return b;
  }
  function link(parent,label,path,cls) {
    var a=el("a",cls||"opt",label);a.href=S.closeLink?S.closeLink(path,"recommendation"):path;parent.appendChild(a);return a;
  }
  S.productLogistics=function(id){
    var n=document.querySelector(".product-info"), ship=id==="shipping", box=message(ship?tr("Shipping details published for this product.","Envio publicado para esta prenda."):tr("Return and exchange details for this product.","Cambios y devoluciones de esta prenda."));
    var matches=n?Array.from(n.querySelectorAll("p,li")).map(function(x){return x.textContent.trim();}).filter(function(x){return x.length>15&&x.length<350&&(ship?/\b(ships? in|printed in|shipping is free|shipping shows|shipping at checkout|delivery estimate|transit)\b/i:/\b(size exchange|sizing-related returns|general returns|replace or refund|reprint or refund)\b/i).test(x);}):[];
    Array.from(new Set(matches)).slice(0,4).forEach(function(t){box.appendChild(el("p","",t));});
    box.appendChild(el("p","",ship?tr("Confirm the destination-specific price and delivery estimate at checkout.","Confirma el costo y fecha segun tu destino al pagar."):tr("Confirm the applicable policy before buying.","Confirma la politica aplicable antes de comprar.")));
    if(!ship)link(box,tr("Returns & FAQ","Cambios y preguntas"),"/pages/returns-faq");
    panel.classList.add("sales-active");reveal(box);
  };
  S.addCss(".panel.sales-active .stage{height:50px;flex-basis:50px}.panel.sales-active .stage img{height:50px}.panel.sales-active .opts{display:none}.sales-result .opt{display:inline-block;margin:3px 4px 3px 0}.sales-tools{display:flex;gap:6px;overflow-x:auto;padding:0 12px 6px}.sales-tools .opt{white-space:nowrap;font-size:13px;color:#e8c46a}.sales-card{display:flex;align-items:center;gap:9px;margin:0 0 6px;padding:8px;border:1px solid #4a4231;border-radius:12px;background:#161310;color:#f7f2e6;text-decoration:none;min-height:68px}.sales-card img{width:58px;height:58px;object-fit:contain;border-radius:7px;background:#fff}.sales-card span{flex:1;min-width:0;font-size:14px}.sales-card strong{display:block;color:#e8c46a;font-size:14px;margin-top:4px}.sales-result{width:100%;max-width:100%}.sales-card:focus-visible{outline:3px solid #e8c46a}");
  var toolbar=el("div","sales-tools");
  panel.insertBefore(toolbar, composer);
  function go(q) {
    var field=composer.querySelector(".input");
    field.value=q;composer.requestSubmit ? composer.requestSubmit() : composer.dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
  }
  var shop=action(toolbar,"",function(){go(tr("Show me options","Muestra opciones"));});
  var pair=action(toolbar,"",function(){go(tr("Complete the look","Combina el conjunto"));});
  S.chromeHooks.push(function(){
    shop.textContent=tr("Find a style","Encuentra tu estilo");
    pair.textContent=tr("Complete the look","Combina tu estilo");
  });
  S.chrome();
  var oldSay=S.sayNode;
  S.sayNode=function(){panel.classList.remove("sales-active");return oldSay.apply(S,arguments);};
  S.salesInput=function(q) {
    var i=intent(q,previous);
    if(!i){panel.classList.remove("sales-active");return false;}
    panel.classList.add("sales-active");
    S.state.expect=null;
    if(i.cheap && lastPick && Number.isFinite(lastPick.price))i.budget=Math.min(i.budget==null?Infinity:i.budget,Math.max(0,lastPick.price-0.01));
    previous=i;
    if(!i.garment && i.budget==null && !i.black && !i.gold && !i.theme && !i.pair && !i.cheap && /^(show me options|muestra opciones)$/.test(norm(q))){
      ++requestId;
      var guide=message(tr("What are we shopping for? You can also tell me your budget.","¿Que buscamos? Tambien puedes decirme tu presupuesto."));
      action(guide,tr("Hoodies","Sudaderas"),function(){go(tr("Show me hoodies","Muestra sudaderas"));});
      action(guide,tr("Tees","Camisetas"),function(){go(tr("Show me tees","Muestra camisetas"));});
      action(guide,tr("Gifts under $50","Regalos hasta $50"),function(){go(tr("Gift under $50","Regalo hasta $50"));});
      return true;
    }
    var token=++requestId, loading=message(tr("Let me check what's in the shop…","Reviso lo que hay en la tienda…"));
    inventory().then(function(items){
      if(token!==requestId){loading.remove();return;}
      var cur=items.find(function(a){return a.path===location.pathname;}) || lastPick;
      if(i.pair && !cur && !i.garment){loading.textContent=tr("Which item are we styling? Choose a hoodie or tee first.","¿Que prenda combinamos? Elige una sudadera o camiseta primero.");action(loading,tr("Find hoodies","Buscar sudaderas"),function(){go(tr("Show me hoodies","Muestra sudaderas"));});action(loading,tr("Find tees","Buscar camisetas"),function(){go(tr("Show me tees","Muestra camisetas"));});return;}
      var combinedBudget=i.pair&&cur&&i.budget!=null ? i.budget : null;
      var selectionIntent=combinedBudget==null?i:Object.assign({},i,{budget:Math.max(-1,combinedBudget-cur.price)});
      var picks=select(items,selectionIntent,cur);
      if(picks.length)lastPick=picks[0];
      loading.remove();
      var box=message(picks.length ? tr("Here are my picks from the shop.","Estas son mis opciones de la tienda.") :
        tr("I couldn't find an exact match. I won't push you over budget or guess at colors.","No encontre una coincidencia exacta. No voy a exceder tu presupuesto ni inventar colores."));
      box.classList.add("sales-result");
      if(i.pair && cur)box.appendChild(el("p","",tr("Complementary items for ","Prendas para combinar con ")+cur.name+". "+tr("Each price is for a separate item.","Cada precio corresponde a una prenda distinta.")));
      if(combinedBudget!=null)box.appendChild(el("p","",tr("Outfit budget includes the listed price of the original item. Final options and shipping may change the total.","El presupuesto incluye el precio publicado de la prenda original. Opciones y envio pueden cambiar el total.")));
      if(i.budget!=null)box.appendChild(el("div",""," "+tr("Budget: ","Presupuesto: ")+"$"+i.budget.toFixed(2)));
      picks.forEach(function(a){
        var card=link(box,"",a.path,"sales-card");
        if(a.img){var img=el("img");img.src=a.img;img.alt="";img.loading="lazy";card.appendChild(img);}
        var label=el("span","",a.name);
        label.appendChild(el("strong","",tr("Listed from $","Desde $")+a.price.toFixed(2)+" · "+tr("View","Ver")));
        card.appendChild(label);
        if(S.closeLink){
          var buy=el("a","opt",tr("Choose options & add","Elegir opciones y agregar"));
          buy.href=S.closeLink(a.path,"choose")+"#six-buy";
          box.appendChild(buy);
        }
      });
      if(picks.length)box.appendChild(el("p","",tr("Check the product page for your exact size, color and final price.","Confirma talla, color y precio final en la pagina del producto.")));
      if(i.fit)box.appendChild(el("p","",tr("For a gift, measure a hoodie they already like flat across the chest, then compare with its size guide.","Para un regalo, mide una sudadera que ya le quede bien de lado a lado y compara con la guia de tallas.")));
      if(picks.length)action(box,tr("See cheaper options","Ver opciones mas economicas"),function(){go(tr("Cheaper options","Opciones mas baratas"));});
      if(picks.length)action(box,tr("Help with sizing","Ayuda con tallas"),function(){S.sayNode("sizeAsk");});
      action(box,tr("Shipping","Envio"),function(){S.sayNode("shipping");});
      link(box,tr("Shop all","Ver todo"),"/collections/all");
      reveal(box);
    }).catch(function(){
      if(token!==requestId){loading.remove();return;}
      loading.textContent=tr("I couldn't load the catalogue. Here is the shop, with current prices.","No pude cargar el catalogo. Aqui esta la tienda con precios actuales.");
      link(loading,tr("View products","Ver productos"),"/collections/all");
    });
    return true;
  };
})();

