/* SIX Close: use the shop's real product controls. No independent cart,
   private API, checkout submission, analytics endpoint, or model bill. */
(function () {
  "use strict";
  var S=window.SIX;
  if(!S || !S.p3 || S.closeCore)return;
  var tr=function(a,b){return S.state.lang==="es"?b:a;};
  function fraction(value){
    var s=String(value||"").trim(), m=s.match(/^(\d+(?:\.\d+)?)\s+(\d+)\s*\/\s*(\d+)$/);
    if(m)return +m[3] ? +m[1]+(+m[2]/+m[3]) : NaN;
    return /^\d+(?:\.\d+)?$/.test(s)?Number(s):NaN;
  }
  function bestSize(rows,width,unit){
    if(!Number.isFinite(width)||width<=0||!["in","cm"].includes(unit))return null;
    var list=rows.filter(function(r){return r.available&&Number.isFinite(r.width);});
    list.sort(function(a,b){return Math.abs(a.width-width)-Math.abs(b.width-width)||b.width-a.width;});
    return list.length?list[0]:null;
  }
  function measurement(q){
    var m=String(q||"").toLowerCase().match(/^(?:(?:flat width|width|ancho|medida)\s*[:=]?\s*)?(\d{1,3}(?:\.\d{1,2})?)\s*(inches|inch|in|pulgadas|cm|centimetros|centimeters)$/);
    return m?{width:Number(m[1]),unit:/^cm|^centi/.test(m[2])?"cm":"in"}:null;
  }
  function campaign(path,kind,query){
    if(!/^\/(?:products\/[a-z0-9-]+|cart|collections\/all)$/.test(path))return path;
    var p=new URLSearchParams(query||"");
    // Don't overwrite a source already present on the current landing URL.
    var source=p.get("utm_source"), medium=p.get("utm_medium"), name=p.get("utm_campaign");
    var out=new URLSearchParams();
    out.set("utm_source",source||"six");
    out.set("utm_medium",medium||(source?"":"onsite_concierge"));
    out.set("utm_campaign",name||(source?"":"six_sales"));
    out.set("utm_content","six_"+kind);
    return path+"?"+out.toString();
  }
  function groupsFrom(inputs){
    var groups={};
    inputs.forEach(function(x){
      var kind=x.getAttribute("data-product-option-type");
      if(!kind||!x.value)return;
      if(!groups[kind])groups[kind]=[];
      groups[kind].push(x);
    });
    return groups;
  }
  S.closeCore={fraction:fraction,bestSize:bestSize,measurement:measurement,campaign:campaign,groupsFrom:groupsFrom};
  if(!S.root)return;
  var panel=S.root.querySelector(".panel"),log=S.root.querySelector(".log"),toolbar=S.root.querySelector(".sales-tools");
  if(!panel||!log||!toolbar)return;
  var waitingForWidth=false,nativeBusy=false,el=S.el;
  var pageIsProduct=/^\/(?:[a-z]{2}-[a-z]{3}\/)?products\/[a-z0-9-]+\/?$/i.test(location.pathname);
  function native(){
    if(!pageIsProduct)return null;
    var buttons=Array.from(document.querySelectorAll('button[data-product="add"][data-testid="product.add.to.cart"]'));
    if(buttons.length!==1)return null;
    var button=buttons[0],scope=button.closest(".product-info");
    if(!scope)return null;
    var groups=groupsFrom(Array.from(scope.querySelectorAll('input[type="radio"][data-product="single-option-selector"][data-product-option-type]')));
    return {button:button,scope:scope,groups:groups};
  }
  function msg(text){
    panel.classList.add("sales-active");
    var box=el("div","msg six close-result",text);log.appendChild(box);
    return box;
  }
  function reveal(node){log.scrollTop=Math.max(0,log.scrollTop+node.getBoundingClientRect().top-log.getBoundingClientRect().top-8);}
  function btn(parent,label,fn,cls){var b=el("button",cls||"opt",label);b.type="button";b.addEventListener("click",fn);parent.appendChild(b);return b;}
  function link(parent,label,path,kind){
    var a=el("a","opt",label);a.href=campaign(path,kind,location.search);parent.appendChild(a);return a;
  }
  function selectedPrice(n){
    var p=n.scope.querySelector('[data-product="price"]');
    return p&&p.textContent.trim()||"";
  }
  function productName(){return S.cfg.product||document.querySelector("main h1")?.textContent.trim()||tr("This item","Esta prenda");}
  function showSizing(width){
    var n=native(), tables=Array.from(document.querySelectorAll("table.size-chart__table"));
    var box=msg(tr("Let's use the actual size chart for this item.","Usemos la guia de tallas de esta prenda."));
    if(!n||tables.length!==1){
      box.appendChild(el("p","",tr("I can't verify a product chart here. Open its size guide for the measurements; I won't guess from height or weight.","No puedo verificar la tabla aqui. Consulta la guia del producto; no voy a adivinar por estatura o peso.")));
      reveal(box);return;
    }
    var table=tables[0], unitControl=table.parentElement.parentElement.querySelector('button[data-size].active');
    var unit=unitControl&&unitControl.textContent.trim();
    if(!["in","cm"].includes(unit)){box.appendChild(el("p","",tr("Open the product's size guide to check the units.","Abre la guia para confirmar las unidades.")));reveal(box);return;}
    var sizes=n.groups.SIZE||[];
    var rows=Array.from(table.querySelectorAll("tbody tr[data-size-guide]")).map(function(row){
      var label=row.querySelector("[data-size-label]"), w=row.querySelector('[data-size-type="Width"]'),l=row.querySelector('[data-size-type="Length"]');
      var size=label&&label.getAttribute("data-size-label");
      return {size:size,width:fraction(w&&w.textContent),measurement:w&&w.textContent.trim(),length:l&&l.textContent.trim(),available:sizes.some(function(x){return x.value===size&&!x.disabled;})};
    }).filter(function(r){return r.size&&r.available&&Number.isFinite(r.width);});
    if(!rows.length){box.appendChild(el("p","",tr("No garment-width measurements verified. Check the original guide.","No hay medidas de ancho verificadas. Consulta la guia original.")));reveal(box);return;}
    var chart=el("div","close-chart");
    rows.forEach(function(row){chart.appendChild(el("div","",row.size+" · "+row.measurement+" "+unit+(row.length?" · "+tr("Length ","Largo ")+row.length+" "+unit:"")));});
    box.appendChild(chart);
    box.appendChild(el("p","",tr("Width means across a garment laid flat, not around your body. Compare with a garment you already like.","Ancho de prenda extendida, no circunferencia del cuerpo. Compara con una prenda que ya te quede bien.")));
    if(width){
      var v=width.unit===unit?width.width:width.unit==="cm"?width.width/2.54:width.width*2.54;
      var min=Math.min.apply(Math,rows.map(function(r){return r.width;})),max=Math.max.apply(Math,rows.map(function(r){return r.width;}));
      if(v<min||v>max){box.appendChild(el("p","",tr("That measurement is outside this item's available chart. I don't recommend guessing.","Esa medida queda fuera de la tabla disponible. No recomiendo adivinar.")));}
      else {
        var best=bestSize(rows,v,unit);
        if(best)box.appendChild(el("p","",tr("Closest chart width: ","Ancho mas cercano: ")+best.size+" ("+best.measurement+" "+unit+"). "+tr("This is a comparison, not a fit guarantee.","Es una comparacion, no una garantia de ajuste.")));
      }
      waitingForWidth=false;
    }else{
      waitingForWidth=true;
      box.appendChild(el("p","",tr("Type your favorite shirt's flat width, e.g. 23 in or 58 cm.","Escribe el ancho de tu prenda favorita, por ejemplo 23 in o 58 cm.")));
    }
    btn(box,tr("Choose size and add","Elegir talla y agregar"),showBuy);
    reveal(box);
  }
  function showBuy(){
    waitingForWidth=false;S.state.expect=null;
    if(nativeBusy)return;
    Array.from(log.querySelectorAll(".buy-picker")).forEach(function(x){x.remove();});
    var n=native(), box=msg(tr("Choose your options for ","Elige tus opciones para ")+productName()+".");
    box.classList.add("buy-picker");
    if(!n){box.appendChild(el("p","",tr("Please use the item's original Add to Cart button. I can't safely control it here.","Usa el boton original de agregar. No puedo controlarlo con seguridad aqui.")));reveal(box);return;}
    if(nativeBusy){box.appendChild(el("p","",tr("A cart action is already in progress.","Ya hay una accion en curso.")));reveal(box);return;}
    var choices={}, price=el("p","close-price"), status=el("p","close-status");
    status.setAttribute("role","status");
    var picks=Object.keys(n.groups);
    function refresh(){
      var current=native();
      if(!current){status.textContent=tr("Original product controls unavailable.","Controles originales no disponibles.");add.disabled=true;return;}
      price.textContent=tr("Selected product price: ","Precio seleccionado: ")+(selectedPrice(current)||tr("Check the product page","Consulta la pagina"));
      add.disabled=!!current.button.disabled||current.button.getAttribute("aria-disabled")==="true"||picks.some(function(k){
        var usable=(current.groups[k]||[]).find(function(x){return x.value===choices[k].value&&x.checked&&!x.disabled;});return !usable;
      });
    }
    picks.forEach(function(kind){
      var label=el("label","close-label",kind==="SIZE"?tr("Size","Talla"):kind==="COLOR"?tr("Color","Color"):kind);
      var select=el("select","close-select");
      var blank=el("option","",tr("Choose…","Elige…"));blank.value="";select.appendChild(blank);
      n.groups[kind].forEach(function(input){
        var opt=el("option","",input.value);opt.value=input.value;opt.disabled=input.disabled;select.appendChild(opt);
      });
      var checked=n.groups[kind].find(function(x){return x.checked&&!x.disabled;});
      if(checked)select.value=checked.value;
      else if(n.groups[kind].length===1&&!n.groups[kind][0].disabled){select.value=n.groups[kind][0].value;}
      select.addEventListener("change",function(){
        var current=native(),option=current&&(current.groups[kind]||[]).find(function(x){return x.value===select.value&&!x.disabled;});
        if(option&&!option.checked)option.click();refresh();setTimeout(refresh,300);
      });
      label.appendChild(select);box.appendChild(label);choices[kind]=select;
    });
    box.appendChild(price);
    var add=btn(box,tr("Add to cart","Agregar al carrito"),function(){
      var current=native();
      if(nativeBusy||!current)return;
      refresh();if(add.disabled)return;
      nativeBusy=true;add.disabled=true;
      status.textContent=tr("Adding through the shop…","Agregando mediante la tienda…");
      // Native cart announces success. Capture only a new live-region change,
      // not the stale text from an earlier add. Never infer success from click.
      var observer=new MutationObserver(function(records){
        var updated=records.some(function(r){
          var target=r.target.nodeType===1?r.target:r.target.parentElement;
          var live=target&&target.closest('[aria-live]');
          return !!(live&&/cart updated:/i.test(live.textContent||""));
        });
        if(updated)finish(true);
      });
      var timer=setTimeout(function(){finish(false);},6500);
      var finished=false;
      function finish(ok){
        if(finished)return;finished=true;observer.disconnect();clearTimeout(timer);nativeBusy=false;
        status.textContent=ok?tr("Added to your cart.","Agregado a tu carrito."):tr("Check the native cart to confirm before retrying.","Confirma en el carrito original antes de reintentar.");
        if(ok){var close=panel.querySelector("button.close");if(close)close.click();}
      }
      observer.observe(document.body,{subtree:true,childList:true,characterData:true});
      current.button.click();
    },"opt close-add");
    box.appendChild(status);
    link(box,tr("View cart / checkout","Ver carrito / pagar"),"/cart","cart");
    btn(box,tr("Sizing guide","Guia de tallas"),function(){showSizing();});
    refresh();reveal(box);
  }
  function cartHelp(){
    var box=msg(tr("Ready when you are. Review the exact cart total, shipping and payment options in Fourthwall's secure checkout.","Cuando quieras, revisa el total, envio y pago en el checkout seguro de Fourthwall."));
    link(box,tr("Review cart","Revisar carrito"),"/cart","checkout");
    btn(box,tr("Shipping questions","Preguntas de envio"),function(){S.sayNode("shipping");});
    reveal(box);
  }
  S.addCss(".sales-tools{flex-wrap:wrap;overflow-x:visible}.sales-tools .opt{font-size:12px;white-space:normal}.close-result{max-width:100%;width:100%}.close-result .opt{display:inline-block;margin:4px 4px 4px 0}.close-result p{font-size:14px;line-height:1.4;margin:7px 0}.close-label{display:block;color:#f5efe0;font-size:13px;margin:8px 0}.close-select{display:block;width:100%;border:1px solid #6b5630;background:#17130c;color:#fff3d9;border-radius:8px;padding:12px;font-size:16px}.close-result .close-add{background:#e8c46a;color:#15110b;font-weight:700}.close-result .close-add:disabled{opacity:.5;cursor:not-allowed}.close-chart{font-size:13px;line-height:1.65;color:#f7f0dc}.close-nudge{position:absolute;bottom:calc(var(--six-bottom,20px) + var(--six-lift,0px) + var(--six-h,128px) + 12px);right:12px;max-width:min(220px,80vw);pointer-events:auto;background:#17130c;color:#f5e6b9;border:1px solid #e8c46a;border-radius:12px;padding:8px;box-shadow:0 4px 15px #0008}.close-nudge .opt{display:block}.close-nudge[hidden]{display:none}");
  var choose=btn(toolbar,"",function(){pageIsProduct?showBuy():cartHelp();});
  var sizeBtn=pageIsProduct?btn(toolbar,"",function(){showSizing();}):null;
  S.chromeHooks.push(function(){
    choose.textContent=pageIsProduct?tr("Choose & add","Elegir y agregar"):tr("Cart / checkout","Carrito / pago");
    if(sizeBtn)sizeBtn.textContent=tr("Exact size guide","Guia de tallas");
  });
  // Override generic sizing on an item page, preserving store support flows.
  var originalSay=S.sayNode;
  S.sayNode=function(id){
    if(["sizeAsk","sizeWearQ","sizeBodyQ","sizeAnswer"].includes(id)){if(pageIsProduct)showSizing();else{var b=msg(tr("Choose an item first so I can read its exact size chart.","Elige una prenda para ver su guia exacta."));link(b,tr("View products","Ver productos"),"/collections/all","sizing");reveal(b);}return;}
    if(pageIsProduct&&["shipping","exchange"].includes(id)){S.productLogistics(id);return;}
    return originalSay.apply(S,arguments);
  };
  var oldInput=S.salesInput;
  S.salesInput=function(q){
    var normalized=S.norm(q), measure=measurement(normalized);
    if(pageIsProduct&&waitingForWidth&&measure){showSizing(measure);return true;}
    if(pageIsProduct&&/\b(add (?:this|it|to cart)|add to (?:my )?cart|agrega(?:r)? (?:al carrito|esto)|comprar esta|buy this|choose (?:size|options))\b/.test(normalized)){showBuy();return true;}
    if(pageIsProduct&&/\b(size guide|sizing|what size|which size|talla|medida|fit me)\b/.test(normalized)&&!/\b(show|recommend|find|gift|budget|under|busco|regalo|hasta)\b/.test(normalized)){showSizing(measure);return true;}
    if(pageIsProduct&&/\b(shipping|delivery|envio|entrega|return policy|exchange|devolucion|cambio)\b/.test(normalized)&&!/\b(show|recommend|find|busco|regalo|gift)\b/.test(normalized)){S.productLogistics(/\b(return|exchange|devolucion|cambio)\b/.test(normalized)?"exchange":"shipping");return true;}
    if(/^(?:cart|checkout|view cart|continue to checkout|carrito|pagar|ver carrito)$/.test(normalized)){cartHelp();return true;}
    return oldInput?oldInput(q):false;
  };
  S.closeLink=function(path,kind){return campaign(path,kind,location.search);};
  S.chrome();
  // Optional once-per-tab invitation: never auto-open, no email prompt,
  // no urgency, no interruption of checkout or hidden tabs.
  if(pageIsProduct&&!S.sget("six.close.nudged")&&!S.rm){
    var nudge=el("div","close-nudge");nudge.hidden=true;
    S.wrap.appendChild(nudge);
    var help=btn(nudge,tr("Need help choosing a size?","¿Necesitas ayuda con la talla?"),function(){nudge.hidden=true;S.state.started=true;S.openPanel();showSizing();});
    btn(nudge,tr("No thanks","No, gracias"),function(){nudge.hidden=true;});
    setTimeout(function(){
      if(!document.hidden&&!S.state.open&&S.launcher&&!S.launcher.hidden&&native()){
        S.sset("six.close.nudged","1");nudge.hidden=false;
        setTimeout(function(){nudge.hidden=true;},10000);
      }
    },35000);
    S.wrap.addEventListener("click",function(e){if(S.state.open&&!nudge.contains(e.target))nudge.hidden=true;});
  }
  if(pageIsProduct&&location.hash==="#six-buy"){
    // User explicitly clicked "Choose size & add" on a recommendation.
    S.state.started=true;S.openPanel();showBuy();
  }
})();
