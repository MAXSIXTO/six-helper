import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const code=readFileSync(new URL("../dist/six.p6.js",import.meta.url),"utf8");
const S={p3:1};vm.runInNewContext(code,{window:{SIX:S},URLSearchParams});
const {fraction,bestSize,measurement,campaign,groupsFrom}=S.closeCore;
test("exact chart measurements handle halves and don't guess malformed values",()=>{
 assert.equal(fraction("26 1/2"),26.5); assert.equal(fraction("23"),23);
 assert.ok(Number.isNaN(fraction("26 1/0"))); assert.ok(Number.isNaN(fraction("unknown")));
});
test("closest matching flat measurement excludes unavailable sizes",()=>{
 const rows=[{size:"S",width:20,available:true},{size:"M",width:21,available:false},{size:"L",width:23,available:true}];
 assert.equal(bestSize(rows,21,"in").size,"S");assert.equal(bestSize(rows,21.5,"in").size,"L");
 assert.equal(bestSize(rows,23,"unknown"),null);
});
test("understands inches and centimeters but rejects height and weight",()=>{
 assert.equal(measurement("23 in").width,23);assert.equal(measurement("ancho 58 cm").unit,"cm");
 assert.equal(measurement("180 lb"),null);assert.equal(measurement("5 feet 10"),null);
});
test("campaign links are native same-origin paths and preserve a present acquisition source",()=>{
 let u=new URL(campaign("/products/hoodie","choose","?utm_source=tiktok&utm_medium=social&utm_campaign=launch&email=unsafe"),"https://lareina.homes");
 assert.equal(u.searchParams.get("utm_source"),"tiktok");assert.equal(u.searchParams.get("utm_content"),"six_choose");
 assert.equal(u.searchParams.get("email"),null);
 u=new URL(campaign("/cart","cart",""),"https://lareina.homes");
 assert.equal(u.searchParams.get("utm_source"),"six");assert.equal(u.pathname,"/cart");
});
test("native options preserve all choices, never guess an unavailable variant",()=>{
 const input=(kind,value,disabled=false)=>({getAttribute:()=>kind,value,disabled});
 const groups=groupsFrom([input("SIZE","M"),input("SIZE","L",true),input("COLOR","Black")]);
 assert.equal(groups.SIZE.length,2);assert.equal(groups.SIZE[1].disabled,true);assert.equal(groups.COLOR[0].value,"Black");
});
test("checkout uses existing product-scoped add-to-cart and requires cart confirmation",()=>{
 assert.match(code,/button\[data-product="add"\]\[data-testid="product.add.to.cart"\]/);
 assert.match(code,/buttons.length!==1/);assert.match(code,/current.button.click\(\)/);
 assert.match(code,/cart updated:/);assert.match(code,/Check the native cart to confirm before retrying/);
 assert.doesNotMatch(code,/fetch\(|document\.cookie|sendBeacon|\/api\//);
});
test("native recovery is the only active new-customer sequence by default",()=>{
 const p4=readFileSync(new URL("../dist/six.p4.js",import.meta.url),"utf8");
 assert.match(p4,/me.dataset.sixCustomRecovery !== "1"/);
 assert.match(p4,/post\("\/api\/bought"/);
});
test("part 6 is identical to reviewed source and remains under budget",()=>{
 assert.equal(code,readFileSync(new URL("../src/parts/p6.js",import.meta.url),"utf8"));
 assert.ok(Buffer.byteLength(code)<16*1024);
});
