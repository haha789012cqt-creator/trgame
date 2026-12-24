import type { Ask } from './gm.js'
import 'reflect-metadata'
import {
  Body,
  Controller,
  Module,
  Get,
  Post,
  Query,
  Req,
  Res,
  Param,
  HttpCode,
  Catch,
  type ExceptionFilter,
  type ArgumentsHost,
} from '@nestjs/common'
import { NestFactory } from '@nestjs/core'
import { Server } from 'socket.io'
import type { Request, Response } from 'express'
import { z } from 'zod'
import { audit, traceId, tracing } from './log.js'
import { Store } from './store.js'
import { identity, signIn } from './auth.js'
import { ensure, GameError } from '../../../packages/game-core/src/error.js'
const rid = z.string().regex(/^[\w-]{8,80}$/)
const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[0-9A-Z]{6}$/)
const nick = z.string().trim().min(1).max(12)
const create = z.object({ requestId: rid, story: z.string().regex(/^[a-zA-Z][\w-]{0,70}$/), nick })
const join = z.object({ requestId: rid, code, nick })
const cmd = z
  .object({
    requestId: rid,
    type: z.enum([
      'ready',
      'unready',
      'start',
      'chat',
      'leave',
      'submit',
      'withdraw',
      'share',
      'vote',
      'raiseHand',
      'renewHand',
      'releaseHand',
      'intervene',
    ]),
    sceneRevision: z.number().int().positive().optional(),
    anchorEventId: z
      .string()
      .regex(/^[0-9]{1,16}$/)
      .optional(),
    target: z
      .string()
      .regex(/^f[0-5]$/)
      .optional(),
    defense: z.enum(['dodge', 'counter']).optional(),
    heroId: z.string().uuid().optional(),
    revision: z.number().int().positive().optional(),
    handId: z
      .string()
      .regex(/^h[0-9]{1,16}$/)
      .optional(),
    seat: z.string().max(1).optional(),
    card: z.unknown().optional(),
    to: z.string().max(15).optional(),
    clue: z.string().max(20).optional(),
    round: z.number().int().optional(),
    text: z.string().trim().min(1).max(800).optional(),
    choice: z.string().max(60).optional(),
    confirmed: z.boolean().optional(),
  })
  .refine((c) => c.type === 'submit' || c.type === 'intervene' || !c.text || c.text.length <= 500)
