// Servidor da VPS: entrega o index.html e guarda os dados em SQLite.
// O netlify/functions/dados.js só é usado pelo site antigo no Netlify.
const http = require('http')
const fs = require('fs')
const { DatabaseSync } = require('node:sqlite')

const DADOS = process.env.DATA_DIR || '/data'
const BACKUP = process.env.BACKUP_DIR || '/backup'
const LIMITE = 1e6 // bytes aceitos no PUT
const DIAS_DE_BACKUP = 30

// cada salvamento é uma linha nova: a última vale, as anteriores permitem desfazer
// ponytail: nunca apaga versões antigas (~36 KB cada); podar se o volume passar de alguns GB
const db = new DatabaseSync(`${DADOS}/lba.db`)
db.exec(`CREATE TABLE IF NOT EXISTS versoes (
  id INTEGER PRIMARY KEY,
  criado_em TEXT NOT NULL DEFAULT (datetime('now')),
  json TEXT NOT NULL
)`)
const ultima = () => db.prepare('SELECT json FROM versoes ORDER BY id DESC LIMIT 1').get()?.json

function gravar(texto) {
  const d = JSON.parse(texto)
  if (!Array.isArray(d?.pessoas) || !Array.isArray(d?.gastos)) throw new Error('faltam pessoas ou gastos')
  db.prepare('INSERT INTO versoes (json) VALUES (?)').run(texto)
  return d
}

function fazerBackup() {
  try {
    const nome = `${BACKUP}/lba-${new Date().toISOString().slice(0, 10)}.db`
    if (!ultima() || fs.existsSync(nome)) return
    db.prepare('VACUUM INTO ?').run(nome)
    for (const f of fs.readdirSync(BACKUP).sort().slice(0, -DIAS_DE_BACKUP)) fs.unlinkSync(`${BACKUP}/${f}`)
  } catch (e) {
    console.error('backup falhou:', e)
  }
}

async function atender(req, res) {
  const caminho = req.url.split('?')[0]
  if (caminho === '/.netlify/functions/dados') {
    const json = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
    if (req.method === 'GET') {
      const texto = ultima()
      // banco vazio é erro, para a tela não salvar por cima antes da importação
      if (!texto) return res.writeHead(503).end()
      return res.writeHead(200, json).end(texto)
    }
    if (req.method !== 'PUT') return res.writeHead(405).end()
    const partes = []
    let tamanho = 0
    for await (const parte of req) {
      tamanho += parte.length
      if (tamanho > LIMITE) return res.writeHead(413).end()
      partes.push(parte)
    }
    try {
      gravar(Buffer.concat(partes).toString())
    } catch (e) {
      console.error(e)
      return res.writeHead(400).end()
    }
    return res.writeHead(200, json).end('{}')
  }
  if (caminho === '/' || caminho === '/index.html') {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' })
    return res.end(fs.readFileSync(`${__dirname}/index.html`))
  }
  res.writeHead(404).end()
}

if (process.argv[2] === 'importar') {
  // node server.js importar < backup.json
  const d = gravar(fs.readFileSync(0, 'utf8'))
  console.log(`importado: ${d.pessoas.length} pessoas, ${d.gastos.length} gastos`)
} else {
  fazerBackup()
  setInterval(fazerBackup, 60 * 60 * 1000) // de hora em hora, grava no máximo um por dia
  http.createServer((req, res) => atender(req, res).catch(e => {
    console.error(e)
    res.writeHead(500).end()
  })).listen(3000, '0.0.0.0')
}
