import { execFileSync } from 'node:child_process'
import { cp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'

const [tag, path] = process.argv.slice(2)
if (!/^v\d+\.\d+\.\d+$/.test(tag) || !path) throw new Error('Supply a release tag and empty destination.')
const git = (...args:string[]) => execFileSync('git',args,{encoding:'utf8'}).trim()
const sha = git('rev-parse','--verify','refs/tags/' + tag + '^{commit}')
if (git('rev-parse','HEAD') !== sha || git('status','--porcelain','--','starter')) {
  throw new Error('Check out the tagged release and ensure starter is clean.')
}
const destination = resolve(path)
await mkdir(destination, {recursive:true})
if ((await readdir(destination)).some(item => item !== '.git')) throw new Error('Use an empty destination.')
await cp('starter',destination,{recursive:true,errorOnExist:true,force:false})
const file = join(destination,'.github/workflows/instagram.yml')
const template = await readFile(file,'utf8')
const rendered = template.replace(/@0{40} # v[\d.]+/, '@' + sha + ' # ' + tag)
if (rendered === template) throw new Error('Release marker missing.')
await writeFile(file,rendered)
console.log('Prepared ' + tag + ' at ' + sha)
