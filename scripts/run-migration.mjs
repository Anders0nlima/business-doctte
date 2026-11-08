import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';

const PROJECT_REF = 'rxeaydmobtprjilzkifd';
const MIGRATION_FILE = path.resolve('supabase/migrations/20261107000000_business_doctte_core.sql');

async function prompt(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      rl.close();
      resolve(answer.trim());
    });
  });
}

async function runViaManagementApi(token, sql) {
  console.log(`\n➡️  Executando migration via Supabase Management API (Projeto: ${PROJECT_REF})...`);
  const response = await fetch(`https://api.supabase.com/v1/projects/${PROJECT_REF}/database/query`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
    body: JSON.stringify({ query: sql }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Erro na API do Supabase (${response.status}): ${errorText}`);
  }

  const result = await response.json();
  console.log('✅ Migration executada com sucesso via API do Supabase!');
  return result;
}

async function runViaPostgres(dbPassword, sql) {
  console.log(`\n➡️  Conectando diretamente ao PostgreSQL do Supabase via Pooler...`);
  let pg;
  try {
    pg = await import('pg');
  } catch {
    throw new Error('Pacote "pg" não instalado. Instale com: npm install pg');
  }

  const { Client } = pg.default || pg;
  const connectionString = `postgresql://postgres.${PROJECT_REF}:${encodeURIComponent(dbPassword)}@aws-1-sa-east-1.pooler.supabase.com:5432/postgres`;
  
  const client = new Client({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  await client.connect();
  console.log('🔗 Conectado ao banco de dados PostgreSQL.');
  await client.query(sql);
  await client.end();
  console.log('✅ Migration executada com sucesso no PostgreSQL!');
}

async function main() {
  console.log('=====================================================');
  console.log('🚀 EXECUTOR AUTOMÁTICO DE MIGRATION — BUSINESS DOCTTE');
  console.log('=====================================================');

  if (!fs.existsSync(MIGRATION_FILE)) {
    console.error(`❌ Arquivo não encontrado: ${MIGRATION_FILE}`);
    process.exit(1);
  }

  const sql = fs.readFileSync(MIGRATION_FILE, 'utf8');

  const tokenFromEnv = process.env.SUPABASE_ACCESS_TOKEN;
  const dbPassFromEnv = process.env.SUPABASE_DB_PASSWORD || process.env.POSTGRES_PASSWORD;

  if (tokenFromEnv) {
    try {
      await runViaManagementApi(tokenFromEnv, sql);
      process.exit(0);
    } catch (err) {
      console.error('❌ Falha:', err.message);
      process.exit(1);
    }
  }

  if (dbPassFromEnv) {
    try {
      await runViaPostgres(dbPassFromEnv, sql);
      process.exit(0);
    } catch (err) {
      console.error('❌ Falha:', err.message);
      process.exit(1);
    }
  }

  console.log('\nPara executar direto do terminal sem abrir o site do Supabase,');
  console.log('escolha UMA das opções abaixo:\n');
  console.log('Opção [1]: Informar a Senha do Banco de Dados (Database Password)');
  console.log('Opção [2]: Informar o Supabase Access Token (sbp_...)');
  console.log('Opção [3]: Cancelar e colar manualmente no SQL Editor\n');

  const choice = await prompt('Escolha a opção (1, 2 ou 3): ');

  if (choice === '1') {
    const pass = await prompt('Digite a senha do PostgreSQL do Supabase: ');
    if (!pass) {
      console.error('❌ Senha não fornecida.');
      process.exit(1);
    }
    try {
      await runViaPostgres(pass, sql);
    } catch (err) {
      console.error('❌ Falha ao executar via PostgreSQL:', err.message);
      process.exit(1);
    }
  } else if (choice === '2') {
    const token = await prompt('Digite seu token de acesso Supabase (sbp_...): ');
    if (!token) {
      console.error('❌ Token não fornecido.');
      process.exit(1);
    }
    try {
      await runViaManagementApi(token, sql);
    } catch (err) {
      console.error('❌ Falha ao executar via API:', err.message);
      process.exit(1);
    }
  } else {
    console.log('Operação cancelada.');
    process.exit(0);
  }
}

main().catch((err) => {
  console.error('Erro fatal:', err);
  process.exit(1);
});
