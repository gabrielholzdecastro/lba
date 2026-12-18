exports.handler = async (event) => {
  const key = process.env.JSONBIN_KEY
  const bin = process.env.JSONBIN_BIN
  const url = `https://api.jsonbin.io/v3/b/${bin}`

  if (event.httpMethod === 'GET') {
    const res = await fetch(`${url}/latest`, {
      headers: { 'X-Master-Key': key },
    })
    // sem isto, uma falha do JSONBin vira lista vazia e o próximo salvar apaga tudo
    if (!res.ok) return { statusCode: 502, body: 'Erro ao ler o JSONBin' }
    const json = await res.json()
    const record = json.record ?? {}
    return {
      statusCode: 200,
      body: JSON.stringify({
        pessoas: record.pessoas ?? [],
        gastos: record.gastos ?? [],
        historico: record.historico ?? [],
      }),
    }
  }

  if (event.httpMethod === 'PUT') {
    const res = await fetch(url, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'X-Master-Key': key },
      body: event.body,
    })
    return { statusCode: res.status, body: await res.text() }
  }

  return { statusCode: 405, body: 'Method not allowed' }
}
