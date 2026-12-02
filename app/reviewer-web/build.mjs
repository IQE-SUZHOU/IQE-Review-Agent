import { mkdir,copyFile,rm } from 'node:fs/promises'
await mkdir(new URL('../../plugins/orchestrator-interpreter/lib/',import.meta.url),{recursive:true})
await copyFile(new URL('client.js',import.meta.url),new URL('../../plugins/orchestrator-interpreter/lib/client.js',import.meta.url))
await rm(new URL('../../plugins/orchestrator-interpreter/lib/config.html',import.meta.url),{force:true})