@Catch()
class Errors implements ExceptionFilter {
  catch(err: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>()
    const trace = traceId()
    if (err instanceof GameError) {
      audit('reject', { cause: err.reason || 'rule_' + err.status, status: err.status })
      return res
        .status(err.status)
        .json({ message: err.message, trace, kind: err.reason === 'question' ? 'question' : undefined })
    }
    if (err instanceof z.ZodError)
      return res.status(400).json({ trace, message: '检查房间码、昵称或行动内容后重试' })
    const n = Number((err as { status?: number })?.status)
    if (n >= 400 && n < 500) return res.status(n).json({ trace, message: '请求格式或路径有误' })
    audit('exception', { cause: err instanceof Error ? err.name : 'unknown' })
    res.status(503).json({ trace, message: '服务暂时不可用，请稍后重试' })
  }
}
export async function serve(port: number, legacyFixtures = false, testingModel?: Ask) {
  if (legacyFixtures || testingModel)
    ensure(
      port === 0 && process.env.TR_TEST_DB === 'yes' && process.env.PGDATABASE?.endsWith('_test'),
      '旧版演练只可在隔离测试库创建',
    )
  const db = new Store(legacyFixtures, testingModel)
  const origin = process.env.PUBLIC_ORIGIN
  ensure(origin || process.env.NODE_ENV !== 'production', '请配置站点来源')
  const same = (value?: string) =>
    !!value && (origin ? origin === value : /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(value))
  const who = async (r: Request, res: Response, publicView = false) => {
    res.setHeader('Cache-Control', 'no-store')
    if (r.method === 'POST') ensure(same(r.headers.origin) && r.is('application/json'), '请从本站提交', 403)
    const user = await identity(r.headers.cookie || '')
    ensure(publicView || user.loggedIn, '请先登录后再进入房间', 401)
    return user
  }
  const signInSchema = z.object({
    account: z.string().trim().min(1).max(60),
    password: z.string().min(1).max(128),
  })
  @Controller('api')
  class Rooms {
    @Get('health') async health() {
      await db.pool.query('SELECT 1 FROM rooms LIMIT 1')
      return { ok: true }
    }
    @Post('login')
    @HttpCode(200)
    async login(@Req() r: Request, @Res({ passthrough: true }) res: Response, @Body() body: unknown) {
      ensure(same(r.headers.origin) && r.is('application/json'), '请从本站登录', 403)
      const { account, password } = signInSchema.parse(body)
      const cookie = await signIn(account, password, r.headers.cookie || '')
      res.setHeader('Cache-Control', 'no-store')
      res.setHeader('Set-Cookie', cookie)
      return { ok: true }
    }
    @Get('home') async home(@Req() r: Request, @Res({ passthrough: true }) res: Response) {
      return db.home(await who(r, res, true))
    }
    @Get('admin/rooms') async directory(
      @Req() r: Request,
      @Res({ passthrough: true }) res: Response,
      @Query() query: unknown,
    ) {
      return db.adminList(await who(r, res), query)
    }
    @Get('admin/rooms/:code') async observe(
      @Req() r: Request,
      @Res({ passthrough: true }) res: Response,
      @Param('code') id: string,
    ) {
      const member = await who(r, res)
      return db.adminWatch(member, code.parse(id))
    }
    @Get('heroes') async roster(@Req() r: Request, @Res({ passthrough: true }) res: Response) {
      return db.heroes((await who(r, res)).uid)
    }
    @Post('heroes') @HttpCode(200) async saveHero(
      @Req() r: Request,
      @Res({ passthrough: true }) res: Response,
      @Body() body: unknown,
    ) {
      const person = await who(r, res)
      const data = z
        .object({
          requestId: rid,
          id: z.string().uuid().optional(),
          revision: z.number().int().positive().optional(),
          card: z.unknown(),
        })
        .strict()
        .parse(body)
      return db.saveHero(person.uid, data, async () =>
        ensure((await who(r, res)).uid === person.uid, '请重新登录', 401),
      )
    }
    @Post('heroes/:id/resolve') @HttpCode(200) async resolve(
      @Req() r: Request,
      @Res({ passthrough: true }) res: Response,
      @Param('id') id: string,
    ) {
      const { uid } = await who(r, res)
      return db.resolveHero(uid, z.string().uuid().parse(id), async () =>
        ensure((await who(r, res)).uid === uid, '请重新登录', 401),
      )
    }
    @Get('history') async history(
      @Req() r: Request,
      @Res({ passthrough: true }) res: Response,
      @Query() query: unknown,
    ) {
      const person = await who(r, res)
      const filter = z
        .object({
          cursor: z
            .string()
            .max(80)
            .refine((cursor) => {
              const fields = cursor.split('|')
              return (
                fields.length === 2 &&
                z.iso.datetime().safeParse(fields[0]).success &&
                code.safeParse(fields[1]).success
              )
            })
            .optional(),
          q: z.string().trim().max(80).optional(),
          phase: z.enum(['play', 'end', 'lobby']).optional(),
        })
        .parse(query)
      return db.archive(person.uid, filter)
    }
    @Get('history/:code/export') async book(
      @Req() r: Request,
      @Res({ passthrough: true }) res: Response,
      @Param('code') id: string,
      @Query('scope') mode?: string,
    ) {
      return db.export(
        (await who(r, res)).uid,
        code.parse(id),
        z.enum(['personal', 'public']).default('public').parse(mode) === 'personal',
      )
    }
    @Post('rooms/:code/ask') @HttpCode(200) async consult(
      @Req() r: Request,
      @Res({ passthrough: true }) res: Response,
      @Param('code') id: string,
      @Body() body: unknown,
    ) {
      const person = await who(r, res)
      const q = z
        .object({
          requestId: rid,
          text: z.string().trim().min(1).max(800),
          history: z
            .array(z.object({ q: z.string().max(300), a: z.string().max(1000) }))
            .max(3)
            .optional(),
        })
        .parse(body)
      return db.question(code.parse(id), person.uid, q, async () =>
        ensure((await who(r, res)).uid === person.uid, '请重新登录', 401),
      )
    }
    @Get('rooms/:code') async read(
      @Req() r: Request,
      @Res({ passthrough: true }) res: Response,
      @Param('code') id: string,
    ) {
      return db.read(code.parse(id), (await who(r, res)).uid, r.query.playback === 'poll')
    }
    @Post('rooms') @HttpCode(200) async create(
      @Req() r: Request,
      @Res({ passthrough: true }) res: Response,
      @Body() body: unknown,
    ) {
      return db.execute((await who(r, res)).uid, { type: 'create', ...create.parse(body) })
    }
    @Post('join') @HttpCode(200) async join(
      @Req() r: Request,
      @Res({ passthrough: true }) res: Response,
      @Body() body: unknown,
    ) {
      return db.execute((await who(r, res)).uid, { type: 'join', ...join.parse(body) })
    }
    @Post('rooms/:code/command') @HttpCode(200) async apply(
      @Req() r: Request,
      @Res({ passthrough: true }) res: Response,
      @Param('code') id: string,
      @Body() body: unknown,
    ) {
      const { uid } = await who(r, res)
      return db.execute(uid, { ...cmd.parse(body), code: code.parse(id) }, async () => {
        ensure((await who(r, res)).uid === uid, '请重新登录', 401)
      })
    }
  }
  @Module({ controllers: [Rooms] })
  class App {}
  const app = await NestFactory.create(App, { logger: ['error'] })
  app.use(tracing)
  app.useGlobalFilters(new Errors())
  const io = new Server(app.getHttpServer(), {
    serveClient: false,
    maxHttpBufferSize: 16384,
    allowRequest: (req, cb) =>
      cb(
        null,
        req.headers.origin
          ? same(req.headers.origin)
          : req.headers['sec-fetch-site'] === 'same-origin' || !origin,
      ),
  })
  db.notify = (uids, room) => {
    if (uids.length) io.to(room ? [...uids, 'watch:' + room] : uids).emit('changed')
  }
  io.use(async (socket, next) => {
    try {
      const user = await identity(socket.request.headers.cookie || '')
      ensure(user.loggedIn, '请先登录', 401)
      if (socket.handshake.auth?.adminWatch !== undefined) {
        const room = code.parse(socket.handshake.auth.adminWatch)
        await db.adminWatch(user, room)
        socket.data.adminWatch = room
      }
      socket.data.uid = user.uid
      next()
    } catch {
      next(new Error('请重新验证身份'))
    }
  })
  io.on('connection', (socket) => {
    const uid = socket.data.uid as string
    if (socket.data.adminWatch) {
      // Subscribe to public change hints only. Never attach this observer to the player scheduler.
      socket.join('watch:' + socket.data.adminWatch)
      const recheck = setInterval(async () => {
        const account = await identity(socket.request.headers.cookie || '').catch(() => null)
        if (account?.uid !== uid || !account?.admin) socket.disconnect(true)
      }, 30000)
      socket.once('disconnect', () => clearInterval(recheck))
      return
    }
    socket.join(uid)
    const active = code.safeParse(socket.handshake.auth?.code)
    if (active.success) {
      void db
        .attach(active.data, uid, socket.id)
        .then((detach) => {
          if (!detach) return
          if (!socket.connected) detach()
          else socket.once('disconnect', detach)
        })
        .catch(() => {})
    }
    socket.on('watch', async (id: unknown, reply: unknown) => {
      const respond = (ok: boolean) => {
        if (typeof reply === 'function') reply(ok)
      }
      const parsed = code.safeParse(id)
      if (!parsed.success) return respond(false)
      try {
        const snapshot = await db.read(parsed.data, uid)
        if (!snapshot.spectator || !socket.connected) return respond(false)
        for (const old of socket.rooms) if (old.startsWith('watch:')) socket.leave(old)
        socket.join('watch:' + parsed.data)
        respond(true)
      } catch {
        respond(false)
      }
    })
    db.online.add(uid)
    const update = () =>
      db.pool
        .query(
          'SELECT roster FROM rooms WHERE roster @> ARRAY[$1]::text[] ORDER BY updated_at DESC LIMIT 12',
          [uid],
        )
        .then((x) => db.notify([...new Set<string>(x.rows.flatMap((r) => r.roster))]))
        .catch(() => {})
    void update()
    const verify = setInterval(async () => {
      const account = await identity(socket.request.headers.cookie || '').catch(() => null)
      if (account?.uid !== uid) socket.disconnect(true)
    }, 30000)
    socket.on('disconnect', () => {
      clearInterval(verify)
      if (!io.sockets.adapter.rooms.get(uid)?.size) db.online.delete(uid)
      void update()
    })
  })
  await app.listen(port, '127.0.0.1')
  const timer = setInterval(() => void db.work(), 750)
  return {
    url: await app.getUrl(),
    async close() {
      clearInterval(timer)
      await io.close()
      await app.close()
      await db.close()
    },
  }
}
