// Lightweight semantic DOM for script regression tests. Does not model visual layout.
const decode=text=>text.replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
const dataKey=name=>name.slice(5).replace(/-([a-z])/g,(_,letter)=>letter.toUpperCase());
class Element {
  constructor(tag='div',owner){this.tagName=tag.toLowerCase();this.owner=owner;this.children=[];this.attrs={};this.dataset={};this.listeners=new Map();this._text='';this.style={};this.open=false;this.validityMessage='';this.classList={contains:name=>this.className.split(/\s+/).includes(name),add:(...names)=>{this.className=[...new Set([...this.className.split(/\s+/).filter(Boolean),...names])].join(' ');},remove:(...names)=>{this.className=this.className.split(/\s+/).filter(name=>!names.includes(name)).join(' ');},toggle:(name,force)=>{const value=force===undefined?!this.classList.contains(name):force;value?this.classList.add(name):this.classList.remove(name);return value;}};}
  get id(){return this.attrs.id||'';}set id(value){this.attrs.id=String(value);}
  get className(){return this.attrs.class||'';}set className(value){this.attrs.class=value;}
  get textContent(){return this._text+this.children.map(child=>child.textContent).join('');}set textContent(value){this._text=String(value);this.children=[];}
  get value(){if(this._value!==undefined)return this._value;if(this.tagName==='textarea')return this.textContent;if(this.tagName==='select'){const options=this.querySelectorAll('option');return (options.find(node=>'selected'in node.attrs)||options[0])?.value||'';}return this.attrs.value||'';}set value(value){this._value=String(value);}
  get checked(){return this._checked??('checked'in this.attrs);}set checked(value){this._checked=Boolean(value);if(value&&this.attrs.type==='radio'){const form=this.closest('form');form?.querySelectorAll('input').forEach(input=>{if(input!==this&&input.attrs.name===this.attrs.name&&input.attrs.type==='radio')input._checked=false;});}}
  get disabled(){return this._disabled??('disabled'in this.attrs);}set disabled(value){this._disabled=Boolean(value);}
  get hidden(){return this._hidden??('hidden'in this.attrs);}set hidden(value){this._hidden=Boolean(value);}
  setAttribute(name,value){this.attrs[name]=String(value);if(name.startsWith('data-'))this.dataset[dataKey(name)]=String(value);}
  getAttribute(name){return this.attrs[name]??null;}
  removeAttribute(name){delete this.attrs[name];}
  append(...nodes){for(const node of nodes){node.parent=this;this.children.push(node);}}
  replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes);}
  replaceWith(node){const at=this.parent.children.indexOf(this);this.parent.children[at]=node;node.parent=this.parent;}
  set innerHTML(html){this._html=html;this.children=[];this._text='';parse(html,this,this.owner);}
  get innerHTML(){return this._html||'';}
  matches(selector){
    if(selector.endsWith(':checked')){if(!this.checked)return false;selector=selector.slice(0,-8);}
    const attributes=[...selector.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)];
    for(const [,name,value]of attributes){const actual=name.startsWith('data-')?this.dataset[dataKey(name)]:this.attrs[name];if(actual===undefined||(value!==undefined&&actual!==value))return false;}
    selector=selector.replace(/\[[^\]]*\]/g,'');
    const id=selector.match(/#([\w-]+)/);if(id&&this.id!==id[1])return false;
    for(const [,name]of selector.matchAll(/\.([\w-]+)/g))if(!this.classList.contains(name))return false;
    const tag=selector.match(/^[\w-]+/);return !tag||this.tagName===tag[0].toLowerCase();
  }
  querySelectorAll(selector){
    const selectors=selector.split(',').map(part=>part.trim());const found=[];
    const visit=node=>{for(const child of node.children){for(const candidate of selectors){const parts=candidate.match(/(?:\[[^\]]*\]|[^\s])+/g)||[];let index=parts.length-1;if(!child.matches(parts[index]||''))continue;let ancestor=child.parent;index--;while(index>=0&&ancestor){if(ancestor.matches(parts[index]))index--;ancestor=ancestor.parent;}if(index<0){found.push(child);break;}}visit(child);}};
    visit(this);return found;
  }
  querySelector(selector){return this.querySelectorAll(selector)[0]||null;}
  closest(selector){let node=this;while(node){if(node.matches(selector))return node;node=node.parent;}return null;}
  addEventListener(type,handler){const handlers=this.listeners.get(type)||[];handlers.push(handler);this.listeners.set(type,handlers);}
  async fire(type,extra={}){const event={type,target:this,preventDefault(){},...extra};for(const handler of this.listeners.get(type)||[])await handler(event);}
  showModal(){this.open=true;}
  close(){this.open=false;this.fire('close');}
  focus(){this.owner.activeElement=this;}
  select(){this.selectedText=true;}
  scrollIntoView(){}
  getBoundingClientRect(){return {top:0,left:0,right:100,bottom:100};}
  getClientRects(){return [this.getBoundingClientRect()];}
  setCustomValidity(value){this.validityMessage=value;}
  reportValidity(){if(this.tagName!=='form')return !this.validityMessage;return this.querySelectorAll('input,textarea,select').every(input=>{if(input.validityMessage)return false;if(!('required'in input.attrs))return true;if(input.attrs.type==='radio')return this.querySelectorAll('input').some(other=>other.attrs.name===input.attrs.name&&other.checked);return input.value!=='';});}
}
function parse(html,parent,owner){
  const stack=[parent];const tokens=html.match(/<!--[\s\S]*?-->|<![^>]*>|<[^>]+>|[^<]+/g)||[];
  for(const token of tokens){
    if(token.startsWith('<!'))continue;
    if(token.startsWith('</')){const tag=token.slice(2,-1).trim().toLowerCase();for(let i=stack.length-1;i>0;i--)if(stack[i].tagName===tag){stack.length=i;break;}continue;}
    if(token.startsWith('<')){
      const match=token.match(/^<([\w-]+)([\s\S]*?)\/?\s*>$/);if(!match)continue;
      const node=new Element(match[1],owner);
      for(const attr of match[2].matchAll(/([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))node.setAttribute(attr[1],decode(attr[2]??attr[3]??attr[4]??''));
      stack.at(-1).append(node);
      if(!token.endsWith('/>')&&!['input','img','br','hr','meta','link','source','area','wbr'].includes(node.tagName))stack.push(node);
    }else{const node=new Element('#text',owner);node._text=decode(token);stack.at(-1).append(node);}
  }
}
function documentFrom(html){
  const doc=new Element('document');doc.owner=doc;
  doc.createElement=tag=>new Element(tag,doc);doc.createElementNS=(_,tag)=>new Element(tag,doc);
  doc.getElementById=id=>doc.querySelector('#'+id);doc.activeElement=null;
  parse(html,doc,doc);doc.body=doc.querySelector('body')||doc;
  return doc;
}
module.exports={documentFrom};
