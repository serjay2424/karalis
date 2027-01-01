const vm = require('node:vm')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const html = fs.readFileSync(process.argv[2] || __dirname + '/index.html','utf8')
function element(){
  return {set id(k){nodes[k]=this},append(){},add(){},setAttribute(){},removeAttribute(){},replaceChildren(){},
    scrollIntoView(){}, querySelector:element, value:'', hidden:true}
}
const nodes={}
const document={createElement:element,getElementById:id=>nodes[id]??=element()}
vm.runInNewContext(html.split('<script>')[1].split('</script>')[0]+`
assert(el('review').disabled)
for(const i of [0,1,0]) el('add'+i).onclick()
el('slot').value='20:30'
el('notes').value='Diavola a spicchi'
el('review').onclick()
for(const s of ['21,50','20:30','2 × Margherita','Diavola a spicchi'])
  assert(el('message').value.includes(s))
assert(el('send').hidden)
qty[0]--
draw()
assert(el('result').hidden && el('total').textContent.includes('15,00'))
assert(!el('message').value)
qty.fill(0)
draw()
assert(el('review').disabled)
`,{document,Option:class{},IntersectionObserver:class{observe(){}},assert})
console.log('Italian pickup preview passed')
