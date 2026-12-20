// Filial aralashmasligini tekshiradi: bo'sh filial (masalan, yangi ochilgan) doirasi bilan barcha GET marshrutlarini haqiqiy bazada chaqiradi.
// Ishlatish (avval: npm run build):  node scripts/filial-leak-audit.mjs <filial_id>
// Bo'sh filial uchun bo'sh bo'lmagan javob = aralashish nomzodi (umumiy kataloglar, masalan kurslar/savollar, normal).
import 'reflect-metadata'
import { NestFactory } from '@nestjs/core'
import { AppModule } from '../dist/app.module.js'

const FILIAL = Number(process.argv[2] ?? 3)
const scope = { ids: [FILIAL], allowed: [FILIAL], all: false, writeId: FILIAL }
const app = await NestFactory.createApplicationContext(AppModule, { logger: false })
import { DataSource } from 'typeorm'
const ds = app.get(DataSource)
const needles = [
  ...(await ds.query(`SELECT id::text AS n FROM student_intakes WHERE filial_id <> $1`, [FILIAL])).map((r) => r.n),
  ...(await ds.query(`SELECT email AS n FROM users WHERE filial_id IS NOT NULL AND filial_id <> $1`, [FILIAL])).map((r) => r.n),
]
const foreign = (txt) => needles.find((n) => txt.includes(n))
const controllers = [...app.container.getModules().values()].flatMap((m) => [...m.controllers.values()]).filter((w) => w.instance && w.metatype)

const RP = { REQUEST: 0, RESPONSE: 1, NEXT: 2, BODY: 3, QUERY: 4, PARAM: 5, HEADERS: 6 }
const fakeReq = { filial: scope, user: { sub: 0, role: 'manager', email: 'audit@x' }, query: {}, params: {}, headers: {}, body: {}, ip: '127.0.0.1' }
const ctxFor = () => ({ switchToHttp: () => ({ getRequest: () => fakeReq, getResponse: () => ({}), getNext: () => () => undefined }), getType: () => 'http', getClass: () => null, getHandler: () => null })

function isEmpty(v) {
  if (v === null || v === undefined) return true
  if (typeof v === 'number') return v === 0
  if (typeof v === 'string') return v === '' || v === '0'
  if (Array.isArray(v)) return v.every(isEmpty)
  if (typeof v === 'object') return Object.values(v).every(isEmpty)
  return !v
}

const findings = [], skipped = [], unguarded = []
let tested = 0
for (const w of controllers) {
  const cls = w.metatype, inst = w.instance
  const base = Reflect.getMetadata('path', cls) ?? ''
  const classOwned = Reflect.getMetadata('filialOwned', cls)
  for (const name of Object.getOwnPropertyNames(Object.getPrototypeOf(inst))) {
    if (name === 'constructor') continue
    const handler = inst[name]
    if (typeof handler !== 'function') continue
    const method = Reflect.getMetadata('method', handler)
    if (method === undefined) continue
    const path = `/${base}/${Reflect.getMetadata('path', handler) ?? ''}`.replace(/\/+/g, '/')
    const verb = ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'][method] ?? String(method)
    const owned = Reflect.getMetadata('filialOwned', handler) ?? classOwned
    if (path.includes(':') && !owned) unguarded.push(`${verb} ${path}`)
    if (verb !== 'GET' || path.includes(':')) continue
    const args = Reflect.getMetadata('__routeArguments__', cls, name) ?? {}
    const call = []
    let bad = false
    for (const [key, spec] of Object.entries(args)) {
      const [type] = key.split(':')
      const idx = spec.index
      if (spec.factory) { try { call[idx] = spec.factory(spec.data, ctxFor()) } catch { bad = true } }
      else if (Number(type) === RP.REQUEST) call[idx] = fakeReq
      else if (Number(type) === RP.QUERY) call[idx] = spec.data ? undefined : {}
      else if (Number(type) === RP.HEADERS) call[idx] = {}
      else call[idx] = undefined
    }
    if (bad) { skipped.push(`${path} (arg)`); continue }
    try {
      const res = await handler.apply(inst, call)
      tested++
      const s0 = JSON.stringify(res) ?? ''
      const hit = foreign(s0)
      if (hit) findings.push(`!!! BOSHQA FILIAL MA'LUMOTI: ${verb} ${path} [${inst.constructor.name}.${name}] -> ${hit}`)
      if (FILIAL === 3 && !isEmpty(res)) {
        const s = JSON.stringify(res)
        findings.push(`${verb} ${path}  [${inst.constructor.name}.${name}]  ${s.length > 150 ? s.slice(0, 150) + '…' : s}`)
      }
    } catch (e) { skipped.push(`${path}: ${String(e.message).slice(0, 70)}`) }
  }
}
await app.close()
console.log(`FILIAL ${FILIAL}: tekshirildi ${tested} ta GET; bo'sh bo'lmagan javoblar: ${findings.length}; o'tkazib yuborilgan: ${skipped.length}`)
console.log('--- BO\'SH FILIAL BO\'SH BO\'LMAGAN JAVOB BERGAN (aralashish nomzodlari):'); findings.forEach((l) => console.log(l))
console.log('--- :param bor, lekin @FilialOwned yo\'q marshrutlar (qo\'lda tekshirish):'); unguarded.forEach((l) => console.log(l))
console.log('--- o\'tkazib yuborilgan:'); skipped.forEach((l) => console.log(l))
