// Universal Links de iOS: la app de la tienda (Team 26C387RBX7, bundle
// app.moyiq.ios) abre los enlaces /app/* de app.moyiq.app solo si este archivo
// declara su app ID y build.js lo copia a la raíz del dominio.
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const aasa = JSON.parse(readFileSync(join(root, 'public', '.well-known', 'apple-app-site-association'), 'utf8'))

describe('apple-app-site-association', () => {
  it('declara el app ID de la LLC para /app/*', () => {
    const d = aasa.applinks.details[0]
    expect(d.appIDs).toEqual(['26C387RBX7.app.moyiq.ios'])
    expect(d.components.map((c) => c['/'])).toContain('/app/*')
  })
  it('build.js lo copia a dist/.well-known', () => {
    const build = readFileSync(join(root, 'build.js'), 'utf8')
    expect(build).toMatch(/'apple-app-site-association'\),\s*\n\s*path\.join\(dist, '\.well-known', 'apple-app-site-association'\)/)
  })
})
