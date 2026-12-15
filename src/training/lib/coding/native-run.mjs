// Judge0's Python runner is a fixed launcher. Candidate files only reach javac/tsc inside the box.
export const launcher = String.raw`
import json,sys,subprocess,os
kind,src,boot=json.load(sys.stdin)
root='/usr/local/native/'
def call(*cmd):
    subprocess.run(cmd,check=True)
if kind=='java':
    open('Main.java','w').write(src)
    cp='.:/usr/local/native/jars/*'
    opts=['-Xmx160m','-XX:ActiveProcessorCount=2','-XX:+UseSerialGC','-XX:-UsePerfData']
    call('javac',*['-J'+v for v in opts],'-proc:none','-cp',cp,'Main.java')
    call('java',*opts,'-cp',cp,'Main')
else:
    os.symlink(root+'node_modules','node_modules')
    node=root+'node_modules/node-linux-x64/bin/node'
    open('solution.ts','w').write(src)
    open('boot.mjs','w').write(boot)
    open('package.json','w').write('{"type":"module"}')
    call(node,'node_modules/typescript/bin/tsc','--strict','--experimentalDecorators','--skipLibCheck','--module','ESNext','--moduleResolution','bundler','--target','ES2022','solution.ts')
    call(node,'boot.mjs')
`;
const boot = `
import {JSDOM} from 'jsdom';
const w=new JSDOM('<body></body>',{url:'http://localhost'}).window;
Object.assign(globalThis,{window:w,document:w.document,Node:w.Node,HTMLElement:w.HTMLElement,Event:w.Event,localStorage:w.localStorage});
globalThis.jasmineFactory=(await import('jasmine-core')).default;
await import('zone.js/node');
await import('@angular/compiler');
await import('./solution.js');`;
export function nativeInput(n, code, submit) {
  const tests = n.tests.slice(0, submit ? undefined : 2);
  const src = n.build(code, tests);
  return [
    n.language,
    src,
    n.language === "angular" ? boot : "await import('./solution.js')",
  ];
}
