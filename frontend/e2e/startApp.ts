import { execFileSync, spawn } from 'node:child_process'
import { appendFileSync, existsSync, readdirSync, writeFileSync } from 'node:fs'
import { createServer, type AddressInfo, type Server } from 'node:net'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { mailFile } from './mail'

const backend = resolve(import.meta.dirname, '../../backend')
const docker = (...args: string[]) => execFileSync('docker', args, { encoding: 'utf8' }).trim()

async function until(what: string, ready: () => Promise<boolean> | boolean, seconds: number) {
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) {
    if (await ready()) return
  }
  throw new Error(`${what} did not start within ${seconds} seconds.`)
}

/** Accepts emails like a real mail server and keeps them in a file, where the tests read them. */
function startMailServer() {
  writeFileSync(mailFile, '')
  const server = createServer((socket) => {
    let text = ''
    let inMessage = false
    const reply = (line: string) => socket.write(`${line}\r\n`)
    reply('220 e2e')
    socket.on('error', () => socket.destroy())
    socket.on('data', (chunk) => {
      text += chunk.toString()
      for (let end; (end = text.indexOf(inMessage ? '\r\n.\r\n' : '\r\n')) >= 0; ) {
        const part = text.slice(0, end)
        text = text.slice(end + (inMessage ? 5 : 2))
        if (inMessage) {
          appendFileSync(mailFile, `${part}\n`)
          inMessage = false
          reply('250 OK')
        } else if (part === 'DATA') {
          inMessage = true
          reply('354 Go on')
        } else if (part === 'QUIT') {
          reply('221 Bye')
          socket.end()
        } else reply('250 OK')
      }
    })
  })
  return new Promise<Server>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}

/** Starts the packaged app with an empty database of its own, and removes both at the end. */
export default async function startApp() {
  const target = join(backend, 'target')
  const jar = existsSync(target) && readdirSync(target).find((file) => file.endsWith('.jar'))
  if (!jar) throw new Error('Build the backend first: run "mvnw verify" in backend/.')
  if (!existsSync(resolve(import.meta.dirname, '../dist/index.html'))) {
    throw new Error('Build the frontend first: run "npm run build".')
  }

  const container = docker(
    ...['run', '--rm', '-d', '-p', '127.0.0.1::5432', '--tmpfs', '/var/lib/postgresql/data'],
    ...['-e', 'POSTGRES_USER=e2e', '-e', 'POSTGRES_PASSWORD=e2e', '-e', 'POSTGRES_DB=e2e', 'postgres:16-alpine'],
  )
  const port = docker('port', container, '5432').split(':').at(-1)!
  const mail = await startMailServer()
  let log = ''
  const app = spawn(
    'java',
    [
      ...['-Xmx400m', '-jar', join(target, jar), '--spring.web.resources.static-locations=file:../frontend/dist/'],
      // The stand-in mail server has no encryption or login.
      ...['auth', 'starttls.enable', 'starttls.required'].map((name) => `--spring.mail.properties[mail.smtp.${name}]=false`),
    ],
    {
      cwd: backend,
      env: {
        ...process.env,
        SPRING_PROFILES_ACTIVE: 'production',
        PORT: '8090',
        POSTGRES_HOST: '127.0.0.1',
        POSTGRES_PORT: port,
        POSTGRES_USER: 'e2e',
        POSTGRES_PASSWORD: 'e2e',
        POSTGRES_DB: 'e2e',
        SITE_URL: 'http://localhost:8090',
        MAIL_HOST: '127.0.0.1',
        MAIL_PORT: String((mail.address() as AddressInfo).port),
        MAIL_USERNAME: '',
        MAIL_PASSWORD: '',
        MAIL_FROM: 'chessmentor@example.com',
      },
    },
  )
  app.stdout.on('data', (text) => (log += text))
  app.stderr.on('data', (text) => (log += text))

  function stop() {
    app.kill()
    mail.close()
    docker('stop', '-t', '1', container)
  }

  try {
    // Asks over the network, which PostgreSQL only answers once it is fully set up.
    await until('The database', () => {
      try {
        return docker('exec', container, 'pg_isready', '-h', '127.0.0.1') !== ''
      } catch {
        return false
      }
    }, 30)
    await until('The app', async () => {
      if (app.exitCode !== null) throw new Error(`The app stopped:\n${log.slice(-3000)}`)
      return fetch('http://localhost:8090/api/health').then(({ ok }) => ok, () => false)
    }, 60)
  } catch (error) {
    stop()
    throw error
  }
  return stop
}
