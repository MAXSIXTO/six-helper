import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const code=readFileSync(new URL("../dist/six.p5.js",import.meta.url),"utf8");
const SIX={p3:1,norm:s=>String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"")};
vm.runInNewContext(code,{window:{SIX}});
const {intent,select}=SIX.salesCore;
const catalog=[
{name:"LA REINA DEL CARTEL Hoodie — Black & 24K Gold",price:69.99,path:"/products/la-reina",colors:"",sold:false},
{name:"Stay Blessed Black Gold Hoodie",price:69.99,path:"/products/stay-blessed",colors:"Black",sold:false},
{name:"FAMILIA Gold Hoodie",price:79.99,path:"/products/familia",colors:"Black",sold:false},
{name:"Black Gold Hoodie",price:45,path:"/products/sold",colors:"Black",sold:true},
{name:"Crown Gold Tee",price:44.99,path:"/products/crown",colors:"Black",sold:false},
{name:"Stay Blessed Tee",price:39.99,path:"/products/blessed-tee",colors:"Black",sold:false}
];
test("multi-intent gift request respects budget, product type and colors",()=>{
const i=intent("I need a black gold hoodie for a gift under $75. What do you recommend and can you help with size?");
assert.equal(i.garment,"hoodie");assert.equal(i.budget,75);assert.equal(i.fit,true);
const choices=select(catalog,i);assert.equal(choices.length,2);
assert.ok(choices.every(p=>p.price<=75&&!p.sold&&p.name.includes("Hoodie")));
});
test("Spanish discovery respects the same filters",()=>{
const i=intent("Busco una sudadera negra de oro para regalo hasta $75");
assert.equal(i.budget,75); assert.equal(i.black,true); assert.equal(i.gold,true);
assert.equal(select(catalog,i).length,2);
});
test("no match stays no match rather than breaking budget",()=>{
assert.equal(select(catalog,intent("Show me hoodies under $15")).length,0);
});
test("legacy support and sizing continue to handle support questions",()=>{
assert.equal(intent("What is my order status?"),null);
assert.equal(intent("What size hoodie fits me?"),null);
});
test("cross-sell picks complementary garment and never repeats current item",()=>{
const cur=catalog[1];const picks=select(catalog,intent("Complete the look"),cur);
assert.equal(picks[0].path,"/products/blessed-tee");
assert.ok(picks.every(p=>p.path!==cur.path&&/Tee/i.test(p.name)));
});
test("followup retains budget and color filters",()=>{
const a=intent("Black gold hoodie under $75"),b=intent("Cheaper options",a);
assert.equal(b.budget,75);assert.equal(b.garment,"hoodie");assert.equal(b.black,true);
});
test("part 5 ships exactly as source and p3 routes typed and spoken input",()=>{
assert.equal(code,readFileSync(new URL("../src/parts/p5.js",import.meta.url),"utf8"));
assert.match(readFileSync(new URL("../dist/six.p3.js",import.meta.url),"utf8"),/e\.salesInput&&e\.salesInput\(n\)/);
});

test("short color followup retains garment and original budget",()=>{
 const a=intent("Show me hoodies under $75"), b=intent("Only black",a);
 assert.equal(b.garment,"hoodie");assert.equal(b.budget,75);assert.equal(b.black,true);
});
