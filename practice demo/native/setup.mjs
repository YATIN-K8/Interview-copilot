import fs from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
fs.mkdirSync('jars',{recursive:true})
for(const path of ['org/junit/platform/junit-platform-console-standalone/1.11.4','org/mockito/mockito-core/4.11.0','net/bytebuddy/byte-buddy/1.12.19','net/bytebuddy/byte-buddy-agent/1.12.19','org/objenesis/objenesis/3.3']){
 const [,name,v]=path.match(/([^/]+)\/([^/]+)$/)
 const file='jars/'+name+'.jar'
 const url='https://repo.maven.apache.org/maven2/'+path+'/'+name+'-'+v+'.jar'
 const curl=(...args)=>execFileSync('curl.exe',['-fsSL','--retry','2',...args])
 curl(url,'-o',file)
 if(createHash('sha1').update(fs.readFileSync(file)).digest('hex')!==curl(url+'.sha1').toString().trim())throw Error(name)
}
