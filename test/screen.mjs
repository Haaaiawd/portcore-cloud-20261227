import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import assert from 'node:assert/strict'
class Element{
 constructor(){this.children=[];this.dataset={};this.style={};this.value='';this.textContent=''}
 replaceChildren(...v){this.children=v}
 append(...v){this.children.push(...v)}
 querySelector(k){return get(k)}
 querySelectorAll(){return []}
 focus(){} scrollIntoView(){} add(){} before(){}
}
const els=new Map()
function get(k){if(!els.has(k))els.set(k,new Element());return els.get(k)}
const html=readFileSync('dist/Case.html','utf8')
const script=html.split('<script>').at(-1).split('</script>')[0]
const env=vm.createContext({performance,document:{getElementById:get,querySelector:get,createElement:()=>new Element()},clearInterval,structuredClone,innerWidth:1350,Option:class{}})
const run=s=>vm.runInContext(s,env)
run(script)
run('openCase(1)')
assert.equal(get('compare').children.length,2)
assert.equal(get('.confirmCard').dataset.alert,'block')
assert.equal(get('legs').children.length,5)
get('compare').children[0].onclick()
run("answers=[false,true];$('reason').value='码头确认已进场且未装';$('routeForm').onsubmit({preventDefault(){}})")
assert.match(get('decisionTitle').textContent,/04/)
assert.equal(get('compare').children.length,0)
assert.equal(get('.confirmCard').dataset.alert,'done')
run('seek(2)')
assert.equal(get('.confirmCard').dataset.alert,'wait')
run('seek(5)')
assert.equal(get('.confirmCard').dataset.alert,'done')
run('openCase(2)')
assert.match(get('decisionTitle').textContent,/接驳失约/)
assert.equal(get('.confirmCard').dataset.alert,'block')
run('openCase(0)')
assert.equal(get('.confirmCard').dataset.alert,'wait')
assert.ok(run("observations.some(o=>o.step==='submit'&&o.ref==='04')"))
assert.ok(run("observations.some(o=>o.step==='open')"))
console.log('Screen logic OK, simulated DOM')
